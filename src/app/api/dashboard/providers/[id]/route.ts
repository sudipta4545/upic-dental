import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ProviderUpdateSchema } from '@/schemas/provider'

type Params = { params: Promise<{ id: string }> }

// GET /api/dashboard/providers/:id — full provider detail
export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await params

  const p = await db.provider.findUnique({
    where: { id },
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
      active: true,
      createdAt: true,
      updatedAt: true,
      doctors: {
        where: { active: true },
        select: { id: true, firstName: true, lastName: true, active: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  })

  if (!p) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? `http://localhost:${process.env.PORT ?? 3010}`
  const firstDoc = p.doctors[0]

  return NextResponse.json({
    id: p.id,
    practice_name: p.practiceName,
    dentist_first: firstDoc?.firstName ?? '',
    dentist_last: firstDoc?.lastName ?? '',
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
    active: p.active,
    created_at: p.createdAt.toISOString(),
    updated_at: p.updatedAt.toISOString(),
  })
}

// PUT /api/dashboard/providers/:id — update non-geometry fields
export async function PUT(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await params

  const exists = await db.provider.findUnique({ where: { id }, select: { id: true } })
  if (!exists) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = ProviderUpdateSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const d = parsed.data

  const updated = await db.provider.update({
    where: { id },
    data: {
      ...(d.practice_name !== undefined && { practiceName: d.practice_name }),
      ...(d.phone !== undefined && { phone: d.phone }),
      ...(d.email !== undefined && { email: d.email }),
      ...(d.address_street !== undefined && { addressStreet: d.address_street }),
      ...(d.address_city !== undefined && { addressCity: d.address_city }),
      ...(d.address_state !== undefined && { addressState: d.address_state }),
      ...(d.address_zip !== undefined && { addressZip: d.address_zip }),
      ...(d.service_radius_miles !== undefined && { serviceRadiusMiles: d.service_radius_miles }),
      ...(d.emergency_services !== undefined && { emergencyServices: d.emergency_services }),
      ...(d.accepts_new_patients !== undefined && { acceptsNewPatients: d.accepts_new_patients }),
      ...(d.availability_notes !== undefined && { availabilityNotes: d.availability_notes }),
      ...(d.active !== undefined && { active: d.active }),
    },
    select: { id: true, practiceName: true, updatedAt: true },
  })

  return NextResponse.json({ id: updated.id, updated_at: updated.updatedAt.toISOString() })
}

// DELETE /api/dashboard/providers/:id — soft-delete (active = false)
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await params

  const exists = await db.provider.findUnique({ where: { id }, select: { id: true } })
  if (!exists) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  await db.provider.update({
    where: { id },
    data: { active: false, available: false },
  })

  return NextResponse.json({ success: true })
}
