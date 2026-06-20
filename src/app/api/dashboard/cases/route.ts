import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { CaseListQuerySchema } from '@/schemas/case'
import type { CaseStatus, Urgency, IssueCategory } from '@/types'

// GET /api/dashboard/cases — ops auth required
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { searchParams } = req.nextUrl
  const parsed = CaseListQuerySchema.safeParse({
    status: searchParams.get('status') ?? undefined,
    urgency: searchParams.get('urgency') ?? undefined,
    page: searchParams.get('page') ?? undefined,
    per_page: searchParams.get('per_page') ?? undefined,
  })

  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_params' }, { status: 400 })
  }

  const { status, urgency, page, per_page } = parsed.data
  const skip = (page - 1) * per_page

  const where = {
    ...(status ? { status } : {}),
    ...(urgency ? { urgency } : {}),
  }

  const [cases, total] = await Promise.all([
    db.case.findMany({
      where,
      orderBy: [
        // urgency desc: urgent → same_day → next_day
        {
          urgency: 'asc', // 'next_day' > 'same_day' > 'urgent' alphabetically — we sort in JS below
        },
        { createdAt: 'asc' },
      ],
      skip,
      take: per_page,
      select: {
        id: true,
        caseNumber: true,
        status: true,
        urgency: true,
        riskLevel: true,
        issueCategories: true,
        patientFirst: true,
        patientZip: true,
        createdAt: true,
        duplicateScore: true,
        duplicateFlagged: true,
      },
    }),
    db.case.count({ where }),
  ])

  // Sort urgency desc (urgent > same_day > next_day) — Prisma can't express custom sort on TEXT
  const URGENCY_RANK: Record<string, number> = { urgent: 0, same_day: 1, next_day: 2 }
  const sorted = cases.sort((a, b) => {
    const uDiff = (URGENCY_RANK[a.urgency] ?? 9) - (URGENCY_RANK[b.urgency] ?? 9)
    if (uDiff !== 0) return uDiff
    return a.createdAt.getTime() - b.createdAt.getTime()
  })

  const now = Date.now()
  const response = sorted.map((c) => ({
    id: c.id,
    case_number: c.caseNumber,
    status: c.status as CaseStatus,
    urgency: c.urgency as Urgency,
    risk_level: c.riskLevel,
    issue_categories: c.issueCategories as IssueCategory[],
    patient_first: c.patientFirst,
    patient_zip: c.patientZip,
    elapsed_minutes: Math.floor((now - c.createdAt.getTime()) / 60_000),
    created_at: c.createdAt.toISOString(),
    duplicate_score: c.duplicateScore,
    duplicate_flagged: c.duplicateFlagged,
  }))

  return NextResponse.json(
    { cases: response, total, page, per_page },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
