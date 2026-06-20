import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const Schema = z.object({
  rating: z.number().int().min(1).max(5),
  received_treatment: z.boolean(),
  would_recommend: z.boolean(),
  comments: z.string().max(1000).optional(),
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
    select: { id: true, status: true, patientId: true, survey: { select: { id: true } } },
  })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (c.patientId !== session.user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  if (!['closed', 'appointment_confirmed', 'handed_off'].includes(c.status)) {
    return NextResponse.json({ error: 'survey_not_available' }, { status: 409 })
  }
  if (c.survey) return NextResponse.json({ error: 'already_submitted' }, { status: 409 })

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = Schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const { rating, received_treatment, would_recommend, comments } = parsed.data

  await db.patientSurvey.create({
    data: {
      caseId: id,
      rating,
      receivedTreatment: received_treatment,
      wouldRecommend: would_recommend,
      comments: comments ?? null,
    },
  })

  return NextResponse.json({ success: true })
}

export async function GET(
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
    select: {
      patientId: true,
      survey: {
        select: { rating: true, receivedTreatment: true, wouldRecommend: true, comments: true, submittedAt: true },
      },
    },
  })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (c.patientId !== session.user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  return NextResponse.json({ survey: c.survey ?? null })
}
