import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { enqueueOutreach } from '@/lib/queue'
import { generateToken } from '@/lib/tokens'
import { getOutreachExpiryMs } from '@/lib/settings'
import { getSocketServer } from '@/lib/socket'

const OutreachSchema = z.object({
  provider_ids: z.array(z.string().uuid()).min(1).max(5),
})

// POST /api/dashboard/cases/:id/outreach — manual outreach to specific providers, ops auth required
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await params

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = OutreachSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed' }, { status: 422 })
  }

  const c = await db.case.findUnique({ where: { id }, select: { id: true, status: true } })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const changedBy = session.user.name ?? 'ops'
  const { provider_ids } = parsed.data
  const tokenExpiry = new Date(Date.now() + (await getOutreachExpiryMs()))

  await Promise.all(
    provider_ids.map((providerId) =>
      db.outreachLog.create({
        data: {
          caseId: id,
          providerId,
          channel: 'sms',
          status: 'sent',
          acceptToken: generateToken(),
          declineToken: generateToken(),
          tokenExpiresAt: tokenExpiry,
        },
      })
    )
  )

  const prevStatus = c.status
  if (prevStatus !== 'matched_outreach_pending') {
    await db.$transaction([
      db.case.update({ where: { id }, data: { status: 'matched_outreach_pending' } }),
      db.caseStatusHistory.create({
        data: {
          caseId: id,
          fromStatus: prevStatus,
          toStatus: 'matched_outreach_pending',
          changedBy,
          note: `Manual outreach to ${provider_ids.length} provider(s) by ops`,
        },
      }),
    ])
    try {
      getSocketServer()?.to('ops').emit('case.status_changed', {
        caseId: id,
        fromStatus: prevStatus,
        toStatus: 'matched_outreach_pending',
      })
    } catch { /* non-fatal */ }
  }

  await enqueueOutreach(id, provider_ids)

  return NextResponse.json({ queued: true, provider_count: provider_ids.length })
}
