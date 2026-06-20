import { db } from '@/lib/db'

const LOOKBACK_DAYS = 30

/**
 * Nightly worker: recomputes ProviderPerformance metrics for all active providers
 * and upserts the results. Runs via pg-boss cron at 02:00 UTC daily.
 *
 * Metrics window: last 30 days of outreach/case data.
 */
export async function runPerformanceJob(): Promise<void> {
  const log = (msg: string, extra?: Record<string, unknown>) =>
    console.warn(JSON.stringify({ level: 'info', event: msg, ...extra }))

  log('performance.start')

  const providers = await db.provider.findMany({
    where: { active: true },
    select: { id: true },
  })

  log('performance.providers', { count: providers.length })

  let updated = 0
  for (const { id: providerId } of providers) {
    await computeAndUpsert(providerId)
    updated++
  }

  log('performance.done', { updated })
}

async function computeAndUpsert(providerId: string): Promise<void> {
  const cutoff = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000)

  // ── Acceptance rate ────────────────────────────────────────────────────────
  // accepted / (accepted + declined + expired) over the lookback window
  const outreachRows = await db.outreachLog.findMany({
    where: {
      providerId,
      sentAt: { gte: cutoff },
      status: { in: ['accepted', 'declined', 'expired'] },
    },
    select: { status: true, sentAt: true, respondedAt: true },
  })

  const totalOutreach = outreachRows.length
  const accepted = outreachRows.filter(r => r.status === 'accepted').length
  const acceptanceRate = totalOutreach > 0 ? (accepted / totalOutreach) * 100 : 0

  // ── Average response time ──────────────────────────────────────────────────
  const respondedRows = outreachRows.filter(
    r => r.respondedAt != null && (r.status === 'accepted' || r.status === 'declined')
  )
  const avgResponseMinutes =
    respondedRows.length > 0
      ? respondedRows.reduce((sum, r) => {
          return sum + (r.respondedAt!.getTime() - r.sentAt.getTime()) / 60_000
        }, 0) / respondedRows.length
      : 0

  // ── Average handoff time ───────────────────────────────────────────────────
  // Time from provider_accepted → handed_off status transition
  type HandoffPair = { accepted_at: Date; handed_off_at: Date }
  const handoffRows = await db.$queryRaw<HandoffPair[]>`
    SELECT h1.created_at AS accepted_at, h2.created_at AS handed_off_at
    FROM case_status_history h1
    JOIN case_status_history h2
      ON h2.case_id = h1.case_id
      AND h2.to_status = 'handed_off'
      AND h2.created_at > h1.created_at
    JOIN outreach_logs ol
      ON ol.case_id = h1.case_id
      AND ol.provider_id = ${providerId}::uuid
      AND ol.status = 'accepted'
    WHERE h1.to_status = 'provider_accepted'
      AND h1.created_at >= ${cutoff}
    LIMIT 500
  `

  const avgHandoffMinutes =
    handoffRows.length > 0
      ? handoffRows.reduce((sum, r) => {
          return sum + (r.handed_off_at.getTime() - r.accepted_at.getTime()) / 60_000
        }, 0) / handoffRows.length
      : 0

  // ── Completion rate ────────────────────────────────────────────────────────
  // closed / (closed + patient_cancelled + patient_unreachable) for this provider's accepted cases
  const acceptedCases = await db.case.findMany({
    where: {
      acceptedProviderId: providerId,
      createdAt: { gte: cutoff },
      status: { in: ['closed', 'patient_cancelled', 'patient_unreachable'] },
    },
    select: { status: true },
  })

  const totalResolved = acceptedCases.length
  const closedCount = acceptedCases.filter(c => c.status === 'closed').length
  const completionRate = totalResolved > 0 ? (closedCount / totalResolved) * 100 : 0

  // ── No-show rate ───────────────────────────────────────────────────────────
  const noShowCount = acceptedCases.filter(c => c.status === 'patient_unreachable').length
  const noShowRate = totalResolved > 0 ? (noShowCount / totalResolved) * 100 : 0

  // ── Patient rating ─────────────────────────────────────────────────────────
  type RatingRow = { avg_rating: number | null }
  const ratingRows = await db.$queryRaw<RatingRow[]>`
    SELECT AVG(ps.rating)::float AS avg_rating
    FROM patient_surveys ps
    JOIN cases c ON c.id = ps.case_id
    WHERE c.accepted_provider_id = ${providerId}::uuid
      AND ps.submitted_at >= ${cutoff}
  `
  const patientRating = ratingRows[0]?.avg_rating ?? 0

  // ── Upsert ─────────────────────────────────────────────────────────────────
  await db.providerPerformance.upsert({
    where: { providerId },
    create: {
      providerId,
      acceptanceRate,
      avgResponseMinutes,
      avgHandoffMinutes,
      completionRate,
      patientRating,
      noShowRate,
    },
    update: {
      acceptanceRate,
      avgResponseMinutes,
      avgHandoffMinutes,
      completionRate,
      patientRating,
      noShowRate,
    },
  })
}
