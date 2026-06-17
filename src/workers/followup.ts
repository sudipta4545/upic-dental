import type { Job } from 'bullmq'
import type { FollowupJobPayload } from '@/types'

// Full implementation in Rank 16 (Post-Case Follow-Up task).
export async function runFollowupJob(job: Job<FollowupJobPayload>): Promise<void> {
  throw new Error(`[followup] Not yet implemented — caseId: ${job.data.caseId}`)
}
