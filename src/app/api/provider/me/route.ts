import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ProviderUpdateSchema } from '@/schemas/provider'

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
      doctors: {
        where: { active: true },
        select: { id: true, firstName: true, lastName: true, active: true },
        orderBy: { createdAt: 'asc' },
      },
      outreachLogs: {
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          channel: true,
          status: true,
          sentAt: true,
          respondedAt: true,
          tokenExpiresAt: true,
          doctor: {
            select: { id: true, firstName: true, lastName: true, active: true },
          },
          case: {
            select: {
              id: true,
              caseNumber: true,
              urgency: true,
              issueCategories: true,
              patientZip: true,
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

  if (!p) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? `http://localhost:${process.env.PORT ?? 3010}`

  return NextResponse.json({
    id: p.id,
    practice_name: p.practiceName,
    doctors: p.doctors.map(d => ({ id: d.id, first_name: d.firstName, last_name: d.lastName, active: d.active })),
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
      token_expires_at: l.tokenExpiresAt?.toISOString() ?? null,
      doctor: l.doctor
        ? { id: l.doctor.id, first_name: l.doctor.firstName, last_name: l.doctor.lastName, active: l.doctor.active }
        : null,
      case: {
        id: l.case.id,
        case_number: l.case.caseNumber,
        urgency: l.case.urgency,
        issue_categories: l.case.issueCategories,
        patient_zip: l.case.patientZip,
        status: l.case.status,
        created_at: l.case.createdAt.toISOString(),
        appointment_at: l.case.appointmentAt?.toISOString() ?? null,
        last_note: l.case.statusHistory[0]?.note ?? null,
      },
    })),
  })
}

// PATCH /api/provider/me — update own profile (practice info only; doctors managed via /api/provider/doctors)
export async function PATCH(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = ProviderUpdateSchema.omit({ active: true }).safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const d = parsed.data
  await db.provider.update({
    where: { id: session.user.providerId },
    data: {
      ...(d.practice_name        !== undefined ? { practiceName: d.practice_name }                : {}),
      ...(d.phone                !== undefined ? { phone: d.phone }                               : {}),
      ...(d.email                !== undefined ? { email: d.email }                               : {}),
      ...(d.address_street       !== undefined ? { addressStreet: d.address_street }              : {}),
      ...(d.address_city         !== undefined ? { addressCity: d.address_city }                  : {}),
      ...(d.address_state        !== undefined ? { addressState: d.address_state }                : {}),
      ...(d.address_zip          !== undefined ? { addressZip: d.address_zip }                    : {}),
      ...(d.service_radius_miles !== undefined ? { serviceRadiusMiles: d.service_radius_miles }   : {}),
      ...(d.emergency_services   !== undefined ? { emergencyServices: d.emergency_services }      : {}),
      ...(d.accepts_new_patients !== undefined ? { acceptsNewPatients: d.accepts_new_patients }   : {}),
      ...(d.availability_notes   !== undefined ? { availabilityNotes: d.availability_notes }      : {}),
    },
  })

  return NextResponse.json({ success: true })
}
