import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'System Health' }

const QUEUE_NAMES: Record<string, string> = {
  matching:           'Matching',
  outreach:           'Outreach',
  notification:       'Notification',
  followup:           'Follow-up',
  expiry:             'Expiry Cron',
  performance:        'Performance',
  'duplicate-detector': 'Duplicate Detector',
}

function StatusDot({ count, warn = 1 }: { count: number; warn?: number }) {
  const color = count === 0 ? 'bg-emerald-400' : count < warn ? 'bg-amber-400' : 'bg-red-500'
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${color}`} aria-hidden="true" />
}

function NumBadge({ n, warn, label }: { n: number; warn: number; label: string }) {
  const color = n === 0 ? 'bg-gray-100 text-gray-500' : n < warn ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-red-50 text-red-700 border border-red-200'
  return (
    <div className={`rounded-xl px-3 py-2 text-center ${color}`}>
      <p className="text-xl font-bold">{n}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wide mt-0.5 opacity-70">{label}</p>
    </div>
  )
}

interface QueueMetrics { active: number; created: number; retry: number; failed: number }
interface RecentFailure { id: string; queue: string; created_at: string | null; failed_at: string | null; error: string }

function fmtDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export default async function SystemHealthPage() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') redirect('/admin/login')

  interface QueueRow { name: string; state: string; count: bigint }
  interface FailedRow { id: string; name: string; created_on: Date | null; failed_on: Date | null; output: unknown }

  const [queueRows, failedRows] = await Promise.all([
    db.$queryRaw<QueueRow[]>`
      SELECT name, state, COUNT(*) AS count
      FROM pgboss.job
      WHERE state IN ('active', 'created', 'retry', 'failed')
      GROUP BY name, state
      ORDER BY name, state
    `.catch(() => [] as QueueRow[]),

    db.$queryRaw<FailedRow[]>`
      SELECT id::text, name, created_on, failed_on, output
      FROM pgboss.job
      WHERE state = 'failed'
      ORDER BY COALESCE(failed_on, created_on) DESC NULLS LAST
      LIMIT 10
    `.catch(() => [] as FailedRow[]),
  ])

  const queues: Record<string, QueueMetrics> = {}
  for (const row of queueRows) {
    if (!queues[row.name]) queues[row.name] = { active: 0, created: 0, retry: 0, failed: 0 }
    const st = row.state as keyof QueueMetrics
    if (st in queues[row.name]) queues[row.name][st] = Number(row.count)
  }

  // Ensure all known queues appear even if empty
  for (const name of Object.keys(QUEUE_NAMES)) {
    if (!queues[name]) queues[name] = { active: 0, created: 0, retry: 0, failed: 0 }
  }

  const totalActive  = Object.values(queues).reduce((s, q) => s + q.active, 0)
  const totalPending = Object.values(queues).reduce((s, q) => s + q.created, 0)
  const totalRetry   = Object.values(queues).reduce((s, q) => s + q.retry, 0)
  const totalFailed  = Object.values(queues).reduce((s, q) => s + q.failed, 0)

  const failures: RecentFailure[] = failedRows.map(r => ({
    id: String(r.id),
    queue: r.name,
    created_at: r.created_on?.toISOString() ?? null,
    failed_at:  r.failed_on?.toISOString() ?? null,
    error: typeof r.output === 'object' && r.output !== null && 'message' in (r.output as object)
      ? String((r.output as { message: unknown }).message)
      : JSON.stringify(r.output).slice(0, 200),
  }))

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="relative">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Operations</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">System Health</h1>
          <p className="text-slate-300 text-sm mt-1">Worker queues and job status</p>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

        {/* Summary pills */}
        <div className="grid grid-cols-4 gap-3">
          <NumBadge n={totalActive}  warn={10} label="Active" />
          <NumBadge n={totalPending} warn={50} label="Pending" />
          <NumBadge n={totalRetry}   warn={5}  label="Retrying" />
          <NumBadge n={totalFailed}  warn={1}  label="Failed" />
        </div>

        {/* Queue table */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Queue Details</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-white/40 text-left text-xs font-bold uppercase tracking-widest text-gray-400">
                  <th className="px-4 py-3">Queue</th>
                  <th className="px-4 py-3 text-right">Active</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-4 py-3 text-right">Retry</th>
                  <th className="px-4 py-3 text-right">Failed</th>
                  <th className="px-4 py-3">Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {Object.entries(queues).map(([name, m]) => (
                  <tr key={name} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 py-3 font-medium text-gray-800">{QUEUE_NAMES[name] ?? name}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-gray-600">{m.active}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-gray-600">{m.created}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className={m.retry > 0 ? 'text-amber-600 font-semibold' : 'text-gray-400'}>{m.retry}</span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className={m.failed > 0 ? 'text-red-600 font-bold' : 'text-gray-400'}>{m.failed}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusDot count={m.failed + m.retry} warn={3} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent failures */}
        {failures.length > 0 && (
          <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Recent Failures</p>
            </div>
            <div className="divide-y divide-gray-50">
              {failures.map(f => (
                <div key={f.id} className="px-5 py-3">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="rounded-full bg-red-50 border border-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 uppercase tracking-wide">
                      {QUEUE_NAMES[f.queue] ?? f.queue}
                    </span>
                    <span className="text-xs text-gray-400">{fmtDate(f.failed_at ?? f.created_at)}</span>
                  </div>
                  <p className="text-xs text-gray-600 font-mono truncate">{f.error || '(no error message)'}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {failures.length === 0 && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-4 flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-white text-sm">✓</span>
            <p className="text-sm font-semibold text-emerald-800">No failed jobs. All queues healthy.</p>
          </div>
        )}

      </div>
    </div>
  )
}
