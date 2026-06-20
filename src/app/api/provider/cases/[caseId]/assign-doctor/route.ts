import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { canAssignDoctors } from '@/lib/providerRbac'

const Schema = z.object({
  doctor_id: z.string().uuid(),
  mode: z.enum(['manual', 'auto', 'round_robin', 'least_loaded', 'specialty']).default('manual'),
  reason: z.string().optional(),
})

// POST /api/provider/cases/:caseId/assign-doctor — create a DoctorAssignment for an accepted case
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!canAssignDoctors(session.user.providerRole)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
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

  const { doctor_id, mode, reason } = parsed.data

  // Step 1: verify this case belongs to this provider (accepted outreach log)
  const log = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'accepted' },
    select: { id: true },
  })
  if (!log) return NextResponse.json({ error: 'no_accepted_outreach' }, { status: 409 })

  // Step 2: verify doctor belongs to this provider
  const doctor = await db.doctor.findFirst({
    where: { id: doctor_id, providerId, active: true },
    select: { id: true, firstName: true, lastName: true },
  })
  if (!doctor) return NextResponse.json({ error: 'doctor_not_found' }, { status: 404 })

  // Step 3 + 4 + 5: create assignment, conditionally update case status, create history — in a transaction
  const result = await db.$transaction(async (tx) => {
    // Create DoctorAssignment
    const assignment = await tx.doctorAssignment.create({
      data: {
        caseId,
        doctorId: doctor_id,
        assignedBy: session.user.id,
        mode,
        reason: reason ?? null,
      },
      select: { id: true },
    })

    // Update OutreachLog.doctorId so case-detail lookups reflect the latest assignment
    await tx.outreachLog.updateMany({
      where: { caseId, providerId, status: 'accepted' },
      data: { doctorId: doctor_id },
    })

    // Update Case.status to 'doctor_assigned' only when currently 'provider_accepted'
    const updated = await tx.case.updateMany({
      where: { id: caseId, status: 'provider_accepted' },
      data: { status: 'doctor_assigned' },
    })

    // Create CaseStatusHistory entry when the status actually changed
    if (updated.count > 0) {
      await tx.caseStatusHistory.create({
        data: {
          caseId,
          fromStatus: 'provider_accepted',
          toStatus: 'doctor_assigned',
          changedBy: `provider:${providerId}`,
          note: `Doctor assigned: Dr. ${doctor.firstName} ${doctor.lastName}${reason ? ` — ${reason}` : ''}`,
        },
      })
    }

    return assignment
  })

  return NextResponse.json({ success: true, assignment_id: result.id })
}
