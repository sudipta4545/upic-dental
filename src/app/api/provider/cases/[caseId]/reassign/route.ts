import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { canAssignDoctors } from '@/lib/providerRbac'

const Schema = z.object({
  action: z.enum(['transfer_doctor', 'return_to_ops', 'transfer_clinic']),
  doctor_id: z.string().uuid().optional(),
  reason: z.enum([
    'doctor_unavailable',
    'specialty_mismatch',
    'capacity_exceeded',
    'scheduling_conflict',
    'other',
  ]),
  notes: z.string().max(500).optional(),
})

// POST /api/provider/cases/:caseId/reassign — reassign or return a case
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

  const { action, doctor_id, reason, notes } = parsed.data

  // ── transfer_doctor ────────────────────────────────────────────────────────
  if (action === 'transfer_doctor') {
    if (!doctor_id) {
      return NextResponse.json(
        { error: 'validation_failed', issues: [{ path: ['doctor_id'], message: 'Required when action is transfer_doctor' }] },
        { status: 422 }
      )
    }

    // Verify doctor belongs to this provider
    const doctor = await db.doctor.findFirst({
      where: { id: doctor_id, providerId, active: true },
      select: { id: true },
    })
    if (!doctor) return NextResponse.json({ error: 'doctor_not_found' }, { status: 404 })

    const assignment = await db.doctorAssignment.create({
      data: {
        caseId,
        doctorId: doctor_id,
        assignedBy: session.user.id,
        mode: 'manual',
        reason: notes ?? null,
      },
      select: { id: true },
    })

    return NextResponse.json({ success: true, assignment_id: assignment.id })
  }

  // ── return_to_ops ──────────────────────────────────────────────────────────
  if (action === 'return_to_ops') {
    // Verify case was accepted by this provider
    const log = await db.outreachLog.findFirst({
      where: { caseId, providerId, status: 'accepted' },
      select: { id: true },
    })
    if (!log) return NextResponse.json({ error: 'no_accepted_outreach' }, { status: 409 })

    // Fetch current case status for history
    const currentCase = await db.case.findUnique({
      where: { id: caseId },
      select: { status: true },
    })
    if (!currentCase) return NextResponse.json({ error: 'case_not_found' }, { status: 404 })

    await db.$transaction(async (tx) => {
      // Mark this provider's outreach log as filled (released)
      await tx.outreachLog.update({
        where: { id: log.id },
        data: { status: 'filled' },
      })

      // Reset case back to unassigned and clear accepted provider
      await tx.case.update({
        where: { id: caseId },
        data: {
          status: 'new_unassigned',
          acceptedProviderId: null,
        },
      })

      // Record the status transition
      await tx.caseStatusHistory.create({
        data: {
          caseId,
          fromStatus: currentCase.status,
          toStatus: 'new_unassigned',
          changedBy: `provider:${providerId}`,
          note: reason,
        },
      })
    })

    return NextResponse.json({ success: true })
  }

  // ── transfer_clinic (stub) ─────────────────────────────────────────────────
  return NextResponse.json({ success: false, error: 'not_implemented' }, { status: 501 })
}
