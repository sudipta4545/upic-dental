import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'

const PatchSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('profile'),
    first_name: z.string().trim().min(1).max(50),
    last_name: z.string().trim().min(1).max(50),
    phone: z.string().trim().max(30).nullable().optional(),
    dob: z.string().nullable().optional(),   // ISO date string or null
    sex: z.string().trim().max(20).nullable().optional(),
  }),
  z.object({
    type: z.literal('password'),
    current_password: z.string().min(1),
    new_password: z.string().min(8),
  }),
  z.object({
    type: z.literal('email'),
    current_password: z.string().min(1),
    new_email: z.string().email(),
  }),
])

// GET /api/doctor/profile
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
      phone: true,
      dob: true,
      sex: true,
      provider: {
        select: {
          practiceName: true,
          phone: true,
          email: true,
          addressStreet: true,
          addressCity: true,
          addressState: true,
          addressZip: true,
          serviceRadiusMiles: true,
          acceptsNewPatients: true,
          available: true,
        },
      },
    },
  })
  if (!doctor) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { email: true },
  })

  return NextResponse.json({
    first_name: doctor.firstName,
    last_name: doctor.lastName,
    phone: doctor.phone ?? null,
    dob: doctor.dob ? doctor.dob.toISOString().split('T')[0] : null,
    sex: doctor.sex ?? null,
    email: user?.email ?? '',
    practice_name: doctor.provider.practiceName,
    practice_phone: doctor.provider.phone,
    practice_email: doctor.provider.email,
    practice_address_street: doctor.provider.addressStreet,
    practice_address_city: doctor.provider.addressCity,
    practice_address_state: doctor.provider.addressState,
    practice_address_zip: doctor.provider.addressZip,
    practice_service_radius_miles: doctor.provider.serviceRadiusMiles,
    practice_accepts_new_patients: doctor.provider.acceptsNewPatients,
    practice_available: doctor.provider.available,
  })
}

// PATCH /api/doctor/profile
export async function PATCH(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'doctor' || !session.user.doctorId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  if (parsed.data.type === 'profile') {
    const { first_name, last_name, phone, dob, sex } = parsed.data
    await db.doctor.update({
      where: { id: session.user.doctorId },
      data: {
        firstName: first_name,
        lastName: last_name,
        phone: phone ?? null,
        dob: dob ? new Date(dob) : null,
        sex: sex ?? null,
      },
    })
    await db.user.update({
      where: { id: session.user.id },
      data: { name: `${first_name} ${last_name}` },
    })
    return NextResponse.json({ success: true })
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { passwordHash: true },
  })
  if (!user) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const valid = await bcrypt.compare(parsed.data.current_password, user.passwordHash)
  if (!valid) return NextResponse.json({ error: 'wrong_password' }, { status: 403 })

  if (parsed.data.type === 'password') {
    const newHash = await bcrypt.hash(parsed.data.new_password, 12)
    await db.user.update({ where: { id: session.user.id }, data: { passwordHash: newHash } })
  } else {
    const taken = await db.user.findUnique({ where: { email: parsed.data.new_email }, select: { id: true } })
    if (taken && taken.id !== session.user.id) {
      return NextResponse.json({ error: 'email_taken', message: 'That email is already in use' }, { status: 409 })
    }
    await db.user.update({ where: { id: session.user.id }, data: { email: parsed.data.new_email } })
  }

  return NextResponse.json({ success: true })
}
