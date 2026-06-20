import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

// GET /api/doctor/me — returns doctor profile + assigned cases
export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'doctor' || !session.user.doctorId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const doctor = await db.doctor.findUnique({
    where: { id: session.user.doctorId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      provider: { select: { practiceName: true, phone: true, email: true } },
      outreachLogs: {
        where: { status: 'accepted' },
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          channel: true,
          status: true,
          sentAt: true,
          respondedAt: true,
          tokenExpiresAt: true,
          case: {
            select: {
              id: true,
              caseNumber: true,
              urgency: true,
              issueCategories: true,
              patientZip: true,
              patientFirst: true,
              patientLast: true,
              patientPhone: true,
              status: true,
              createdAt: true,
              appointmentAt: true,
              statusHistory: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: { note: true, toStatus: true, createdAt: true },
              },
            },
          },
        },
      },
    },
  })

  if (!doctor) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  return NextResponse.json({
    id: doctor.id,
    first_name: doctor.firstName,
    last_name: doctor.lastName,
    practice_name: doctor.provider.practiceName,
    practice_phone: doctor.provider.phone,
    practice_email: doctor.provider.email,
    outreach_logs: doctor.outreachLogs.map((l) => ({
      id: l.id,
      channel: l.channel,
      status: l.status,
      sent_at: l.sentAt.toISOString(),
      responded_at: l.respondedAt?.toISOString() ?? null,
      token_expires_at: l.tokenExpiresAt?.toISOString() ?? null,
      doctor: null,
      case: {
        id: l.case.id,
        case_number: l.case.caseNumber,
        urgency: l.case.urgency,
        issue_categories: l.case.issueCategories,
        patient_zip: l.case.patientZip,
        patient_first: l.case.patientFirst,
        patient_last: l.case.patientLast,
        patient_phone: l.case.patientPhone,
        status: l.case.status,
        created_at: l.case.createdAt.toISOString(),
        appointment_at: l.case.appointmentAt?.toISOString() ?? null,
        last_note: l.case.statusHistory[0]?.note ?? null,
      },
    })),
  })
}
