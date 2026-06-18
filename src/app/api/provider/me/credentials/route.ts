import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const ChangePasswordSchema = z.object({
  type: z.literal('password'),
  current_password: z.string().min(1),
  new_password: z.string().min(8, 'New password must be at least 8 characters'),
})

const ChangeEmailSchema = z.object({
  type: z.literal('email'),
  current_password: z.string().min(1),
  new_email: z.string().email('Enter a valid email address').toLowerCase(),
})

const BodySchema = z.discriminatedUnion('type', [ChangePasswordSchema, ChangeEmailSchema])

// POST /api/provider/me/credentials — change login email or password
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, passwordHash: true },
  })
  if (!user) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const validPassword = await bcrypt.compare(parsed.data.current_password, user.passwordHash)
  if (!validPassword) {
    return NextResponse.json({ error: 'wrong_password', message: 'Current password is incorrect' }, { status: 401 })
  }

  if (parsed.data.type === 'password') {
    const hash = await bcrypt.hash(parsed.data.new_password, 12)
    await db.user.update({ where: { id: user.id }, data: { passwordHash: hash } })
    return NextResponse.json({ success: true, updated: 'password' })
  }

  // type === 'email'
  const conflict = await db.user.findUnique({ where: { email: parsed.data.new_email }, select: { id: true } })
  if (conflict && conflict.id !== user.id) {
    return NextResponse.json({ error: 'email_taken', message: 'That email is already in use' }, { status: 409 })
  }

  await db.user.update({ where: { id: user.id }, data: { email: parsed.data.new_email } })
  return NextResponse.json({ success: true, updated: 'email' })
}
