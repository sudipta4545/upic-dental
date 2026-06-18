import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { matchingQueue } from '@/lib/queue'
import { getSocketServer } from '@/lib/socket'

// POST /api/dashboard/cases/:id/match — re-trigger async matching, ops auth required
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await params

  const c = await db.case.findUnique({ where: { id }, select: { id: true, status: true } })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const changedBy = session.user.name ?? 'ops'
  const prevStatus = c.status

  if (prevStatus !== 'new_unassigned') {
    await db.$transaction([
      db.case.update({ where: { id }, data: { status: 'new_unassigned' } }),
      db.caseStatusHistory.create({
        data: {
          caseId: id,
          fromStatus: prevStatus,
          toStatus: 'new_unassigned',
          changedBy,
          note: 'Matching re-triggered by ops',
        },
      }),
    ])
    try {
      getSocketServer()?.to('ops').emit('case.status_changed', {
        caseId: id,
        fromStatus: prevStatus,
        toStatus: 'new_unassigned',
      })
    } catch { /* non-fatal */ }
  }

  await matchingQueue.add(
    'match-case',
    { caseId: id },
    { jobId: `match-${id}-retrigger`, attempts: 3, backoff: { type: 'exponential', delay: 5_000 } }
  )

  return NextResponse.json({ queued: true })
}
