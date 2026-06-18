import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

type ProviderUpdatableStatus = 'contacted' | 'appointment_scheduled' | 'closed'

const ALLOWED_STATUSES: ProviderUpdatableStatus[] = ['contacted', 'appointment_scheduled', 'closed']

// Statuses the case must be in before this transition is allowed
const VALID_FROM: Record<ProviderUpdatableStatus, string[]> = {
  contacted:             ['provider_accepted', 'handed_off'],
  appointment_scheduled: ['provider_accepted', 'handed_off', 'contacted'],
  closed:                ['provider_accepted', 'handed_off', 'contacted', 'appointment_scheduled'],
}

const STATUS_LABEL: Record<ProviderUpdatableStatus, string> = {
  contacted:             'Contacted',
  appointment_scheduled: 'Appointment scheduled',
  closed:                'Treated / closed',
}

// POST /api/provider/cases/:caseId/update-status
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

  const { status, note, appointment_at } = body as Record<string, unknown>

  if (!ALLOWED_STATUSES.includes(status as ProviderUpdatableStatus)) {
    return NextResponse.json({ error: 'invalid_status', allowed: ALLOWED_STATUSES }, { status: 422 })
  }

  const newStatus = status as ProviderUpdatableStatus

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

  if (!VALID_FROM[newStatus].includes(caseRow.status)) {
    return NextResponse.json(
      { error: 'invalid_transition', from: caseRow.status, to: newStatus },
      { status: 409 }
    )
  }

  const provider = await db.provider.findUnique({
    where: { id: providerId },
    select: { practiceName: true },
  })

  const noteText = typeof note === 'string' && note.trim()
    ? note.trim().slice(0, 500)
    : `${STATUS_LABEL[newStatus]} by ${provider?.practiceName ?? providerId}`

  const hasUserNote = typeof note === 'string' && note.trim().length > 0

  await db.$transaction([
    db.case.update({
      where: { id: caseId },
      data: {
        status: newStatus,
        ...(newStatus === 'closed' ? { closedAt: new Date() } : {}),
        ...(newStatus === 'appointment_scheduled' && typeof appointment_at === 'string' && appointment_at
          ? { appointmentAt: new Date(appointment_at) }
          : {}),
      },
    }),
    db.caseStatusHistory.create({
      data: {
        caseId,
        fromStatus: caseRow.status,
        toStatus: newStatus,
        changedBy: `provider:${providerId}`,
        note: noteText,
      },
    }),
    ...(hasUserNote
      ? [db.caseNote.create({
          data: {
            caseId,
            authorId: session.user.id,
            body: `[${STATUS_LABEL[newStatus]}] ${note.trim()}`,
          },
        })]
      : []),
  ])

  return NextResponse.json({ success: true, status: newStatus, case_number: caseRow.caseNumber })
}
