import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export async function POST(
  _req: NextRequest,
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

  const allowedFromStatuses = ['appointment_scheduled', 'handed_off', 'contacted']
  if (!allowedFromStatuses.includes(c.status)) {
    return NextResponse.json({ error: 'invalid_status', current: c.status }, { status: 409 })
  }

  await db.$transaction([
    db.case.update({ where: { id }, data: { status: 'appointment_confirmed' } }),
    db.caseStatusHistory.create({
      data: { caseId: id, fromStatus: c.status, toStatus: 'appointment_confirmed', changedBy: `patient:${session.user.id}`, note: 'Appointment confirmed by patient' },
    }),
  ])

  return NextResponse.json({ success: true })
}
