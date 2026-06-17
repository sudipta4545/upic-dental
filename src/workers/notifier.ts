import type { Job } from 'bullmq'
import type { NotificationJobPayload } from '@/types'

// Full implementation in Rank 12 (Consumer Notification Worker task).
export async function runNotifierJob(job: Job<NotificationJobPayload>): Promise<void> {
  throw new Error(`[notifier] Not yet implemented — caseId: ${job.data.caseId}`)
}
