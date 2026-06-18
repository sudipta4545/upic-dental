import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

// POST /api/provider/cases/:caseId/close — mark case as treated/closed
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

  // Verify provider owns this case
  const log = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'accepted' },
    select: { id: true },
  })
  if (!log) {
    return NextResponse.json({ error: 'no_accepted_outreach' }, { status: 409 })
  }

  const caseRow = await db.case.findUnique({
    where: { id: caseId },
    select: { status: true, caseNumber: true },
  })
  if (!caseRow) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (caseRow.status !== 'provider_accepted') {
    return NextResponse.json({ error: 'case_not_closeable', status: caseRow.status }, { status: 409 })
  }

  let note: string | undefined
  try {
    const body = await req.json()
    if (typeof body?.note === 'string' && body.note.trim()) {
      note = body.note.trim().slice(0, 500)
    }
  } catch { /* note is optional */ }

  const provider = await db.provider.findUnique({
    where: { id: providerId },
    select: { practiceName: true },
  })

  await db.$transaction([
    db.case.update({
      where: { id: caseId },
      data: { status: 'closed', closedAt: new Date() },
    }),
    db.caseStatusHistory.create({
      data: {
        caseId,
        fromStatus: 'provider_accepted',
        toStatus: 'closed',
        changedBy: `provider:${providerId}`,
        note: note ?? `Marked as treated by ${provider?.practiceName ?? providerId}`,
      },
    }),
  ])

  return NextResponse.json({ success: true, case_number: caseRow.caseNumber })
}
