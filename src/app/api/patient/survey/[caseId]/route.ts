import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { caseId } = await params

  const c = await db.case.findUnique({
    where: { id: caseId },
    select: { patientId: true, patientEmail: true },
  })

  if (!c) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const user = await db.user.findUnique({ where: { id: session.user.id }, select: { email: true } })
  const ownsCase = c.patientId === session.user.id || c.patientEmail === user?.email
  if (!ownsCase) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const survey = await db.patientSurvey.findUnique({ where: { caseId } })

  if (!survey) {
    return NextResponse.json({ submitted: false, survey: null })
  }

  return NextResponse.json({
    submitted: true,
    survey: {
      id:                 survey.id,
      case_id:            survey.caseId,
      rating:             survey.rating,
      received_treatment: survey.receivedTreatment,
      would_recommend:    survey.wouldRecommend,
      comments:           survey.comments ?? null,
      submitted_at:       survey.submittedAt.toISOString(),
    },
  })
}
