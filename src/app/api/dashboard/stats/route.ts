import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import type { DashboardStats } from '@/types'

// GET /api/dashboard/stats — today's ops metrics
export async function GET() {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const todayStart = new Date()
  todayStart.setUTCHours(0, 0, 0, 0)

  const [
    casesSubmitted,
    casesPending,
    casesNoMatch,
    handedOffToday,
    outreachToday,
    activeProviders,
    availableProviders,
  ] = await Promise.all([
    // All cases created today
    db.case.count({ where: { createdAt: { gte: todayStart } } }),

    // Cases created today that are still open (not terminal)
    db.case.count({
      where: {
        createdAt: { gte: todayStart },
        status: { notIn: ['handed_off', 'closed', 'duplicate'] },
      },
    }),

    // Today's cases with no match found
    db.case.count({
      where: { createdAt: { gte: todayStart }, status: { in: ['no_match', 'no_acceptance'] } },
    }),

    // Cases handed off today — need timestamps to compute avg + SLA
    db.case.findMany({
      where: { handedOffAt: { gte: todayStart }, status: 'handed_off' },
      select: { createdAt: true, handedOffAt: true },
    }),

    // Outreach logs sent today — for acceptance rate
    db.outreachLog.findMany({
      where: { sentAt: { gte: todayStart } },
      select: { caseId: true, status: true },
    }),

    // Total active providers (not date-scoped)
    db.provider.count({ where: { active: true } }),

    // Currently available providers
    db.provider.count({ where: { active: true, available: true } }),
  ])

  // ── Compute avg time to handoff + SLA compliance ──────────────────────────

  const minutesToHandoff = handedOffToday.map((c) =>
    (c.handedOffAt!.getTime() - c.createdAt.getTime()) / 60_000
  )

  const avgTimeToHandoffMinutes =
    minutesToHandoff.length > 0
      ? Math.round(
          (minutesToHandoff.reduce((sum, t) => sum + t, 0) / minutesToHandoff.length) * 10
        ) / 10
      : null

  // SLA: ≤30 min from submission to handoff (PRD §11.3)
  const slaCompliant = minutesToHandoff.filter((t) => t <= 30).length
  const slaComplianceRate =
    minutesToHandoff.length > 0
      ? Math.round((slaCompliant / minutesToHandoff.length) * 100) / 100
      : null

  // ── Compute provider acceptance rate ──────────────────────────────────────

  // # of distinct cases that received outreach today
  const casesWithOutreach = new Set(outreachToday.map((l) => l.caseId))
  // # of distinct cases where at least one log was accepted
  const casesAccepted = new Set(
    outreachToday.filter((l) => l.status === 'accepted').map((l) => l.caseId)
  )

  const providerAcceptanceRate =
    casesWithOutreach.size > 0
      ? Math.round((casesAccepted.size / casesWithOutreach.size) * 100) / 100
      : null

  const stats: DashboardStats = {
    today: {
      cases_submitted: casesSubmitted,
      cases_handed_off: handedOffToday.length,
      cases_pending: casesPending,
      cases_no_match: casesNoMatch,
      avg_time_to_handoff_minutes: avgTimeToHandoffMinutes,
      provider_acceptance_rate: providerAcceptanceRate,
      sla_compliance_rate: slaComplianceRate,
    },
    active_providers: activeProviders,
    available_providers: availableProviders,
  }

  return NextResponse.json(stats, {
    headers: { 'Cache-Control': 'no-store' },
  })
}
