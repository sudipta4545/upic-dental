import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Analytics' }

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md px-5 py-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${color ?? 'text-gray-900'}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-400">{sub}</p>}
    </div>
  )
}

function UtilBar({ current, capacity }: { current: number; capacity: number }) {
  const pct = capacity > 0 ? Math.min(Math.round((current / capacity) * 100), 100) : 0
  const color = pct >= 85 ? 'bg-red-500' : pct >= 60 ? 'bg-emerald-500' : 'bg-amber-400'
  const label = pct >= 85 ? 'At capacity' : pct >= 60 ? 'Healthy' : 'Under-utilized'
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold text-gray-700">{current} / {capacity} cases</span>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${pct >= 85 ? 'bg-red-50 text-red-700' : pct >= 60 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{label}</span>
      </div>
      <div className="h-3 w-full rounded-full bg-gray-100 overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-gray-400 mt-1">{pct}% daily capacity used</p>
    </div>
  )
}

function StarRow({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-1">
      {[1,2,3,4,5].map(n => (
        <span key={n} className={`text-xl ${n <= Math.round(rating) ? 'text-amber-400' : 'text-gray-200'}`}>★</span>
      ))}
      <span className="ml-1 text-sm font-semibold text-gray-700">{rating > 0 ? rating.toFixed(1) : '—'}</span>
    </div>
  )
}

export default async function ProviderAnalyticsPage() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    redirect('/provider/login')
  }

  const providerId = session.user.providerId
  const now = new Date()
  const thirtyAgo = new Date(now.getTime() - 30 * 86400_000)

  const [perf, capacity, caseGroups, surveyAgg, doctors] = await Promise.all([
    db.providerPerformance.findUnique({
      where: { providerId },
      select: {
        acceptanceRate: true, avgResponseMinutes: true, avgHandoffMinutes: true,
        completionRate: true, patientRating: true, noShowRate: true, updatedAt: true,
      },
    }),
    db.providerCapacity.findUnique({
      where: { providerId },
      select: { dailyCapacity: true, currentOpenCases: true, weeklyCapacity: true },
    }),
    db.case.groupBy({
      by: ['status'],
      where: { acceptedProviderId: providerId, createdAt: { gte: thirtyAgo } },
      _count: { _all: true },
    }),
    db.patientSurvey.aggregate({
      where: { submittedAt: { gte: thirtyAgo }, case: { acceptedProviderId: providerId } },
      _avg: { rating: true }, _count: { rating: true },
    }),
    db.doctor.findMany({
      where: { providerId, active: true },
      select: {
        id: true, firstName: true, lastName: true,
        _count: {
          select: {
            assignments: {
              where: {
                case: { status: { notIn: ['closed','patient_cancelled','patient_unreachable','duplicate'] } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
  ])

  const statusMap: Record<string, number> = {}
  for (const row of caseGroups) statusMap[row.status] = row._count._all

  const activeCases = ['provider_accepted','doctor_assigned','handed_off','contacted','appointment_scheduled','appointment_confirmed']
    .reduce((s, st) => s + (statusMap[st] ?? 0), 0)
  const closedCases = statusMap['closed'] ?? 0

  const utilPct = capacity && capacity.dailyCapacity > 0
    ? Math.round((capacity.currentOpenCases / capacity.dailyCapacity) * 100)
    : 0

  const rating = Number((surveyAgg._avg.rating ?? 0).toFixed(1))
  const perfAcceptance = Number(perf?.acceptanceRate ?? 0)
  const acceptanceColor = perfAcceptance >= 75 ? 'text-emerald-600' : perfAcceptance >= 50 ? 'text-amber-600' : 'text-red-600'

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="relative">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Provider Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Analytics</h1>
          <p className="text-slate-300 text-sm mt-1">Last 30 days</p>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

        {/* Case volume */}
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Active Cases" value={activeCases} color="text-teal-600" />
          <StatCard label="Closed Cases" value={closedCases} sub="Last 30 days" />
        </div>

        {/* Capacity */}
        {capacity && (
          <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md px-5 py-5">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">Capacity</p>
            <UtilBar current={capacity.currentOpenCases} capacity={capacity.dailyCapacity} />
          </div>
        )}

        {/* Performance */}
        {perf ? (
          <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md px-5 py-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Performance Metrics</p>
              <p className="text-[10px] text-gray-400">Updated {new Date(perf.updatedAt).toLocaleDateString()}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MetricCell label="Acceptance Rate" value={`${Math.round(Number(perf.acceptanceRate))}%`} color={acceptanceColor} />
              <MetricCell label="Response Time" value={`${Math.round(Number(perf.avgResponseMinutes))}m`} />
              <MetricCell label="Completion Rate" value={`${Math.round(Number(perf.completionRate))}%`} />
              <MetricCell label="No-show Rate" value={`${Math.round(Number(perf.noShowRate))}%`} color={Number(perf.noShowRate) > 15 ? 'text-red-600' : undefined} />
              <MetricCell label="Utilization" value={`${utilPct}%`} />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 text-sm text-amber-800">
            Performance metrics will be available after the first nightly update.
          </div>
        )}

        {/* Patient satisfaction */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md px-5 py-5">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Patient Satisfaction</p>
          <StarRow rating={rating} />
          <p className="text-xs text-gray-400 mt-1">{surveyAgg._count.rating} review{surveyAgg._count.rating !== 1 ? 's' : ''} in the last 30 days</p>
        </div>

        {/* Doctor workload */}
        {doctors.length > 0 && (
          <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md px-5 py-5">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">Doctor Workload</p>
            <div className="space-y-2">
              {doctors.map(d => (
                <div key={d.id} className="flex items-center justify-between">
                  <span className="text-sm text-gray-700">Dr. {d.firstName} {d.lastName}</span>
                  <span className="inline-flex items-center rounded-full bg-teal-50 border border-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                    {d._count.assignments} active
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

function MetricCell({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-3">
      <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`text-xl font-bold mt-0.5 ${color ?? 'text-gray-900'}`}>{value}</p>
    </div>
  )
}
