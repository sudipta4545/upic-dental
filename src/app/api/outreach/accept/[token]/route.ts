import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { validateOutreachToken } from '@/lib/tokens'
import { enqueueNotification } from '@/lib/queue'
import { autoAssignDoctorIfSingle } from '@/lib/autoAssignDoctor'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3010'

// GET /api/outreach/accept/:token — provider clicks "Accept" in SMS/email
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  const log = await validateOutreachToken(token, 'accept')

  if (!log) {
    return NextResponse.redirect(`${APP_URL}/outreach/expired`)
  }

  // Check if case is already accepted (idempotent — provider may click twice)
  const caseRow = await db.case.findUnique({
    where: { id: log.caseId },
    select: { status: true, caseNumber: true },
  })

  if (!caseRow) {
    return NextResponse.redirect(`${APP_URL}/outreach/expired`)
  }

  if (caseRow.status === 'provider_accepted') {
    const provider = await db.provider.findUnique({
      where: { id: log.providerId },
      select: { practiceName: true },
    })
    return NextResponse.redirect(
      `${APP_URL}/outreach/accepted?practice=${encodeURIComponent(provider?.practiceName ?? '')}&case=${caseRow.caseNumber}&already=1`
    )
  }

  if (caseRow.status !== 'matched_outreach_pending') {
    // Case moved to a terminal status (filled, closed, etc.)
    return NextResponse.redirect(`${APP_URL}/outreach/expired`)
  }

  // ── Fetch provider name before transaction ────────────────────────────────
  const provider = await db.provider.findUnique({
    where: { id: log.providerId },
    select: { practiceName: true },
  })

  // ── Atomic transition ─────────────────────────────────────────────────────
  await db.$transaction([
    // Mark this log accepted
    db.outreachLog.update({
      where: { id: log.id },
      data: { status: 'accepted', respondedAt: new Date() },
    }),
    // Mark every other outstanding log for this case as filled
    db.outreachLog.updateMany({
      where: { caseId: log.caseId, id: { not: log.id }, status: 'sent' },
      data: { status: 'filled' },
    }),
    // Update the case
    db.case.update({
      where: { id: log.caseId },
      data: {
        status: 'provider_accepted',
        acceptedProviderId: log.providerId,
        handedOffAt: new Date(),
      },
    }),
    // Status history
    db.caseStatusHistory.create({
      data: {
        caseId: log.caseId,
        fromStatus: 'matched_outreach_pending',
        toStatus: 'provider_accepted',
        changedBy: `provider:${log.providerId}`,
        note: `Accepted by ${provider?.practiceName ?? log.providerId}`,
      },
    }),
  ])

  // Auto-assign doctor if provider has exactly one
  await autoAssignDoctorIfSingle(log.id, log.providerId).catch(() => null)

  await enqueueNotification(log.caseId)

  console.log(JSON.stringify({
    level: 'info',
    event: 'token.consumed',
    type: 'accept',
    caseId: log.caseId,
    providerId: log.providerId,
    practice: provider?.practiceName,
  }))

  return NextResponse.redirect(
    `${APP_URL}/outreach/accepted?practice=${encodeURIComponent(provider?.practiceName ?? '')}&case=${caseRow.caseNumber}`
  )
}
