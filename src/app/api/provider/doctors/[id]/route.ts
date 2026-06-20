import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const UpdateDoctorSchema = z.object({
  first_name:                z.string().min(1).max(50).trim().optional(),
  last_name:                 z.string().min(1).max(50).trim().optional(),
  phone:                     z.string().trim().max(30).optional().nullable(),
  dob:                       z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  sex:                       z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional().nullable(),
  specialties:               z.array(z.string().trim().min(1)).optional(),
  accepting_emergency_cases: z.boolean().optional(),
})

// PATCH /api/provider/doctors/:id — update a doctor's name
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id } = await params

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = UpdateDoctorSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const doctor = await db.doctor.findFirst({
    where: { id, providerId: session.user.providerId },
    select: { id: true },
  })
  if (!doctor) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const { first_name, last_name, phone, dob, sex, specialties, accepting_emergency_cases } = parsed.data

  const updated = await db.doctor.update({
    where: { id },
    data: {
      ...(first_name !== undefined && { firstName: first_name }),
      ...(last_name !== undefined && { lastName: last_name }),
      ...(phone !== undefined && { phone: phone ?? null }),
      ...(dob !== undefined && { dob: dob ? new Date(dob) : null }),
      ...(sex !== undefined && { sex: sex ?? null }),
      ...(specialties !== undefined && { specialties }),
      ...(accepting_emergency_cases !== undefined && { acceptingEmergencyCases: accepting_emergency_cases }),
    },
    select: { id: true, firstName: true, lastName: true, active: true },
  })

  return NextResponse.json({ id: updated.id, first_name: updated.firstName, last_name: updated.lastName, active: updated.active })
}

// DELETE /api/provider/doctors/:id — soft-delete (set active = false)
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const doctor = await db.doctor.findFirst({
    where: { id, providerId: session.user.providerId, active: true },
    select: { id: true },
  })
  if (!doctor) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  // Guard: cannot remove last active doctor
  const activeCount = await db.doctor.count({
    where: { providerId: session.user.providerId, active: true },
  })
  if (activeCount <= 1) {
    return NextResponse.json({ error: 'cannot_remove_last_doctor' }, { status: 409 })
  }

  await db.doctor.update({ where: { id }, data: { active: false } })

  return NextResponse.json({ success: true })
}
