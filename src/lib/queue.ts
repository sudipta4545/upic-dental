import type { MatchJobPayload, OutreachJobPayload, NotificationJobPayload, FollowupJobPayload } from '@/types'
import { getBoss } from './boss'

export const FOLLOWUP_DELAY_MS = 24 * 60 * 60 * 1000
export const EXPIRY_CRON_MS = 5 * 60 * 1000
export const OUTREACH_EXPIRY_WINDOW_MS = 30 * 60 * 1000

const RETRY_OPTS = { retryLimit: 3, retryDelay: 5, retryBackoff: true }

export async function enqueueMatch(caseId: string): Promise<string | null> {
  return getBoss().send('matching', { caseId } satisfies MatchJobPayload, {
    ...RETRY_OPTS,
    singletonKey: `match-${caseId}`,
  })
}

export async function enqueueOutreach(caseId: string, providerIds: string[]): Promise<string | null> {
  return getBoss().send('outreach', { caseId, providerIds } satisfies OutreachJobPayload, RETRY_OPTS)
}

export async function enqueueNotification(caseId: string): Promise<string | null> {
  return getBoss().send('notification', { caseId } satisfies NotificationJobPayload, RETRY_OPTS)
}

export async function enqueueFollowup(caseId: string): Promise<string | null> {
  return getBoss().send('followup', { caseId } satisfies FollowupJobPayload, {
    ...RETRY_OPTS,
    retryDelay: 10,
    singletonKey: `followup-${caseId}`,
    startAfter: Math.round(FOLLOWUP_DELAY_MS / 1000),
  })
}
