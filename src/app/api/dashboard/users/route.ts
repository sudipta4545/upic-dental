import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const createSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('ops'),
    email: z.string().email(),
    name: z.string().min(1).max(100),
    password: z.string().min(8).max(128),
  }),
  z.object({
    role: z.literal('provider'),
    email: z.string().email(),
    name: z.string().min(1).max(100),
    password: z.string().min(8).max(128),
    providerId: z.string().uuid(),
  }),
  z.object({
    role: z.literal('patient'),
    email: z.string().email(),
    name: z.string().min(1).max(100),
    password: z.string().min(8).max(128),
  }),
  z.object({
    role: z.literal('doctor'),
    email: z.string().email(),
    name: z.string().min(1).max(100),
    password: z.string().min(8).max(128),
    doctorId: z.string().uuid(),
  }),
])

export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const users = await db.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      active: true,
      createdAt: true,
      provider: { select: { id: true, practiceName: true, doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 } } },
      doctor: { select: { id: true, firstName: true, lastName: true, provider: { select: { practiceName: true } } } },
    },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  })

  return NextResponse.json(users)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 })
  }

  const existing = await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } })
  if (existing) {
    return NextResponse.json({ error: 'Email already in use' }, { status: 409 })
  }

  if (parsed.data.role === 'provider') {
    const provider = await db.provider.findUnique({ where: { id: parsed.data.providerId }, select: { id: true } })
    if (!provider) {
      return NextResponse.json({ error: 'Provider not found' }, { status: 422 })
    }
  }

  if (parsed.data.role === 'doctor') {
    const doctor = await db.doctor.findUnique({ where: { id: parsed.data.doctorId }, select: { id: true } })
    if (!doctor) {
      return NextResponse.json({ error: 'Doctor not found' }, { status: 422 })
    }
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12)

  const user = await db.user.create({
    data: {
      email: parsed.data.email,
      name: parsed.data.name,
      passwordHash,
      role: parsed.data.role,
      active: true,
      ...(parsed.data.role === 'provider' ? { providerId: parsed.data.providerId } : {}),
      ...(parsed.data.role === 'doctor' ? { doctorId: parsed.data.doctorId } : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      active: true,
      createdAt: true,
      provider: { select: { id: true, practiceName: true, doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 } } },
      doctor: { select: { id: true, firstName: true, lastName: true, provider: { select: { practiceName: true } } } },
    },
  })

  return NextResponse.json(user, { status: 201 })
}
