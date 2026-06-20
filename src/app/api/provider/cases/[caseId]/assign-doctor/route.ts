import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const Schema = z.object({
  doctor_id: z.string().uuid(),
  note: z.string().max(500).trim().optional(),
})

// POST /api/provider/cases/:caseId/assign-doctor — assign a doctor to the accepted outreach log
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { caseId } = await params
  const providerId = session.user.providerId

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = Schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const { doctor_id, note } = parsed.data

  // Verify doctor belongs to this provider
  const doctor = await db.doctor.findFirst({
    where: { id: doctor_id, providerId, active: true },
    select: { id: true, firstName: true, lastName: true },
  })
  if (!doctor) return NextResponse.json({ error: 'doctor_not_found' }, { status: 404 })

  // Find the accepted outreach log for this provider+case
  const log = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'accepted' },
    select: { id: true, doctorId: true },
  })
  if (!log) return NextResponse.json({ error: 'no_accepted_outreach' }, { status: 409 })

  const ops: Promise<unknown>[] = [
    db.outreachLog.update({ where: { id: log.id }, data: { doctorId: doctor_id } }),
  ]

  if (note) {
    const session = await auth()
    ops.push(
      db.caseNote.create({
        data: {
          caseId,
          authorId: session!.user.id,
          body: note,
          followUp: false,
        },
      })
    )
  }

  await Promise.all(ops)

  return NextResponse.json({ success: true, doctor: { id: doctor.id, first_name: doctor.firstName, last_name: doctor.lastName } })
}
