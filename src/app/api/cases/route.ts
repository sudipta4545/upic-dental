import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { matchingQueue } from '@/lib/queue'
import { checkIntakeRateLimit } from '@/lib/rateLimit'
import { geocodeZip, GeocodingError } from '@/lib/geocoding'
import { generateCaseNumber } from '@/lib/caseNumber'
import { computeRisk } from '@/engines/risk'
import { CaseCreateSchema } from '@/schemas/case'
import { getSocketServer } from '@/lib/socket'
import type { IssueCategory, Urgency } from '@/types'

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
  let lat: number
  let lng: number
  try {
    const coords = await geocodeZip(data.zip)
    lat = coords.lat
    lng = coords.lng
  } catch (err) {
    // In dev without a real API key, skip geocoding — store NULL geometry
    const hasMissingOrPlaceholderKey =
      !process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY.startsWith('AIzaxxxxx')

    if (process.env.NODE_ENV === 'development' && hasMissingOrPlaceholderKey) {
      lat = 0
      lng = 0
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

  // ── Generate case number + insert ────────────────────────────────────────────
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

  // Store PostGIS geometry — Prisma can't render ST_MakePoint in create()
  if (lat !== 0 || lng !== 0) {
    await db.$executeRaw`
      UPDATE cases
      SET patient_location = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)
      WHERE id = ${newCase.id}::uuid
    `
  }

  // ── Insert initial status history row ────────────────────────────────────────
  await db.caseStatusHistory.create({
    data: {
      caseId: newCase.id,
      fromStatus: null,
      toStatus: 'new_unassigned',
      changedBy: 'system',
    },
  })

  // ── Enqueue matching job ─────────────────────────────────────────────────────
  await matchingQueue.add('match-case', { caseId: newCase.id })

  // ── Emit WebSocket event to ops dashboard ────────────────────────────────────
  try {
    const io = getSocketServer()
    io?.to('ops').emit('case.created', {
      caseId: newCase.id,
      caseNumber: newCase.caseNumber,
      urgency: newCase.urgency,
      status: newCase.status,
    })
  } catch {
    // Socket.io not available in all environments — non-fatal
  }

  return NextResponse.json(
    {
      case_id: newCase.id,
      case_number: newCase.caseNumber,
      status: newCase.status,
      estimated_response_minutes: 30,
    },
    { status: 201 }
  )
}
