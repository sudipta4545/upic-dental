import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { verifyChallenge } from '@/app/api/captcha/route'

const ContactSchema = z.object({
  name:          z.string().min(1).max(100),
  email:         z.string().email().max(200),
  phone:         z.string().max(20).optional(),
  subject:       z.string().min(1).max(200),
  message:       z.string().min(1).max(5000),
  captchaToken:  z.string().min(1),
  captchaAnswer: z.string().min(1),
  _hp:           z.string().max(0).optional(), // honeypot — bots fill this
})

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = ContactSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const { captchaToken, captchaAnswer, _hp, ...data } = parsed.data

  // Reject if honeypot is filled
  if (_hp) return NextResponse.json({ error: 'captcha_failed' }, { status: 400 })

  if (!verifyChallenge(captchaToken, captchaAnswer)) {
    return NextResponse.json({ error: 'captcha_failed' }, { status: 400 })
  }

  await db.contactMessage.create({ data })

  return NextResponse.json({ success: true }, { status: 201 })
}
