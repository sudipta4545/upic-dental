import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

interface QueueRow {
  name: string
  state: string
  count: bigint
}

interface DeadRow {
  name: string
  count: bigint
}

interface FailedRow {
  id: string
  name: string
  created_on: Date
  failed_on: Date
  output: unknown
}

export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const [queueStats, deadStats, recentFailed, wsCount] = await Promise.all([
    // Queue depths by state (active, created, retry, failed)
    db.$queryRaw<QueueRow[]>`
      SELECT name, state, COUNT(*) AS count
      FROM pgboss.job
      WHERE state IN ('active', 'created', 'retry', 'failed')
      GROUP BY name, state
      ORDER BY name, state
    `,

    // Dead-letter (permanently failed, state='failed' with retries exhausted)
    db.$queryRaw<DeadRow[]>`
      SELECT name, COUNT(*) AS count
      FROM pgboss.job
      WHERE state = 'failed'
      GROUP BY name
    `,

    // 10 most recently failed jobs
    db.$queryRaw<FailedRow[]>`
      SELECT id::text, name, created_on, failed_on, output
      FROM pgboss.job
      WHERE state = 'failed'
        OR (state = 'retry' AND retry_count > 0)
      ORDER BY COALESCE(failed_on, created_on) DESC
      LIMIT 10
    `,

    // WebSocket connections — placeholder (Socket.io doesn't expose count via DB)
    Promise.resolve(0),
  ])

  // Shape queue stats into map: { queueName: { active, created, retry, failed } }
  type QueueMetrics = { active: number; created: number; retry: number; failed: number }
  const queues: Record<string, QueueMetrics> = {}
  for (const row of queueStats) {
    if (!queues[row.name]) queues[row.name] = { active: 0, created: 0, retry: 0, failed: 0 }
    const st = row.state as keyof QueueMetrics
    if (st in queues[row.name]) queues[row.name][st] = Number(row.count)
  }

  const totalActive  = Object.values(queues).reduce((s, q) => s + q.active, 0)
  const totalPending = Object.values(queues).reduce((s, q) => s + q.created, 0)
  const totalRetry   = Object.values(queues).reduce((s, q) => s + q.retry, 0)
  const totalFailed  = Object.values(queues).reduce((s, q) => s + q.failed, 0)

  return NextResponse.json({
    queues,
    summary: {
      total_active:  totalActive,
      total_pending: totalPending,
      total_retry:   totalRetry,
      total_failed:  totalFailed,
    },
    recent_failures: recentFailed.map(r => ({
      id:         r.id,
      queue:      r.name,
      created_at: r.created_on?.toISOString() ?? null,
      failed_at:  r.failed_on?.toISOString() ?? null,
      error:      typeof r.output === 'object' && r.output !== null && 'message' in (r.output as object)
        ? String((r.output as { message: unknown }).message)
        : JSON.stringify(r.output),
    })),
    websocket_connections: wsCount,
    checked_at: new Date().toISOString(),
  })
}
