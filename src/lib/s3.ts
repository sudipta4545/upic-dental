import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

let s3Client: S3Client | null = null

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: 'auto',
      endpoint: process.env.R2_ENDPOINT,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
      },
    })
  }
  return s3Client
}

export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'] as const
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number]
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024 // 5 MB

export function isAllowedMimeType(mimeType: string): mimeType is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType)
}

export async function uploadPhoto(
  buffer: Buffer,
  mimeType: AllowedMimeType,
  caseId: string
): Promise<string> {
  const ext = mimeType === 'image/png' ? 'png' : 'jpg'
  const key = `photos/${caseId}/${crypto.randomUUID()}.${ext}`

  await getS3Client().send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      // Cache for 1 year — photos are immutable once uploaded
      CacheControl: 'public, max-age=31536000, immutable',
    })
  )

  const publicUrl = process.env.R2_PUBLIC_URL ?? ''
  return `${publicUrl}/${key}`
}
