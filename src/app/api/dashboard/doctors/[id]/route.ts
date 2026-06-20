import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const putSchema = z.object({
  first_name:                z.string().trim().min(1).max(50),
  last_name:                 z.string().trim().min(1).max(50),
  phone:                     z.string().trim().max(30).optional().nullable(),
  dob:                       z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  sex:                       z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional().nullable(),
  specialties:               z.array(z.string().trim().min(1)).optional(),
  accepting_emergency_cases: z.boolean().optional(),
})

const patchSchema = z.object({
  active: z.boolean().optional(),
  provider_id: z.string().uuid().optional(),
}).refine(d => d.active !== undefined || d.provider_id !== undefined, {
  message: 'At least one of active or provider_id is required',
})

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params

  const doctor = await db.doctor.findUnique({
    where: { id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      dob: true,
      sex: true,
      specialties: true,
      acceptingEmergencyCases: true,
      active: true,
      createdAt: true,
      provider: { select: { id: true, practiceName: true } },
      users: { select: { id: true, name: true, email: true, active: true } },
    },
  })
  if (!doctor) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({
    id: doctor.id,
    first_name: doctor.firstName,
    last_name: doctor.lastName,
    phone: doctor.phone,
    dob: doctor.dob ? doctor.dob.toISOString().slice(0, 10) : null,
    sex: doctor.sex,
    specialties: doctor.specialties,
    accepting_emergency_cases: doctor.acceptingEmergencyCases,
    active: doctor.active,
    created_at: doctor.createdAt.toISOString(),
    practice_name: doctor.provider.practiceName,
    provider_id: doctor.provider.id,
    users: doctor.users,
  })
}

export async function PUT(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params

  const body = await req.json().catch(() => null)
  const parsed = putSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const existing = await db.doctor.findUnique({ where: { id }, select: { id: true } })
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { first_name, last_name, phone, dob, sex, specialties, accepting_emergency_cases } = parsed.data

  await db.doctor.update({
    where: { id },
    data: {
      firstName: first_name,
      lastName: last_name,
      ...(phone !== undefined && { phone: phone ?? null }),
      ...(dob !== undefined && { dob: dob ? new Date(dob) : null }),
      ...(sex !== undefined && { sex: sex ?? null }),
      ...(specialties !== undefined && { specialties }),
      ...(accepting_emergency_cases !== undefined && { acceptingEmergencyCases: accepting_emergency_cases }),
    },
  })

  return NextResponse.json({ id })
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params

  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed' }, { status: 422 })
  }

  const existing = await db.doctor.findUnique({ where: { id }, select: { id: true } })
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  await db.doctor.update({
    where: { id },
    data: {
      ...(parsed.data.active !== undefined && { active: parsed.data.active }),
      ...(parsed.data.provider_id && { providerId: parsed.data.provider_id }),
    },
  })

  return NextResponse.json({ success: true })
}
