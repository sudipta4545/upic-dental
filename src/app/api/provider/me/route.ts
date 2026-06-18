import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

// GET /api/provider/me — provider session auth required
export async function GET() {
  const session = await auth()

  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const p = await db.provider.findUnique({
    where: { id: session.user.providerId },
    select: {
      id: true,
      practiceName: true,
      dentistFirst: true,
      dentistLast: true,
      phone: true,
      email: true,
      addressStreet: true,
      addressCity: true,
      addressState: true,
      addressZip: true,
      serviceRadiusMiles: true,
      emergencyServices: true,
      availabilityNotes: true,
      acceptsNewPatients: true,
      available: true,
      availableUpdatedAt: true,
      availabilityToken: true,
      outreachLogs: {
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          channel: true,
          status: true,
          sentAt: true,
          respondedAt: true,
          case: {
            select: {
              id: true,
              caseNumber: true,
              urgency: true,
              issueCategories: true,
              patientZip: true,
              status: true,
              createdAt: true,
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

  if (!p) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? `http://localhost:${process.env.PORT ?? 3010}`

  return NextResponse.json({
    id: p.id,
    practice_name: p.practiceName,
    dentist_first: p.dentistFirst,
    dentist_last: p.dentistLast,
    phone: p.phone,
    email: p.email,
    address_street: p.addressStreet,
    address_city: p.addressCity,
    address_state: p.addressState,
    address_zip: p.addressZip,
    service_radius_miles: p.serviceRadiusMiles,
    emergency_services: p.emergencyServices,
    availability_notes: p.availabilityNotes,
    accepts_new_patients: p.acceptsNewPatients,
    available: p.available,
    available_updated_at: p.availableUpdatedAt?.toISOString() ?? null,
    availability_toggle_url: `${appUrl}/provider/toggle/${p.availabilityToken}`,
    outreach_logs: p.outreachLogs.map((l) => ({
      id: l.id,
      channel: l.channel,
      status: l.status,
      sent_at: l.sentAt.toISOString(),
      responded_at: l.respondedAt?.toISOString() ?? null,
      case: {
        id: l.case.id,
        case_number: l.case.caseNumber,
        urgency: l.case.urgency,
        issue_categories: l.case.issueCategories,
        patient_zip: l.case.patientZip,
        status: l.case.status,
        created_at: l.case.createdAt.toISOString(),
        last_note: l.case.statusHistory[0]?.note ?? null,
      },
    })),
  })
}
