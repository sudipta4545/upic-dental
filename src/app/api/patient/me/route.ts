import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { z } from 'zod'
import bcrypt from 'bcryptjs'

const ProfileSchema = z.object({
  name:          z.string().min(1).max(100),
  email:         z.string().email().max(200),
  dob:           z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  sex:           z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional().nullable(),
  phone:         z.string().max(30).optional().nullable(),
  addressStreet: z.string().max(200).optional().nullable(),
  addressCity:   z.string().max(100).optional().nullable(),
  addressState:  z.string().max(50).optional().nullable(),
  addressZip:    z.string().max(10).optional().nullable(),
})

const PasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword:     z.string().min(8).max(100),
})

const PROFILE_SELECT = {
  id: true, name: true, email: true,
  dob: true, sex: true, phone: true,
  addressStreet: true, addressCity: true, addressState: true, addressZip: true,
} as const

async function requirePatient() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') return null
  return session.user
}

export async function GET() {
  const user = await requirePatient()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const record = await db.user.findUnique({ where: { id: user.id }, select: PROFILE_SELECT })
  if (!record) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  return NextResponse.json({
    ...record,
    dob: record.dob ? record.dob.toISOString().slice(0, 10) : null,
  })
}

export async function PATCH(req: NextRequest) {
  const user = await requirePatient()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const raw = body as Record<string, unknown>

  if ('currentPassword' in raw || 'newPassword' in raw) {
    const parsed = PasswordSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
    }

    const record = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } })
    if (!record) return NextResponse.json({ error: 'not_found' }, { status: 404 })

    const valid = await bcrypt.compare(parsed.data.currentPassword, record.passwordHash)
    if (!valid) return NextResponse.json({ error: 'wrong_password' }, { status: 403 })

    await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(parsed.data.newPassword, 12) } })
    return NextResponse.json({ success: true })
  }

  const parsed = ProfileSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const normalizedEmail = parsed.data.email.toLowerCase()
  const conflict = await db.user.findFirst({
    where: { email: normalizedEmail, NOT: { id: user.id } },
    select: { id: true },
  })
  if (conflict) return NextResponse.json({ error: 'email_taken' }, { status: 409 })

  const updated = await db.user.update({
    where: { id: user.id },
    data: {
      name:          parsed.data.name,
      email:         normalizedEmail,
      dob:           parsed.data.dob ? new Date(parsed.data.dob) : null,
      sex:           parsed.data.sex ?? null,
      phone:         parsed.data.phone ?? null,
      addressStreet: parsed.data.addressStreet ?? null,
      addressCity:   parsed.data.addressCity ?? null,
      addressState:  parsed.data.addressState ?? null,
      addressZip:    parsed.data.addressZip ?? null,
    },
    select: PROFILE_SELECT,
  })

  return NextResponse.json({
    ...updated,
    dob: updated.dob ? updated.dob.toISOString().slice(0, 10) : null,
  })
}
