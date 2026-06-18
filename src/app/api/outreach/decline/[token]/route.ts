import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { notifyNextProvider } from '@/lib/outreachCascade'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3010'

// GET /api/outreach/decline/:token — provider clicks "Decline" in SMS/email
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  const log = await db.outreachLog.findUnique({
    where: { declineToken: token },
    select: { id: true, caseId: true, status: true, tokenExpiresAt: true },
  })

  if (!log) {
    return NextResponse.redirect(`${APP_URL}/outreach/expired`)
  }

  // Idempotent — already declined
  if (log.status === 'declined') {
    return NextResponse.redirect(`${APP_URL}/outreach/declined`)
  }

  // Token expired or case already filled/accepted
  if (log.status !== 'sent' || log.tokenExpiresAt < new Date()) {
    return NextResponse.redirect(`${APP_URL}/outreach/expired`)
  }

  await db.outreachLog.update({
    where: { id: log.id },
    data: { status: 'declined', respondedAt: new Date() },
  })

  console.log(JSON.stringify({
    level: 'info',
    event: 'token.consumed',
    type: 'decline',
    caseId: log.caseId,
    logId: log.id,
  }))

  // Auto-cascade to next ranked provider
  await notifyNextProvider(log.caseId).catch(() => null)

  return NextResponse.redirect(`${APP_URL}/outreach/declined`)
}
