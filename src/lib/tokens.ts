import { randomBytes } from 'crypto'
import { db } from '@/lib/db'

export function generateToken(): string {
  return randomBytes(32).toString('hex')
}

export interface ValidatedOutreachLog {
  id: string
  caseId: string
  providerId: string
  status: string
  tokenExpiresAt: Date
}

export async function validateOutreachToken(
  token: string,
  type: 'accept' | 'decline'
): Promise<ValidatedOutreachLog | null> {
  const field = type === 'accept' ? 'acceptToken' : 'declineToken'

  const whereClause =
    type === 'accept' ? { acceptToken: token } : { declineToken: token }

  const log = await db.outreachLog.findUnique({
    where: whereClause,
    select: {
      id: true,
      caseId: true,
      providerId: true,
      status: true,
      tokenExpiresAt: true,
    },
  })

  if (!log) return null
  if (log.status !== 'sent') return null
  if (log.tokenExpiresAt < new Date()) return null

  return log
}

export const OUTREACH_TOKEN_TTL_MS = 60 * 60 * 1000 // 60 minutes
