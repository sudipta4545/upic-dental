import type { Job } from 'pg-boss'
import type { MatchJobPayload, IssueCategory } from '@/types'
import { db } from '@/lib/db'
import { geocodeZip, GeocodingError } from '@/lib/geocoding'
import { rankProviders } from '@/engines/matching'
import type { ProviderCandidate } from '@/engines/matching'
import { getSocketServer } from '@/lib/socket'

// ── Dev-mode ZIP fallback coords ──────────────────────────────────────────────
// Used when Google Maps API key is missing/placeholder so matching works locally.
const ZIP_FALLBACK: Record<string, { lat: number; lng: number }> = {
  '90210': { lat: 34.0901, lng: -118.4065 }, // Beverly Hills, CA
  '90046': { lat: 34.0969, lng: -118.3617 }, // West Hollywood, CA
  '90067': { lat: 34.056, lng: -118.416 },   // Century City, CA
  '12345': { lat: 42.8142, lng: -73.9396 },  // Schenectady, NY
}

interface ProviderGeoRow {
  id: string
  emergency_services: string[]
  service_radius_miles: number
  available_updated_at: Date | null
  distance_miles: number
  daily_capacity: number
  current_open_cases: number
  acceptance_rate: number
  avg_response_minutes: number
  patient_rating: number
  completion_rate: number
}

async function resolvePatientLocation(
  caseId: string,
  patientZip: string,
  hasGeometry: boolean
): Promise<boolean> {
  if (hasGeometry) return true

  // Try geocoding API first
  try {
    const coords = await geocodeZip(patientZip)
    await db.$executeRaw`
      UPDATE cases
      SET patient_location = ST_SetSRID(ST_MakePoint(${coords.lng}, ${coords.lat}), 4326)
      WHERE id = ${caseId}::uuid
    `
    return true
  } catch (err) {
    if (!(err instanceof GeocodingError) && process.env.NODE_ENV !== 'development') throw err
  }

  // Dev fallback — use known coordinates for seed ZIP codes
  const fallback = ZIP_FALLBACK[patientZip]
  if (fallback) {
    await db.$executeRaw`
      UPDATE cases
      SET patient_location = ST_SetSRID(ST_MakePoint(${fallback.lng}, ${fallback.lat}), 4326)
      WHERE id = ${caseId}::uuid
    `
    return true
  }

  return false
}

async function transitionStatus(
  caseId: string,
  fromStatus: string,
  toStatus: string,
  note?: string
) {
  await db.$transaction([
    db.case.update({ where: { id: caseId }, data: { status: toStatus } }),
    db.caseStatusHistory.create({
      data: { caseId, fromStatus, toStatus, changedBy: 'system', note },
    }),
  ])
}

function emitSocket(event: string, payload: Record<string, unknown>) {
  try {
    const io = getSocketServer()
    io?.to('ops').emit(event, payload)
  } catch {
    // Non-fatal — socket not available in all environments
  }
}

// ── Main job handler ──────────────────────────────────────────────────────────

export async function runMatcherJob(job: Job<MatchJobPayload>): Promise<void> {
  const { caseId } = job.data
  const log = (msg: string, extra?: Record<string, unknown>) =>
    console.warn(JSON.stringify({ level: 'info', event: msg, caseId, jobId: job.id, ...extra }))

  log('matcher.start')

  // ── 1. Fetch case ──────────────────────────────────────────────────────────

  const caseRows = await db.$queryRaw<
    Array<{
      id: string
      status: string
      urgency: string
      issue_categories: string[]
      patient_zip: string
      has_geometry: boolean
    }>
  >`
    SELECT
      id,
      status,
      urgency,
      issue_categories,
      patient_zip,
      (patient_location IS NOT NULL) AS has_geometry
    FROM cases
    WHERE id = ${caseId}::uuid
  `

  const c = caseRows[0]
  if (!c) throw new Error(`Case ${caseId} not found`)

  // Skip if already processed (e.g. duplicate job or manual override)
  if (c.status !== 'new_unassigned') {
    log('matcher.skip', { status: c.status })
    return
  }

  // ── 2. Ensure patient location is geocoded ─────────────────────────────────

  const hasLocation = await resolvePatientLocation(caseId, c.patient_zip, c.has_geometry)

  if (!hasLocation) {
    console.error(JSON.stringify({ level: 'error', event: 'matcher.no_location', caseId }))
    await transitionStatus(caseId, c.status, 'no_match', 'Could not determine patient location')
    emitSocket('case.no_match', { caseId })
    return
  }

  // ── 3. Query provider candidates via PostGIS ───────────────────────────────
  // Finds active+available providers whose service radius covers the patient.
  // ST_DWithin with geography cast uses meters for accurate great-circle distance.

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
      ) AS distance_miles,
      COALESCE(pc.daily_capacity, 10)      AS daily_capacity,
      COALESCE(pc.current_open_cases, 0)   AS current_open_cases,
      COALESCE(pp.acceptance_rate, 0)      AS acceptance_rate,
      COALESCE(pp.avg_response_minutes, 0) AS avg_response_minutes,
      COALESCE(pp.patient_rating, 0)       AS patient_rating,
      COALESCE(pp.completion_rate, 0)      AS completion_rate
    FROM providers p
    CROSS JOIN cases c
    LEFT JOIN provider_capacity pc ON pc.provider_id = p.id
    LEFT JOIN provider_performance pp ON pp.provider_id = p.id
    -- Business hours: join today's schedule row if one exists.
    -- Providers with no schedule are treated as always open (backward compat).
    LEFT JOIN provider_schedules ps
      ON ps.provider_id = p.id
      AND ps.day_of_week = EXTRACT(DOW FROM NOW())::int
      AND ps.active = true
    WHERE c.id = ${caseId}::uuid
      AND p.active = true
      AND p.available = true
      AND COALESCE(pc.current_open_cases, 0) < COALESCE(pc.daily_capacity, 10)
      AND ST_DWithin(
        p.location::geography,
        c.patient_location::geography,
        p.service_radius_miles * 1609.344
      )
      -- Exclude providers that have a schedule for today but are currently closed.
      -- NULL means no schedule configured → always open.
      AND (
        ps.id IS NULL
        OR (
          CURRENT_TIME BETWEEN ps.start_time::time AND ps.end_time::time
          AND NOT (
            ps.lunch_start IS NOT NULL
            AND CURRENT_TIME BETWEEN ps.lunch_start::time AND ps.lunch_end::time
          )
        )
      )
    ORDER BY p.available_updated_at DESC NULLS LAST
  `

  log('matcher.candidates', { count: candidates.length })

  // ── 4. Score + rank ────────────────────────────────────────────────────────

  const providerCandidates: ProviderCandidate[] = candidates.map((row) => ({
    id: row.id,
    distanceMiles: Number(row.distance_miles),
    serviceRadiusMiles: Number(row.service_radius_miles),
    emergencyServices: row.emergency_services as ProviderCandidate['emergencyServices'],
    availableUpdatedAt: row.available_updated_at,
    acceptanceRate: Number(row.acceptance_rate),
    avgResponseMinutes: Number(row.avg_response_minutes),
    patientRating: Number(row.patient_rating),
    completionRate: Number(row.completion_rate),
    dailyCapacity: Number(row.daily_capacity),
    currentOpenCases: Number(row.current_open_cases),
  }))

  const ranked = rankProviders(providerCandidates, c.issue_categories as IssueCategory[], 10)

  log('matcher.ranked', { count: ranked.length })

  // ── 5. Handle zero-match ───────────────────────────────────────────────────

  if (ranked.length === 0) {
    await transitionStatus(
      caseId,
      c.status,
      'no_match',
      'No providers within range or matching services'
    )
    emitSocket('case.no_match', { caseId })
    log('matcher.no_match')
    return
  }

  // ── 6. Upsert case_matches ─────────────────────────────────────────────────

  await Promise.all(
    ranked.map((m, i) =>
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

  // ── 7. Transition case to matched_outreach_pending ─────────────────────────

  await transitionStatus(
    caseId,
    c.status,
    'matched_outreach_pending',
    `Matched ${ranked.length} provider${ranked.length !== 1 ? 's' : ''}; top score ${ranked[0].score}`
  )

  // ── 8. Emit socket events ──────────────────────────────────────────────────

  emitSocket('case.matched', { caseId, matchCount: ranked.length })
  emitSocket('case.status_changed', {
    caseId,
    fromStatus: c.status,
    toStatus: 'matched_outreach_pending',
  })

  // Outreach is initiated by the patient on the confirm page once they select
  // a provider. The /api/cases/:id/select-provider endpoint handles enqueueing.

  log('matcher.done', { matched: ranked.length })
}
