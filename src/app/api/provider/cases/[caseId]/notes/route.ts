import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { CaseNoteSchema } from '@/schemas/case'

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

  // Provider must have accepted this case
  const log = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'accepted' },
    select: { id: true },
  })
  if (!log) return NextResponse.json({ error: 'not_your_case' }, { status: 403 })

  const c = await db.case.findUnique({ where: { id: caseId }, select: { id: true } })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = CaseNoteSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const note = await db.caseNote.create({
    data: { caseId, authorId: session.user.id, body: parsed.data.body, followUp: parsed.data.followUp ?? false },
    select: {
      id: true, authorId: true, body: true, followUp: true, createdAt: true,
      author: { select: { name: true } },
    },
  })

  return NextResponse.json(
    { id: note.id, author_id: note.authorId, author: note.author.name, body: note.body, follow_up: note.followUp, created_at: note.createdAt.toISOString() },
    { status: 201 }
  )
}
