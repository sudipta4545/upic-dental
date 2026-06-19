import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { z } from 'zod'

const EditSchema = z.object({ body: z.string().min(1).max(2000) })

type Ctx = { params: Promise<{ id: string; noteId: string }> }

// PATCH /api/patient/cases/:id/notes/:noteId — patient can edit own notes only
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id: caseId, noteId } = await params

  const c = await db.case.findUnique({ where: { id: caseId }, select: { patientId: true } })
  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (c.patientId !== session.user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = EditSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'validation_failed' }, { status: 422 })

  const note = await db.caseNote.findUnique({ where: { id: noteId }, select: { caseId: true, authorId: true } })
  if (!note || note.caseId !== caseId) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (note.authorId !== session.user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const updated = await db.caseNote.update({
    where: { id: noteId },
    data: { body: parsed.data.body },
    select: { id: true, body: true, createdAt: true, author: { select: { name: true } } },
  })

  return NextResponse.json({
    id: updated.id, author: updated.author.name,
    body: updated.body, created_at: updated.createdAt.toISOString(),
  })
}
