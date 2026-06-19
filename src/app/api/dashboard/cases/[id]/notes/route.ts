import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { CaseNoteSchema } from '@/schemas/case'

// POST /api/dashboard/cases/:id/notes — ops auth required
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await params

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

  const c = await db.case.findUnique({ where: { id }, select: { id: true } })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const note = await db.caseNote.create({
    data: {
      caseId: id,
      authorId: session.user.id,
      body: parsed.data.body,
      followUp: parsed.data.followUp ?? false,
    },
    select: {
      id: true, authorId: true, body: true, followUp: true, createdAt: true,
      author: { select: { name: true } },
    },
  })

  return NextResponse.json(
    {
      id: note.id,
      author_id: note.authorId,
      author: note.author.name,
      body: note.body,
      follow_up: note.followUp,
      created_at: note.createdAt.toISOString(),
    },
    { status: 201 }
  )
}
