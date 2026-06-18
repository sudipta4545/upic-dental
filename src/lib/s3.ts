import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

let s3Client: S3Client | null = null

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: process.env.AWS_REGION ?? 'us-east-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? '',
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
  const bucket = process.env.AWS_S3_BUCKET ?? ''

  await getS3Client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  )

  return `https://${bucket}.s3.${process.env.AWS_REGION ?? 'us-east-1'}.amazonaws.com/${key}`
}
