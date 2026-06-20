import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { notifyPatientAppointmentRescheduled } from '@/lib/patientNotify'
import { getSettings } from '@/lib/settings'

// PATCH /api/provider/cases/:caseId/reschedule
// Updates appointment_at on an already-scheduled case (no status change).
export async function PATCH(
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

  const { appointment_at, note } = body as Record<string, unknown>

  if (typeof appointment_at !== 'string' || !appointment_at.trim()) {
    return NextResponse.json({ error: 'appointment_at_required' }, { status: 422 })
  }

  const apptDate = new Date(appointment_at)
  if (isNaN(apptDate.getTime())) {
    return NextResponse.json({ error: 'invalid_appointment_at' }, { status: 422 })
  }

  // Verify provider owns this case and get assigned doctor
  const log = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'accepted' },
    select: { id: true, doctor: { select: { firstName: true, lastName: true } } },
  })
  if (!log) {
    return NextResponse.json({ error: 'no_accepted_outreach' }, { status: 409 })
  }

  const [caseRow, provider] = await Promise.all([
    db.case.findUnique({
      where: { id: caseId },
      select: { status: true, caseNumber: true, appointmentAt: true, patientPhone: true, patientEmail: true },
    }),
    db.provider.findUnique({
      where: { id: providerId },
      select: {
        practiceName: true,
        phone: true,
        doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
      },
    }),
  ])
  if (!caseRow) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (caseRow.status !== 'appointment_scheduled') {
    return NextResponse.json({ error: 'not_scheduled', status: caseRow.status }, { status: 409 })
  }

  const fmtDate = apptDate.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })

  const noteText = typeof note === 'string' && note.trim()
    ? `[Rescheduled to ${fmtDate}] ${note.trim()}`
    : `Appointment rescheduled to ${fmtDate} by ${provider?.practiceName ?? providerId}`

  await db.$transaction([
    db.case.update({
      where: { id: caseId },
      data: { appointmentAt: apptDate },
    }),
    db.caseStatusHistory.create({
      data: {
        caseId,
        fromStatus: 'appointment_scheduled',
        toStatus: 'appointment_scheduled',
        changedBy: `provider:${providerId}`,
        note: noteText,
      },
    }),
    db.caseNote.create({
      data: {
        caseId,
        authorId: session.user.id,
        body: noteText,
      },
    }),
  ])

  // Fire-and-forget patient notification
  if (provider) {
    const doc = log?.doctor ?? provider.doctors[0]
    const dentistName = doc ? `Dr. ${doc.firstName} ${doc.lastName}` : provider.practiceName
    getSettings().then((cfg) =>
      notifyPatientAppointmentRescheduled({
        caseNumber:       caseRow.caseNumber,
        patientPhone:     caseRow.patientPhone,
        patientEmail:     caseRow.patientEmail,
        providerName:     provider.practiceName,
        dentistName,
        providerPhone:    provider.phone,
        appointmentAt:    apptDate.toISOString(),
        oldAppointmentAt: caseRow.appointmentAt?.toISOString() ?? null,
        channels:         cfg.notify_appointment_rescheduled_channels,
      })
    ).catch((err: Error) => console.error(JSON.stringify({
      level: 'error', event: 'reschedule.notify_failed', caseId, error: err.message,
    })))
  }

  return NextResponse.json({ success: true, appointment_at: apptDate.toISOString() })
}
