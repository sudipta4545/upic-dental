import type { Job } from 'bullmq'
import type { OutreachJobPayload } from '@/types'

// Full implementation in Rank 10 (Outreach Worker task).
export async function runOutreachJob(job: Job<OutreachJobPayload>): Promise<void> {
  throw new Error(
    `[outreach] Not yet implemented — caseId: ${job.data.caseId}, providers: ${job.data.providerIds.join(',')}`
  )
}
