import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { notifyPatientAppointmentScheduled, notifyPatientContacted, notifyPatientCaseClosed } from '@/lib/patientNotify'
import { getSettings } from '@/lib/settings'

type UpdatableStatus = 'contacted' | 'appointment_scheduled' | 'appointment_confirmed' | 'closed'

const ALLOWED_STATUSES: UpdatableStatus[] = ['contacted', 'appointment_scheduled', 'appointment_confirmed', 'closed']

const VALID_FROM: Record<UpdatableStatus, string[]> = {
  contacted:              ['provider_accepted', 'handed_off'],
  appointment_scheduled:  ['provider_accepted', 'handed_off', 'contacted'],
  appointment_confirmed:  ['appointment_scheduled'],
  closed:                 ['provider_accepted', 'handed_off', 'contacted', 'appointment_scheduled', 'appointment_confirmed'],
}

const STATUS_LABEL: Record<UpdatableStatus, string> = {
  contacted:             'Contacted',
  appointment_scheduled: 'Appointment scheduled',
  appointment_confirmed: 'Appointment confirmed',
  closed:                'Treated / closed',
}

// POST /api/doctor/cases/:caseId/update-status
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'doctor' || !session.user.doctorId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { caseId } = await params
  const doctorId = session.user.doctorId

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const { status, note, appointment_at } = body as Record<string, unknown>

  if (!ALLOWED_STATUSES.includes(status as UpdatableStatus)) {
    return NextResponse.json({ error: 'invalid_status', allowed: ALLOWED_STATUSES }, { status: 422 })
  }

  const newStatus = status as UpdatableStatus

  // Verify this doctor is assigned to the case
  const log = await db.outreachLog.findFirst({
    where: { caseId, doctorId, status: 'accepted' },
    select: {
      id: true,
      providerId: true,
      provider: {
        select: {
          practiceName: true,
          phone: true,
          email: true,
        },
      },
    },
  })
  if (!log) return NextResponse.json({ error: 'no_accepted_outreach' }, { status: 409 })

  const caseRow = await db.case.findUnique({
    where: { id: caseId },
    select: { status: true, caseNumber: true, patientPhone: true, patientEmail: true },
  })
  if (!caseRow) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (!VALID_FROM[newStatus].includes(caseRow.status)) {
    return NextResponse.json(
      { error: 'invalid_transition', from: caseRow.status, to: newStatus },
      { status: 409 }
    )
  }

  const doctor = await db.doctor.findUnique({
    where: { id: doctorId },
    select: { firstName: true, lastName: true },
  })
  const dentistName = doctor ? `Dr. ${doctor.firstName} ${doctor.lastName}` : log.provider.practiceName

  const noteText = typeof note === 'string' && note.trim()
    ? note.trim().slice(0, 500)
    : `${STATUS_LABEL[newStatus]} by ${dentistName}`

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
        changedBy: `doctor:${doctorId}`,
        note: noteText,
      },
    }),
    ...(hasUserNote
      ? [db.caseNote.create({
          data: {
            caseId,
            authorId: session.user.id,
            body: `[${STATUS_LABEL[newStatus]}] ${(note as string).trim()}`,
          },
        })]
      : []),
  ])

  getSettings().then((cfg) => {
    if (newStatus === 'closed') {
      return notifyPatientCaseClosed({
        caseNumber:    caseRow.caseNumber,
        patientPhone:  caseRow.patientPhone,
        patientEmail:  caseRow.patientEmail,
        providerName:  log.provider.practiceName,
        dentistName,
        providerPhone: log.provider.phone,
        providerEmail: log.provider.email,
        channels:      cfg.notify_case_closed_channels,
      })
    }
    if (newStatus === 'contacted') {
      return notifyPatientContacted({
        caseNumber:    caseRow.caseNumber,
        patientPhone:  caseRow.patientPhone,
        patientEmail:  caseRow.patientEmail,
        providerName:  log.provider.practiceName,
        dentistName,
        providerPhone: log.provider.phone,
        providerEmail: log.provider.email,
        channels:      cfg.notify_contacted_channels,
      })
    }
    if (newStatus === 'appointment_scheduled' && typeof appointment_at === 'string' && appointment_at) {
      return notifyPatientAppointmentScheduled({
        caseNumber:    caseRow.caseNumber,
        patientPhone:  caseRow.patientPhone,
        patientEmail:  caseRow.patientEmail,
        providerName:  log.provider.practiceName,
        dentistName,
        providerPhone: log.provider.phone,
        appointmentAt: appointment_at,
        channels:      cfg.notify_appointment_scheduled_channels,
      })
    }
  }).catch((err: Error) => console.error(JSON.stringify({
    level: 'error', event: 'doctor.update_status.notify_failed', caseId, error: err.message,
  })))

  return NextResponse.json({ success: true, status: newStatus, case_number: caseRow.caseNumber })
}
