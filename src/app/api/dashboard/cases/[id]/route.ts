import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { enqueueNotification } from '@/lib/queue'
import { getSocketServer } from '@/lib/socket'
import { sendFollowupMessages } from '@/lib/sendFollowup'
import { autoAssignDoctorIfSingle } from '@/lib/autoAssignDoctor'

const FOLLOWUP_WINDOW_DAYS = 7

const ActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('close'),     note: z.string().max(500).optional() }),
  z.object({ action: z.literal('duplicate'), note: z.string().max(500).optional() }),
  z.object({ action: z.literal('reopen'),    note: z.string().max(500).optional() }),
  z.object({ action: z.literal('followup') }),
  z.object({ action: z.literal('assign'),    provider_id: z.string().uuid(), note: z.string().max(500).optional() }),
])

// PATCH /api/dashboard/cases/:id — ops auth required
// Actions: close | duplicate | assign (directly assign a provider, bypassing outreach)
export async function PATCH(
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

  const parsed = ActionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed' }, { status: 422 })
  }

  const c = await db.case.findUnique({ where: { id }, select: { id: true, status: true, acceptedProviderId: true } })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const changedBy = session.user.name ?? 'ops'
  const { action } = parsed.data
  const io = getSocketServer()

  if (action === 'close') {
    await db.$transaction([
      db.case.update({ where: { id }, data: { status: 'closed', closedAt: new Date() } }),
      db.caseStatusHistory.create({
        data: { caseId: id, fromStatus: c.status, toStatus: 'closed', changedBy, note: parsed.data.note ?? null },
      }),
    ])
    try { io?.to('ops').emit('case.status_changed', { caseId: id, fromStatus: c.status, toStatus: 'closed' }) } catch { /* non-fatal */ }
    return NextResponse.json({ status: 'closed' })
  }

  if (action === 'duplicate') {
    await db.$transaction([
      db.case.update({ where: { id }, data: { status: 'duplicate', closedAt: new Date() } }),
      db.caseStatusHistory.create({
        data: { caseId: id, fromStatus: c.status, toStatus: 'duplicate', changedBy, note: parsed.data.note ?? null },
      }),
    ])
    try { io?.to('ops').emit('case.status_changed', { caseId: id, fromStatus: c.status, toStatus: 'duplicate' }) } catch { /* non-fatal */ }
    return NextResponse.json({ status: 'duplicate' })
  }

  if (action === 'followup') {
    const caseData = await db.case.findUnique({
      where: { id },
      select: { status: true, closedAt: true },
    })
    if (!caseData) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    if (caseData.status !== 'closed') {
      return NextResponse.json({ error: 'case_not_closed' }, { status: 409 })
    }
    if (!caseData.closedAt) {
      return NextResponse.json({ error: 'case_not_closed' }, { status: 409 })
    }
    const daysSinceClosed = (Date.now() - caseData.closedAt.getTime()) / 86_400_000
    if (daysSinceClosed > FOLLOWUP_WINDOW_DAYS) {
      return NextResponse.json({ error: 'followup_window_expired' }, { status: 409 })
    }
    const existing = await db.followUpResponse.findFirst({ where: { caseId: id }, select: { id: true } })
    if (existing) {
      return NextResponse.json({ error: 'followup_already_sent' }, { status: 409 })
    }
    await sendFollowupMessages(id)
    return NextResponse.json({ success: true })
  }

  if (action === 'reopen') {
    if (c.status !== 'closed') {
      return NextResponse.json({ error: 'only_closed_cases_can_be_reopened' }, { status: 409 })
    }
    const reopenStatus = c.acceptedProviderId ? 'provider_accepted' : 'new_unassigned'
    await db.$transaction([
      db.case.update({ where: { id }, data: { status: reopenStatus, closedAt: null } }),
      db.caseStatusHistory.create({
        data: {
          caseId: id,
          fromStatus: 'closed',
          toStatus: reopenStatus,
          changedBy,
          note: parsed.data.note ?? 'Reopened by ops',
        },
      }),
    ])
    try { io?.to('ops').emit('case.status_changed', { caseId: id, fromStatus: 'closed', toStatus: reopenStatus }) } catch { /* non-fatal */ }
    return NextResponse.json({ status: reopenStatus })
  }

  // action === 'assign': directly assign provider, skip outreach acceptance flow
  const { provider_id } = parsed.data as { provider_id: string; note?: string; action: 'assign' }
  const provider = await db.provider.findUnique({ where: { id: provider_id }, select: { id: true } })
  if (!provider) return NextResponse.json({ error: 'provider_not_found' }, { status: 404 })

  const now = new Date()

  await db.$transaction([
    db.case.update({ where: { id }, data: { status: 'provider_accepted', acceptedProviderId: provider_id } }),
    db.caseStatusHistory.create({
      data: {
        caseId: id,
        fromStatus: c.status,
        toStatus: 'provider_accepted',
        changedBy,
        note: parsed.data.note ?? 'Manually assigned by ops',
      },
    }),
  ])

  // Ensure the provider portal can see this case via outreach_logs
  const existingLog = await db.outreachLog.findFirst({
    where: { caseId: id, providerId: provider_id },
    select: { id: true },
  })
  if (existingLog) {
    await db.outreachLog.update({
      where: { id: existingLog.id },
      data: { status: 'accepted', respondedAt: now },
    })
  } else {
    await db.outreachLog.create({
      data: {
        caseId: id,
        providerId: provider_id,
        channel: 'admin',
        status: 'accepted',
        acceptToken: crypto.randomUUID(),
        declineToken: crypto.randomUUID(),
        tokenExpiresAt: now,
        sentAt: now,
        respondedAt: now,
      },
    })
  }
  // Mark any other open outreach for this case as filled
  await db.outreachLog.updateMany({
    where: { caseId: id, providerId: { not: provider_id }, status: 'sent' },
    data: { status: 'filled' },
  })

  // Auto-assign doctor if provider has exactly one
  const logId = existingLog?.id ?? (await db.outreachLog.findFirst({
    where: { caseId: id, providerId: provider_id, status: 'accepted' },
    select: { id: true },
  }))?.id
  if (logId) await autoAssignDoctorIfSingle(logId, provider_id).catch(() => null)

  await enqueueNotification(id)

  try {
    io?.to('ops').emit('case.status_changed', { caseId: id, fromStatus: c.status, toStatus: 'provider_accepted' })
    io?.to('ops').emit('case.accepted', { caseId: id, providerId: provider_id })
  } catch { /* non-fatal */ }

  return NextResponse.json({ status: 'provider_accepted' })
}
