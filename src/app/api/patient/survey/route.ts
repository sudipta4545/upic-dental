import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const surveySchema = z.object({
  case_id:           z.string().uuid(),
  rating:            z.number().int().min(1).max(5),
  received_treatment: z.boolean(),
  would_recommend:   z.boolean(),
  comments:          z.string().max(2000).optional(),
})

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = surveySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body', details: parsed.error.flatten() }, { status: 400 })
  }

  const { case_id, rating, received_treatment, would_recommend, comments } = parsed.data

  const c = await db.case.findUnique({
    where: { id: case_id },
    select: { id: true, status: true, patientId: true, patientEmail: true },
  })

  if (!c) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  // Verify ownership: patientId match or email match for cases submitted before account creation
  const user = await db.user.findUnique({ where: { id: session.user.id }, select: { email: true } })
  const ownsCase = c.patientId === session.user.id || c.patientEmail === user?.email
  if (!ownsCase) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  if (c.status !== 'closed') {
    return NextResponse.json({ error: 'case_not_closed' }, { status: 422 })
  }

  const existing = await db.patientSurvey.findUnique({ where: { caseId: case_id } })
  if (existing) {
    return NextResponse.json({ error: 'survey_already_submitted' }, { status: 409 })
  }

  await db.patientSurvey.create({
    data: {
      caseId:            case_id,
      rating,
      receivedTreatment: received_treatment,
      wouldRecommend:    would_recommend,
      comments:          comments ?? null,
    },
  })

  return NextResponse.json({ success: true }, { status: 201 })
}
