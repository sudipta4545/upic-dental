import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { uploadPhoto, isAllowedMimeType, MAX_PHOTO_BYTES } from '@/lib/s3'

// POST /api/cases/:id/photo — public (case_id scoped)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: caseId } = await params

  // Verify case exists
  const exists = await db.case.findUnique({ where: { id: caseId }, select: { id: true } })
  if (!exists) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  // Parse multipart form — Next.js App Router exposes request.formData()
  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return NextResponse.json({ error: 'invalid_form_data' }, { status: 400 })
  }

  const file = formData.get('photo')
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: 'invalid_file', message: 'Field "photo" must be a file' },
      { status: 400 }
    )
  }

  // Validate MIME type
  if (!isAllowedMimeType(file.type)) {
    return NextResponse.json(
      { error: 'invalid_file', message: 'File must be JPEG or PNG and under 5 MB' },
      { status: 400 }
    )
  }

  // Validate size
  if (file.size > MAX_PHOTO_BYTES) {
    return NextResponse.json(
      { error: 'invalid_file', message: 'File must be JPEG or PNG and under 5 MB' },
      { status: 400 }
    )
  }

  // R2 upload
  const buffer = Buffer.from(await file.arrayBuffer())
  const photoUrl = await uploadPhoto(buffer, file.type, caseId)

  // Persist URL
  await db.case.update({ where: { id: caseId }, data: { photoUrl } })

  return NextResponse.json({ photo_url: photoUrl })
}
