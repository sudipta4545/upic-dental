import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { z } from 'zod'

const ReplySchema = z.object({
  body: z.string().min(1).max(2000),
  parentId: z.string().uuid(),
})

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id: caseId } = await params

  // Verify this case belongs to the patient
  const c = await db.case.findUnique({ where: { id: caseId }, select: { patientId: true } })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (c.patientId !== session.user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = ReplySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed' }, { status: 422 })
  }

  // Parent note must exist, belong to this case, and be marked as follow-up
  const parent = await db.caseNote.findUnique({
    where: { id: parsed.data.parentId },
    select: { caseId: true, followUp: true },
  })
  if (!parent || parent.caseId !== caseId || !parent.followUp) {
    return NextResponse.json({ error: 'invalid_parent' }, { status: 422 })
  }

  const note = await db.caseNote.create({
    data: {
      caseId,
      authorId: session.user.id,
      body: parsed.data.body,
      parentId: parsed.data.parentId,
    },
    select: {
      id: true, authorId: true, body: true, createdAt: true,
      author: { select: { name: true } },
    },
  })

  return NextResponse.json(
    { id: note.id, author_id: note.authorId, author: note.author.name, body: note.body, created_at: note.createdAt.toISOString() },
    { status: 201 }
  )
}
