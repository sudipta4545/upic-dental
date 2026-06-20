import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Analytics' }

interface AnalyticsData {
  cases_today: number
  cases_week: number
  cases_month: number
  acceptance_rate: number
  no_match_rate: number
  no_acceptance_rate: number
  avg_handoff_minutes: number
  patient_satisfaction: number
  survey_count: number
  provider_utilization: number
  duplicate_rate: number
  flagged_duplicates: number
  active_providers: number
}

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md px-5 py-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${color ?? 'text-gray-900'}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-400">{sub}</p>}
    </div>
  )
}

function PctBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-medium text-gray-600">{label}</span>
        <span className="text-xs font-bold text-gray-800">{value}%</span>
      </div>
      <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
    </div>
  )
}

export default async function AnalyticsPage() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') redirect('/admin/login')

  let data: AnalyticsData | null = null
  let fetchError = false
  try {
    const baseUrl = process.env.NEXTAUTH_URL ?? 'http://localhost:3010'
    const res = await fetch(`${baseUrl}/api/dashboard/analytics`, {
      headers: { Cookie: '' },
      cache: 'no-store',
    })
    if (res.ok) data = await res.json() as AnalyticsData
    else fetchError = true
  } catch {
    fetchError = true
  }

  if (fetchError || !data) {
    // Direct DB import as fallback when fetch isn't available server-side
    const { db } = await import('@/lib/db')
    const now = new Date()
    const todayStart = new Date(now); todayStart.setHours(0,0,0,0)
    const weekStart = new Date(todayStart); weekStart.setDate(todayStart.getDate() - todayStart.getDay())
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const thirtyAgo = new Date(now.getTime() - 30 * 86400_000)

    const [casesToday, casesWeek, casesMonth, outreachRows, surveyAgg, dupStats] = await Promise.all([
      db.case.count({ where: { createdAt: { gte: todayStart } } }),
      db.case.count({ where: { createdAt: { gte: weekStart } } }),
      db.case.count({ where: { createdAt: { gte: monthStart } } }),
      db.outreachLog.findMany({
        where: { sentAt: { gte: thirtyAgo }, status: { in: ['accepted','declined','expired'] } },
        select: { status: true },
      }),
      db.patientSurvey.aggregate({ where: { submittedAt: { gte: thirtyAgo } }, _avg: { rating: true }, _count: { rating: true } }),
      db.case.findMany({ where: { createdAt: { gte: monthStart } }, select: { duplicateFlagged: true, status: true } }),
    ])
    const total = outreachRows.length
    const acc = outreachRows.filter(r => r.status === 'accepted').length
    const flagged = dupStats.filter(c => c.duplicateFlagged).length
    data = {
      cases_today: casesToday, cases_week: casesWeek, cases_month: casesMonth,
      acceptance_rate: total > 0 ? Math.round((acc / total) * 100) : 0,
      no_match_rate: casesMonth > 0 ? Math.round((dupStats.filter(c => c.status === 'no_match').length / casesMonth) * 100) : 0,
      no_acceptance_rate: casesMonth > 0 ? Math.round((dupStats.filter(c => c.status === 'no_acceptance').length / casesMonth) * 100) : 0,
      avg_handoff_minutes: 0,
      patient_satisfaction: Number((surveyAgg._avg.rating ?? 0).toFixed(1)),
      survey_count: surveyAgg._count.rating,
      provider_utilization: 0,
      duplicate_rate: casesMonth > 0 ? Math.round((flagged / casesMonth) * 100) : 0,
      flagged_duplicates: flagged,
      active_providers: 0,
    }
  }

  const satisfactionColor = data.patient_satisfaction >= 4.5 ? 'text-emerald-600' : data.patient_satisfaction >= 3.5 ? 'text-amber-600' : 'text-red-600'
  const acceptanceColor = data.acceptance_rate >= 75 ? 'text-emerald-600' : data.acceptance_rate >= 50 ? 'text-amber-600' : 'text-red-600'

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="relative">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Operations</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Analytics</h1>
          <p className="text-slate-300 text-sm mt-1">Last 30 days unless noted</p>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-6">

        {/* Volume */}
        <div>
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 px-1">Case Volume</p>
          <div className="grid grid-cols-3 gap-3">
            <StatCard label="Today" value={data.cases_today} />
            <StatCard label="This Week" value={data.cases_week} />
            <StatCard label="This Month" value={data.cases_month} />
          </div>
        </div>

        {/* Quality rates */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md px-5 py-5 space-y-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Conversion Rates</p>
          <PctBar label="Acceptance Rate" value={data.acceptance_rate} color={data.acceptance_rate >= 75 ? 'bg-emerald-500' : data.acceptance_rate >= 50 ? 'bg-amber-500' : 'bg-red-500'} />
          <PctBar label="Provider Utilization" value={data.provider_utilization} color={data.provider_utilization >= 85 ? 'bg-red-500' : data.provider_utilization >= 60 ? 'bg-emerald-500' : 'bg-amber-500'} />
          <PctBar label="Duplicate Case Rate" value={data.duplicate_rate} color={data.duplicate_rate >= 10 ? 'bg-red-500' : data.duplicate_rate >= 5 ? 'bg-amber-500' : 'bg-slate-400'} />
        </div>

        {/* KPI grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard label="Acceptance Rate" value={`${data.acceptance_rate}%`} color={acceptanceColor} sub="30-day rolling" />
          <StatCard label="No-match Rate" value={`${data.no_match_rate}%`} sub="This month" />
          <StatCard label="No-acceptance Rate" value={`${data.no_acceptance_rate}%`} sub="This month" />
          <StatCard label="Avg Handoff Time" value={data.avg_handoff_minutes > 0 ? `${data.avg_handoff_minutes}m` : '—'} sub="Accepted → patient notified" />
          <StatCard label="Patient Satisfaction" value={data.patient_satisfaction > 0 ? `${data.patient_satisfaction}/5` : '—'} color={data.patient_satisfaction > 0 ? satisfactionColor : undefined} sub={`${data.survey_count} survey${data.survey_count !== 1 ? 's' : ''}`} />
          <StatCard label="Flagged Duplicates" value={data.flagged_duplicates} color={data.flagged_duplicates > 0 ? 'text-amber-600' : 'text-gray-900'} sub="Pending ops review" />
        </div>

      </div>
    </div>
  )
}
