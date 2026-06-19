import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { z } from 'zod'

const PersonalSchema = z.object({
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  sex: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional().nullable(),
})

async function requireProvider() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider') return null
  return session.user
}

export async function GET() {
  const user = await requireProvider()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const record = await db.user.findUnique({
    where: { id: user.id },
    select: { dob: true, sex: true },
  })
  if (!record) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  return NextResponse.json({
    dob: record.dob ? record.dob.toISOString().slice(0, 10) : null,
    sex: record.sex,
  })
}

export async function PATCH(req: NextRequest) {
  const user = await requireProvider()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = PersonalSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const updated = await db.user.update({
    where: { id: user.id },
    data: {
      dob: parsed.data.dob ? new Date(parsed.data.dob) : null,
      sex: parsed.data.sex ?? null,
    },
    select: { dob: true, sex: true },
  })

  return NextResponse.json({
    dob: updated.dob ? updated.dob.toISOString().slice(0, 10) : null,
    sex: updated.sex,
  })
}
