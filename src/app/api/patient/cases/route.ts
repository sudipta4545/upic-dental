import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const cases = await db.case.findMany({
    where: { patientId: session.user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      caseNumber: true,
      status: true,
      urgency: true,
      issueCategories: true,
      createdAt: true,
      appointmentAt: true,
      closedAt: true,
      acceptedProvider: {
        select: { practiceName: true, dentistFirst: true, dentistLast: true, addressCity: true, addressState: true },
      },
    },
  })

  return NextResponse.json(cases.map((c) => ({
    id:                c.id,
    case_number:       c.caseNumber,
    status:            c.status,
    urgency:           c.urgency,
    issue_categories:  c.issueCategories,
    created_at:        c.createdAt.toISOString(),
    appointment_at:    c.appointmentAt?.toISOString() ?? null,
    closed_at:         c.closedAt?.toISOString() ?? null,
    accepted_provider: c.acceptedProvider
      ? {
          practice_name: c.acceptedProvider.practiceName,
          dentist_first: c.acceptedProvider.dentistFirst,
          dentist_last:  c.acceptedProvider.dentistLast,
          address_city:  c.acceptedProvider.addressCity,
          address_state: c.acceptedProvider.addressState,
        }
      : null,
  })))
}
