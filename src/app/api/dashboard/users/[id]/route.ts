import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const patchSchema = z.object({
  active: z.boolean(),
})

const putSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128).optional(),
  role: z.enum(['ops', 'provider', 'patient']),
  providerId: z.string().uuid().optional().nullable(),
})

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params

  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 })
  }

  // Prevent self-deactivation
  if (!parsed.data.active && session.user.id === id) {
    return NextResponse.json({ error: 'Cannot deactivate your own account' }, { status: 409 })
  }

  const target = await db.user.findUnique({
    where: { id },
    select: { id: true },
  })
  if (!target) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const user = await db.user.update({
    where: { id },
    data: { active: parsed.data.active },
    select: { id: true, email: true, name: true, role: true, active: true, createdAt: true, provider: { select: { id: true, practiceName: true, dentistFirst: true, dentistLast: true } } },
  })

  return NextResponse.json(user)
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params

  const body = await req.json().catch(() => null)
  const parsed = putSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 })
  }

  const target = await db.user.findUnique({ where: { id }, select: { id: true } })
  if (!target) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  // Check email uniqueness (excluding self)
  const emailConflict = await db.user.findFirst({
    where: { email: parsed.data.email, id: { not: id } },
    select: { id: true },
  })
  if (emailConflict) {
    return NextResponse.json({ error: 'Email already in use' }, { status: 409 })
  }

  if (parsed.data.role === 'provider' && parsed.data.providerId) {
    const provider = await db.provider.findUnique({ where: { id: parsed.data.providerId }, select: { id: true } })
    if (!provider) {
      return NextResponse.json({ error: 'Provider not found' }, { status: 422 })
    }
  }

  const data: Record<string, unknown> = {
    name: parsed.data.name,
    email: parsed.data.email,
    role: parsed.data.role,
    providerId: parsed.data.role === 'provider' ? (parsed.data.providerId ?? null) : null,
  }
  if (parsed.data.password) {
    data.passwordHash = await bcrypt.hash(parsed.data.password, 12)
  }

  const user = await db.user.update({
    where: { id },
    data,
    select: { id: true, email: true, name: true, role: true, active: true, createdAt: true, provider: { select: { id: true, practiceName: true, dentistFirst: true, dentistLast: true } } },
  })

  return NextResponse.json(user)
}
