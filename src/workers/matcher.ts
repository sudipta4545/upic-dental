import type { Job } from 'bullmq'
import type { MatchJobPayload } from '@/types'

// Full implementation in Rank 9 (Matching Engine task).
// This stub satisfies the TypeScript contract so the worker process compiles.
export async function runMatcherJob(job: Job<MatchJobPayload>): Promise<void> {
  throw new Error(`[matcher] Not yet implemented — caseId: ${job.data.caseId}`)
}
