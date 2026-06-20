import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const c = await db.case.findUnique({
    where: { id },
    select: {
      id: true,
      caseNumber: true,
      status: true,
      urgency: true,
      issueCategories: true,
      issueOtherText: true,
      patientFirst: true,
      patientLast: true,
      patientZip: true,
      insuranceText: true,
      createdAt: true,
      handedOffAt: true,
      appointmentAt: true,
      closedAt: true,
      patientId: true,
      acceptedProvider: {
        select: {
          practiceName: true,
          phone: true,
          email: true,
          addressStreet: true,
          addressCity: true,
          addressState: true,
          addressZip: true,
          doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' },
        select: { toStatus: true, createdAt: true },
      },
      followUpResponses: {
        orderBy: { receivedAt: 'desc' },
        select: { channel: true, receivedCare: true, receivedAt: true },
      },
    },
  })

  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (c.patientId !== session.user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  return NextResponse.json({
    id:               c.id,
    case_number:      c.caseNumber,
    status:           c.status,
    urgency:          c.urgency,
    issue_categories: c.issueCategories,
    issue_other_text: c.issueOtherText,
    patient_first:    c.patientFirst,
    patient_last:     c.patientLast,
    patient_zip:      c.patientZip,
    insurance_text:   c.insuranceText,
    created_at:       c.createdAt.toISOString(),
    handed_off_at:    c.handedOffAt?.toISOString() ?? null,
    appointment_at:   c.appointmentAt?.toISOString() ?? null,
    closed_at:        c.closedAt?.toISOString() ?? null,
    accepted_provider: c.acceptedProvider
      ? (() => {
          const doc = c.acceptedProvider.doctors[0]
          return {
            practice_name:  c.acceptedProvider.practiceName,
            dentist_first:  doc?.firstName ?? '',
            dentist_last:   doc?.lastName ?? '',
            phone:          c.acceptedProvider.phone,
            email:          c.acceptedProvider.email,
            address_street: c.acceptedProvider.addressStreet,
            address_city:   c.acceptedProvider.addressCity,
            address_state:  c.acceptedProvider.addressState,
            address_zip:    c.acceptedProvider.addressZip,
          }
        })()
      : null,
    status_history: c.statusHistory.map((h) => ({
      to_status:  h.toStatus,
      created_at: h.createdAt.toISOString(),
    })),
    follow_up_responses: c.followUpResponses.map((r) => ({
      channel:       r.channel,
      received_care: r.receivedCare,
      received_at:   r.receivedAt.toISOString(),
    })),
  })
}
