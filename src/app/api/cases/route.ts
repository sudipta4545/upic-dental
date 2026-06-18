import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkIntakeRateLimit } from '@/lib/rateLimit'
import { geocodeZip, GeocodingError } from '@/lib/geocoding'
import { generateCaseNumber } from '@/lib/caseNumber'
import { computeRisk } from '@/engines/risk'
import { matchingQueue } from '@/lib/queue'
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

  // ── Enqueue matching job ─────────────────────────────────────────────────────
  // Matching runs asynchronously in the worker process so the API response
  // returns within the 500 ms P95 target and failed jobs can be retried.
  if (lat !== null && lng !== null) {
    await matchingQueue.add(
      'match-case',
      { caseId: newCase.id },
      { jobId: `match-${newCase.id}`, attempts: 3, backoff: { type: 'exponential', delay: 5_000 } }
    )
  }

  // ── Socket event ─────────────────────────────────────────────────────────────
  try {
    getSocketServer()?.to('ops').emit('case.created', {
      caseId: newCase.id,
      caseNumber: newCase.caseNumber,
      urgency: newCase.urgency,
      status: 'new_unassigned',
    })
  } catch {
    // non-fatal
  }

  return NextResponse.json(
    {
      case_id: newCase.id,
      case_number: newCase.caseNumber,
      status: 'new_unassigned',
      estimated_response_minutes: 30,
    },
    { status: 201 }
  )
}
