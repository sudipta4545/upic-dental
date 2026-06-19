import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { z } from 'zod'

const EditSchema = z.object({ body: z.string().min(1).max(2000) })

type Ctx = { params: Promise<{ id: string; noteId: string }> }

// PATCH /api/dashboard/cases/:id/notes/:noteId — ops can edit any note
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id: caseId, noteId } = await params

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = EditSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'validation_failed' }, { status: 422 })

  const note = await db.caseNote.findUnique({ where: { id: noteId }, select: { caseId: true } })
  if (!note || note.caseId !== caseId) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const updated = await db.caseNote.update({
    where: { id: noteId },
    data: { body: parsed.data.body },
    select: { id: true, authorId: true, body: true, followUp: true, createdAt: true, author: { select: { name: true } } },
  })

  return NextResponse.json({
    id: updated.id, author_id: updated.authorId, author: updated.author.name,
    body: updated.body, follow_up: updated.followUp, created_at: updated.createdAt.toISOString(),
  })
}

// DELETE /api/dashboard/cases/:id/notes/:noteId — ops can delete any note
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { id: caseId, noteId } = await params

  const note = await db.caseNote.findUnique({ where: { id: noteId }, select: { caseId: true } })
  if (!note || note.caseId !== caseId) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  await db.caseNote.delete({ where: { id: noteId } })

  return NextResponse.json({ success: true })
}
