import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'

const RegisterSchema = z.object({
  name:     z.string().min(1).max(100),
  email:    z.string().email().max(200),
  password: z.string().min(8).max(100),
})

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = RegisterSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const { name, email, password } = parsed.data
  const normalizedEmail = email.toLowerCase()

  const existing = await db.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } })
  if (existing) {
    return NextResponse.json({ error: 'email_taken' }, { status: 409 })
  }

  const passwordHash = await bcrypt.hash(password, 12)

  const user = await db.user.create({
    data: { name, email: normalizedEmail, passwordHash, role: 'patient', active: true },
    select: { id: true },
  })

  // Link all existing unlinked cases that share this email
  await db.case.updateMany({
    where: { patientEmail: normalizedEmail, patientId: null },
    data: { patientId: user.id },
  })

  // Record consent at registration
  const ipAddress = req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    ?? req.headers.get('x-real-ip')
    ?? null
  const userAgent = req.headers.get('user-agent') ?? null
  await db.consentRecord.create({
    data: {
      userId: user.id,
      termsVersion: '1.0',
      privacyVersion: '1.0',
      ipAddress,
      userAgent,
    },
  })

  return NextResponse.json({ success: true }, { status: 201 })
}
