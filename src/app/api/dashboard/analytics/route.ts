import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

function startOf(date: Date, unit: 'day' | 'week' | 'month'): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  if (unit === 'week') {
    const day = d.getDay()
    d.setDate(d.getDate() - day)
  } else if (unit === 'month') {
    d.setDate(1)
  }
  return d
}

export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const now = new Date()
  const todayStart  = startOf(now, 'day')
  const weekStart   = startOf(now, 'week')
  const monthStart  = startOf(now, 'month')

  const [
    casesToday,
    casesWeek,
    casesMonth,
    outreachStats,
    handoffStats,
    surveyStats,
    duplicateStats,
    providerStats,
  ] = await Promise.all([
    // Cases created today / this week / this month
    db.case.count({ where: { createdAt: { gte: todayStart } } }),
    db.case.count({ where: { createdAt: { gte: weekStart } } }),
    db.case.count({ where: { createdAt: { gte: monthStart } } }),

    // Outreach acceptance stats (last 30 days)
    db.outreachLog.findMany({
      where: {
        sentAt: { gte: new Date(now.getTime() - 30 * 86400_000) },
        status: { in: ['accepted', 'declined', 'expired'] },
      },
      select: { status: true },
    }),

    // Average handoff time (provider_accepted → handed_off, last 30 days)
    db.$queryRaw<Array<{ avg_minutes: number | null }>>`
      SELECT AVG(
        EXTRACT(EPOCH FROM (h2.created_at - h1.created_at)) / 60
      ) AS avg_minutes
      FROM case_status_history h1
      JOIN case_status_history h2
        ON h2.case_id = h1.case_id
        AND h2.to_status = 'handed_off'
        AND h2.created_at > h1.created_at
      WHERE h1.to_status = 'provider_accepted'
        AND h1.created_at >= ${new Date(now.getTime() - 30 * 86400_000)}
    `,

    // Average patient rating (last 30 days)
    db.patientSurvey.aggregate({
      where: { submittedAt: { gte: new Date(now.getTime() - 30 * 86400_000) } },
      _avg: { rating: true },
      _count: { rating: true },
    }),

    // Duplicate stats (last 30 days)
    db.case.findMany({
      where: { createdAt: { gte: monthStart } },
      select: { duplicateFlagged: true, status: true },
    }),

    // Provider utilization
    db.provider.findMany({
      where: { active: true },
      select: {
        id: true,
        capacity: { select: { dailyCapacity: true, currentOpenCases: true } },
      },
    }),
  ])

  // Acceptance rate
  const totalOutreach = outreachStats.length
  const accepted = outreachStats.filter(r => r.status === 'accepted').length
  const noAcceptance = outreachStats.filter(r => r.status === 'expired').length
  const acceptanceRate = totalOutreach > 0 ? Math.round((accepted / totalOutreach) * 100) : 0

  // No-match rate (this month)
  const noMatchCount = duplicateStats.filter(c => c.status === 'no_match').length
  const noMatchRate = casesMonth > 0 ? Math.round((noMatchCount / casesMonth) * 100) : 0

  // No-acceptance rate (this month)
  const noAcceptanceCount = duplicateStats.filter(c => c.status === 'no_acceptance').length
  const noAcceptanceRate = casesMonth > 0 ? Math.round((noAcceptanceCount / casesMonth) * 100) : 0

  // Average handoff time
  const avgHandoffMinutes = Math.round(handoffStats[0]?.avg_minutes ?? 0)

  // Duplicate case rate (this month)
  const flaggedCount = duplicateStats.filter(c => c.duplicateFlagged).length
  const duplicateRate = casesMonth > 0 ? Math.round((flaggedCount / casesMonth) * 100) : 0

  // Provider utilization
  const utilizations = providerStats
    .map(p => {
      const cap = p.capacity
      if (!cap || cap.dailyCapacity === 0) return null
      return (cap.currentOpenCases / cap.dailyCapacity) * 100
    })
    .filter((u): u is number => u !== null)
  const avgUtilization = utilizations.length > 0
    ? Math.round(utilizations.reduce((s, u) => s + u, 0) / utilizations.length)
    : 0

  return NextResponse.json({
    cases_today:           casesToday,
    cases_week:            casesWeek,
    cases_month:           casesMonth,
    acceptance_rate:       acceptanceRate,
    no_match_rate:         noMatchRate,
    no_acceptance_rate:    noAcceptanceRate,
    avg_handoff_minutes:   avgHandoffMinutes,
    patient_satisfaction:  Number((surveyStats._avg.rating ?? 0).toFixed(1)),
    survey_count:          surveyStats._count.rating,
    provider_utilization:  avgUtilization,
    duplicate_rate:        duplicateRate,
    flagged_duplicates:    flaggedCount,
    active_providers:      providerStats.length,
  })
}
