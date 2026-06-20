import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const CreateDoctorSchema = z.object({
  first_name: z.string().min(1).max(50).trim(),
  last_name: z.string().min(1).max(50).trim(),
})

// GET /api/provider/doctors — list active doctors for the authenticated provider
export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const doctors = await db.doctor.findMany({
    where: { providerId: session.user.providerId, active: true },
    select: { id: true, firstName: true, lastName: true, active: true },
    orderBy: { createdAt: 'asc' },
  })

  return NextResponse.json(
    doctors.map(d => ({ id: d.id, first_name: d.firstName, last_name: d.lastName, active: d.active }))
  )
}

// POST /api/provider/doctors — add a new doctor
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = CreateDoctorSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const doctor = await db.doctor.create({
    data: {
      providerId: session.user.providerId,
      firstName: parsed.data.first_name,
      lastName: parsed.data.last_name,
    },
    select: { id: true, firstName: true, lastName: true, active: true },
  })

  return NextResponse.json({ id: doctor.id, first_name: doctor.firstName, last_name: doctor.lastName, active: doctor.active }, { status: 201 })
}
