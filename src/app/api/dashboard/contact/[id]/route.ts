import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

// PATCH /api/dashboard/contact/:id — toggle read or mark read
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id } = await params
  let body: { read?: boolean }
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  if (typeof body.read !== 'boolean') {
    return NextResponse.json({ error: 'missing_field', field: 'read' }, { status: 422 })
  }

  const updated = await db.contactMessage.update({
    where: { id },
    data: { read: body.read },
  })

  return NextResponse.json(updated)
}

// DELETE /api/dashboard/contact/:id
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id } = await params
  await db.contactMessage.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
