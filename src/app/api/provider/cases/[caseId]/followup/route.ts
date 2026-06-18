import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { sendFollowupMessages } from '@/lib/sendFollowup'

const FOLLOWUP_WINDOW_DAYS = 7

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { caseId } = await params
  const providerId = session.user.providerId

  // Must have an accepted outreach log for this case
  const log = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'accepted' },
    select: { id: true },
  })
  if (!log) return NextResponse.json({ error: 'not_your_case' }, { status: 403 })

  const c = await db.case.findUnique({
    where: { id: caseId },
    select: { status: true, closedAt: true },
  })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (c.status !== 'closed') return NextResponse.json({ error: 'case_not_closed' }, { status: 409 })
  if (!c.closedAt) return NextResponse.json({ error: 'case_not_closed' }, { status: 409 })

  const daysSinceClosed = (Date.now() - c.closedAt.getTime()) / 86_400_000
  if (daysSinceClosed > FOLLOWUP_WINDOW_DAYS) {
    return NextResponse.json({ error: 'followup_window_expired' }, { status: 409 })
  }

  const existing = await db.followUpResponse.findFirst({ where: { caseId }, select: { id: true } })
  if (existing) return NextResponse.json({ error: 'followup_already_sent' }, { status: 409 })

  await sendFollowupMessages(caseId)

  return NextResponse.json({ success: true })
}
