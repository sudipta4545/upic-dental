import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const Schema = z.object({
  preferred_time: z.string().min(1),
  reason: z.string().optional(),
})

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const c = await db.case.findUnique({
    where: { id },
    select: { id: true, status: true, patientId: true },
  })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (c.patientId !== session.user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const rescheduleableStatuses = ['appointment_scheduled', 'appointment_confirmed', 'handed_off', 'contacted']
  if (!rescheduleableStatuses.includes(c.status)) {
    return NextResponse.json({ error: 'invalid_status', current: c.status }, { status: 409 })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = Schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const { preferred_time, reason } = parsed.data
  const noteBody = `Reschedule request — Preferred time: ${preferred_time}${reason ? `\nReason: ${reason}` : ''}`

  await db.caseNote.create({
    data: {
      caseId: id,
      body: noteBody,
      authorId: session.user.id,
      followUp: true,
    },
  })

  return NextResponse.json({ success: true })
}
