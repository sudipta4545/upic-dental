import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkIntakeRateLimit } from '@/lib/rateLimit'
import { geocodeZip, GeocodingError } from '@/lib/geocoding'
import { generateCaseNumber } from '@/lib/caseNumber'
import { computeRisk } from '@/engines/risk'
import { rankProviders } from '@/engines/matching'
import type { ProviderCandidate } from '@/engines/matching'
import { CaseCreateSchema } from '@/schemas/case'
import { getSocketServer } from '@/lib/socket'
import type { IssueCategory, Urgency } from '@/types'

// Dev-mode ZIP fallback — used when Google Maps API key is placeholder
const ZIP_FALLBACK: Record<string, { lat: number; lng: number }> = {
  '90210': { lat: 34.0901, lng: -118.4065 },
  '90046': { lat: 34.0969, lng: -118.3617 },
  '90067': { lat: 34.056, lng: -118.416 },
  '12345': { lat: 42.8142, lng: -73.9396 },
}

interface ProviderGeoRow {
  id: string
  practice_name: string
  dentist_first: string
  dentist_last: string
  address_city: string
  address_state: string
  emergency_services: string[]
  service_radius_miles: number
  available_updated_at: Date | null
  distance_miles: number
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
      insuranceText: data.insurance_text ?? null,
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

  // ── Run matching synchronously ───────────────────────────────────────────────
  let rankedProviders: ReturnType<typeof rankProviders> = []

  if (lat !== null && lng !== null) {
    const caseId = newCase.id

    const candidates = await db.$queryRaw<ProviderGeoRow[]>`
      SELECT
        p.id,
        p.practice_name,
        p.dentist_first,
        p.dentist_last,
        p.address_city,
        p.address_state,
        p.emergency_services,
        p.service_radius_miles,
        p.available_updated_at,
        ROUND(
          (ST_Distance(
            p.location::geography,
            c.patient_location::geography
          ) / 1609.344)::numeric, 2
        ) AS distance_miles
      FROM providers p
      CROSS JOIN cases c
      WHERE c.id = ${caseId}::uuid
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
      emergencyServices: row.emergency_services as ProviderCandidate['emergencyServices'],
      availableUpdatedAt: row.available_updated_at,
    }))

    rankedProviders = rankProviders(
      providerCandidates,
      data.issue_categories as IssueCategory[],
      10
    )

    // Upsert case_matches
    if (rankedProviders.length > 0) {
      await Promise.all(
        rankedProviders.map((m, i) =>
          db.caseMatch.upsert({
            where: { caseId_providerId: { caseId, providerId: m.providerId } },
            create: {
              caseId,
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

      // Transition to matched_outreach_pending
      await db.$transaction([
        db.case.update({ where: { id: caseId }, data: { status: 'matched_outreach_pending' } }),
        db.caseStatusHistory.create({
          data: {
            caseId,
            fromStatus: 'new_unassigned',
            toStatus: 'matched_outreach_pending',
            changedBy: 'system',
            note: `Matched ${rankedProviders.length} provider${rankedProviders.length !== 1 ? 's' : ''}`,
          },
        }),
      ])
    } else {
      // No matches
      await db.$transaction([
        db.case.update({ where: { id: caseId }, data: { status: 'no_match' } }),
        db.caseStatusHistory.create({
          data: {
            caseId,
            fromStatus: 'new_unassigned',
            toStatus: 'no_match',
            changedBy: 'system',
            note: 'No providers within range or matching services',
          },
        }),
      ])
    }
  }

  // ── Socket event ─────────────────────────────────────────────────────────────
  try {
    const io = getSocketServer()
    io?.to('ops').emit('case.created', {
      caseId: newCase.id,
      caseNumber: newCase.caseNumber,
      urgency: newCase.urgency,
      status: newCase.status,
    })
  } catch {
    // Non-fatal
  }

  // ── Build provider list for patient ──────────────────────────────────────────
  // Map ranked results back to the full row data for display
  const caseId = newCase.id
  const providerRows = rankedProviders.length > 0
    ? await db.$queryRaw<ProviderGeoRow[]>`
        SELECT
          p.id, p.practice_name, p.dentist_first, p.dentist_last,
          p.address_city, p.address_state, p.emergency_services,
          p.service_radius_miles, p.available_updated_at,
          ROUND(
            (ST_Distance(p.location::geography, c.patient_location::geography) / 1609.344)::numeric, 2
          ) AS distance_miles
        FROM providers p
        CROSS JOIN cases c
        WHERE c.id = ${caseId}::uuid
          AND p.id = ANY(${rankedProviders.map((r) => r.providerId)}::uuid[])
        ORDER BY p.available_updated_at DESC NULLS LAST
      `
    : []

  const providerMap = new Map(providerRows.map((r) => [r.id, r]))
  const providers = rankedProviders.map((m) => {
    const row = providerMap.get(m.providerId)
    return {
      id: m.providerId,
      practice_name: row?.practice_name ?? '',
      dentist_first: row?.dentist_first ?? '',
      dentist_last: row?.dentist_last ?? '',
      address_city: row?.address_city ?? '',
      address_state: row?.address_state ?? '',
      emergency_services: row?.emergency_services ?? [],
      distance_miles: m.distanceMiles,
      score: m.score,
    }
  })

  return NextResponse.json(
    {
      case_id: newCase.id,
      case_number: newCase.caseNumber,
      status: rankedProviders.length > 0 ? 'matched_outreach_pending' : 'no_match',
      estimated_response_minutes: 30,
      providers,
    },
    { status: 201 }
  )
}
