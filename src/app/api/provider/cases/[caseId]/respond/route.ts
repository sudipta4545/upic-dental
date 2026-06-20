import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { notifyNextProvider } from '@/lib/outreachCascade'
import { enqueueNotification } from '@/lib/queue'
import { autoAssignDoctorIfSingle } from '@/lib/autoAssignDoctor'

// POST /api/provider/cases/:caseId/respond — accept or decline from provider UI
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { caseId } = await params
  const providerId = session.user.providerId

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const { action } = body as Record<string, unknown>
  if (action !== 'accept' && action !== 'decline') {
    return NextResponse.json({ error: 'action must be accept or decline' }, { status: 422 })
  }

  // ── Find the provider's outreach log for this case ────────────────────────
  const log = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'sent' },
    select: { id: true },
  })

  if (!log) {
    return NextResponse.json({ error: 'no_pending_outreach' }, { status: 409 })
  }

  // ── Fetch case ────────────────────────────────────────────────────────────
  const caseRow = await db.case.findUnique({
    where: { id: caseId },
    select: { status: true, caseNumber: true },
  })
  if (!caseRow) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (caseRow.status !== 'matched_outreach_pending') {
    return NextResponse.json({ error: 'case_not_actionable', status: caseRow.status }, { status: 409 })
  }

  if (action === 'accept') {
    const { doctor_id } = body as Record<string, unknown>

    const provider = await db.provider.findUnique({
      where: { id: providerId },
      select: { practiceName: true },
    })

    await db.$transaction([
      db.outreachLog.update({
        where: { id: log.id },
        data: {
          status: 'accepted',
          respondedAt: new Date(),
          ...(typeof doctor_id === 'string' ? { doctorId: doctor_id } : {}),
        },
      }),
      db.outreachLog.updateMany({
        where: { caseId, id: { not: log.id }, status: 'sent' },
        data: { status: 'filled' },
      }),
      db.case.update({
        where: { id: caseId },
        data: { status: 'provider_accepted', acceptedProviderId: providerId, handedOffAt: new Date() },
      }),
      db.caseStatusHistory.create({
        data: {
          caseId,
          fromStatus: 'matched_outreach_pending',
          toStatus: 'provider_accepted',
          changedBy: `provider:${providerId}`,
          note: `Accepted via dashboard by ${provider?.practiceName ?? providerId}`,
        },
      }),
    ])

    // Auto-assign if no doctor explicitly selected and provider has only one doctor
    if (typeof doctor_id !== 'string') {
      await autoAssignDoctorIfSingle(log.id, providerId).catch(() => null)
    }

    await enqueueNotification(caseId)

    return NextResponse.json({ success: true, action: 'accept', case_number: caseRow.caseNumber })
  }

  // ── Decline ───────────────────────────────────────────────────────────────
  await db.outreachLog.update({
    where: { id: log.id },
    data: { status: 'declined', respondedAt: new Date() },
  })

  // Auto-cascade to next ranked provider
  await notifyNextProvider(caseId).catch(() => null)

  return NextResponse.json({ success: true, action: 'decline', case_number: caseRow.caseNumber })
}
