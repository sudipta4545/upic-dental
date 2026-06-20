import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkIntakeRateLimit } from '@/lib/rateLimit'
import { geocodeZip, GeocodingError } from '@/lib/geocoding'
import { generateCaseNumber } from '@/lib/caseNumber'
import { computeRisk } from '@/engines/risk'
import { enqueueMatch, enqueueOutreach, enqueueDuplicateCheck } from '@/lib/queue'
import { CaseCreateSchema } from '@/schemas/case'
import { getSocketServer } from '@/lib/socket'
import { rankProviders } from '@/engines/matching'
import type { ProviderCandidate } from '@/engines/matching'
import { generateToken } from '@/lib/tokens'
import { getOutreachExpiryMs } from '@/lib/settings'
import type { IssueCategory, Urgency, EmergencyService } from '@/types'

// Dev-mode ZIP fallback — used when Google Maps API key is placeholder
const ZIP_FALLBACK: Record<string, { lat: number; lng: number }> = {
  '90210': { lat: 34.0901, lng: -118.4065 },
  '90046': { lat: 34.0969, lng: -118.3617 },
  '90067': { lat: 34.056, lng: -118.416 },
  '12345': { lat: 42.8142, lng: -73.9396 },
}

interface ProviderGeoRow {
  id: string
  emergency_services: string[]
  service_radius_miles: number
  available_updated_at: Date | null
  distance_miles: number
  // v2 performance + capacity fields (optional — may be absent from older queries)
  acceptance_rate?: number
  avg_response_minutes?: number
  patient_rating?: number
  completion_rate?: number
  daily_capacity?: number
  current_open_cases?: number
  specialties?: string[]
  accepting_emergency_cases?: boolean
}

// POST /api/cases — public, rate-limited 5/IP/hour
export async function POST(req: NextRequest) {
  // ── Rate limit ───────────────────────────────────────────────────────────────
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  const rate = await checkIntakeRateLimit(ip)
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'rate_limit_exceeded', retry_after_seconds: rate.resetInSeconds },
      { status: 429, headers: { 'Retry-After': String(rate.resetInSeconds) } }
    )
  }

  // ── Parse + validate ─────────────────────────────────────────────────────────
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = CaseCreateSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const data = parsed.data

  // ── Geocode ZIP ──────────────────────────────────────────────────────────────
  let lat: number | null = null
  let lng: number | null = null

  try {
    const coords = await geocodeZip(data.zip)
    lat = coords.lat
    lng = coords.lng
  } catch (err) {
    const isPlaceholder =
      !process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY.startsWith('AIzaxxxxx')

    if (process.env.NODE_ENV === 'development' && isPlaceholder) {
      const fallback = ZIP_FALLBACK[data.zip]
      if (fallback) { lat = fallback.lat; lng = fallback.lng }
    } else if (err instanceof GeocodingError) {
      return NextResponse.json(
        { error: 'validation_failed', fields: { zip: 'ZIP code could not be located' } },
        { status: 422 }
      )
    } else {
      throw err
    }
  }

  // ── Risk classification ──────────────────────────────────────────────────────
  const { level: riskLevel } = computeRisk(
    data.urgency as Urgency,
    data.issue_categories as IssueCategory[]
  )

  // ── Create case ──────────────────────────────────────────────────────────────
  const caseNumber = await generateCaseNumber()

  // Auto-link to patient account if email matches an existing patient user
  const patientUser = await db.user.findFirst({
    where: { email: data.patient_email.toLowerCase(), role: 'patient', active: true },
    select: { id: true },
  })

  const newCase = await db.case.create({
    data: {
      caseNumber,
      status: 'new_unassigned',
      urgency: data.urgency,
      riskLevel,
      issueCategories: data.issue_categories,
      issueOtherText: data.issue_other_text ?? null,
      patientFirst: data.patient_first,
      patientLast: data.patient_last,
      patientPhone: data.patient_phone,
      patientEmail: data.patient_email,
      patientZip: data.zip,
      patientAddressStreet: data.address_street ?? null,
      patientAddressCity: data.address_city ?? null,
      patientAddressState: data.address_state ?? null,
      patientDob: data.patient_dob ? new Date(data.patient_dob) : null,
      patientSex: data.patient_sex ?? null,
      insuranceText: data.insurance_text ?? null,
      patientId: patientUser?.id ?? null,
    },
  })

  // Store PostGIS geometry
  if (lat !== null && lng !== null) {
    await db.$executeRaw`
      UPDATE cases
      SET patient_location = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)
      WHERE id = ${newCase.id}::uuid
    `
  }

  // ── Initial status history ───────────────────────────────────────────────────
  await db.caseStatusHistory.create({
    data: { caseId: newCase.id, fromStatus: null, toStatus: 'new_unassigned', changedBy: 'system' },
  })

  // ── Structured log: case.created (§16.1) ─────────────────────────────────────
  console.log(JSON.stringify({
    level: 'info',
    event: 'case.created',
    caseId: newCase.id,
    caseNumber: newCase.caseNumber,
    urgency: newCase.urgency,
    riskLevel,
    issueCategories: data.issue_categories,
    patientZip: data.zip,
  }))

  // ── Socket: case created ──────────────────────────────────────────────────────
  try {
    getSocketServer()?.to('ops').emit('case.created', {
      caseId: newCase.id,
      caseNumber: newCase.caseNumber,
      urgency: newCase.urgency,
      status: 'new_unassigned',
    })
  } catch { /* non-fatal */ }

  // ── Patient pre-selected a provider — match + outreach synchronously ─────────
  if (lat !== null && lng !== null && data.selected_provider_id) {
    const candidates = await db.$queryRaw<ProviderGeoRow[]>`
      SELECT
        p.id,
        p.emergency_services,
        p.service_radius_miles,
        p.available_updated_at,
        ROUND(
          (ST_Distance(
            p.location::geography,
            c.patient_location::geography
          ) / 1609.344)::numeric,
          2
        ) AS distance_miles
      FROM providers p
      CROSS JOIN cases c
      WHERE c.id = ${newCase.id}::uuid
        AND p.active = true
        AND p.available = true
        AND ST_DWithin(
          p.location::geography,
          c.patient_location::geography,
          p.service_radius_miles * 1609.344
        )
      ORDER BY p.available_updated_at DESC NULLS LAST
    `

    const providerCandidates: ProviderCandidate[] = candidates.map((row) => ({
      id: row.id,
      distanceMiles: Number(row.distance_miles),
      serviceRadiusMiles: Number(row.service_radius_miles),
      emergencyServices: row.emergency_services as EmergencyService[],
      availableUpdatedAt: row.available_updated_at,
      acceptanceRate: Number(row.acceptance_rate ?? 50),
      avgResponseMinutes: Number(row.avg_response_minutes ?? 30),
      patientRating: Number(row.patient_rating ?? 4),
      completionRate: Number(row.completion_rate ?? 80),
      dailyCapacity: Number(row.daily_capacity ?? 10),
      currentOpenCases: Number(row.current_open_cases ?? 0),
      specialties: (row.specialties as string[]) ?? [],
      acceptingEmergencyCases: row.accepting_emergency_cases !== false,
    }))

    const ranked = rankProviders(providerCandidates, data.issue_categories as IssueCategory[], 10)

    if (ranked.length > 0) {
      // Persist ranked match list (used by cascade on decline/expiry)
      await Promise.all(
        ranked.map((m, i) =>
          db.caseMatch.upsert({
            where: { caseId_providerId: { caseId: newCase.id, providerId: m.providerId } },
            create: {
              caseId: newCase.id,
              providerId: m.providerId,
              rank: i + 1,
              score: m.score,
              distanceMiles: m.distanceMiles,
              matchedServices: m.matchedServices,
              rationale: m.rationale as object,
            },
            update: {
              rank: i + 1,
              score: m.score,
              distanceMiles: m.distanceMiles,
              matchedServices: m.matchedServices,
              rationale: m.rationale as object,
            },
          })
        )
      )

      // Transition case status
      await db.$transaction([
        db.case.update({ where: { id: newCase.id }, data: { status: 'matched_outreach_pending' } }),
        db.caseStatusHistory.create({
          data: {
            caseId: newCase.id,
            fromStatus: 'new_unassigned',
            toStatus: 'matched_outreach_pending',
            changedBy: 'system',
            note: `Matched ${ranked.length} provider(s); patient selected ${data.selected_provider_id}`,
          },
        }),
      ])

      // Create outreach log so the worker can send the SMS/email with correct tokens
      await db.outreachLog.create({
        data: {
          caseId: newCase.id,
          providerId: data.selected_provider_id,
          channel: 'sms',
          status: 'sent',
          acceptToken: generateToken(),
          declineToken: generateToken(),
          tokenExpiresAt: new Date(Date.now() + (await getOutreachExpiryMs())),
        },
      })

      // Enqueue outreach (sends SMS/email to the selected provider)
      await enqueueOutreach(newCase.id, [data.selected_provider_id])

      try {
        const io = getSocketServer()
        io?.to('ops').emit('case.matched', { caseId: newCase.id, matchCount: ranked.length })
        io?.to('ops').emit('case.status_changed', {
          caseId: newCase.id,
          fromStatus: 'new_unassigned',
          toStatus: 'matched_outreach_pending',
        })
      } catch { /* non-fatal */ }

      return NextResponse.json(
        { case_id: newCase.id, case_number: newCase.caseNumber, status: 'matched_outreach_pending', estimated_response_minutes: 30 },
        { status: 201 }
      )
    }
    // No providers in range — fall through to enqueue matching job below
  }

  // ── Enqueue async matching job (no pre-selection or no providers in range) ───
  if (lat !== null && lng !== null) {
    await enqueueMatch(newCase.id)
  }

  // ── Duplicate detection (always — fire and forget) ────────────────────────
  await enqueueDuplicateCheck(newCase.id)

  return NextResponse.json(
    { case_id: newCase.id, case_number: newCase.caseNumber, status: 'new_unassigned', estimated_response_minutes: 30 },
    { status: 201 }
  )
}
