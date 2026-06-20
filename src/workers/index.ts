import type { Job, WorkHandler } from 'pg-boss'
import type { MatchJobPayload, OutreachJobPayload, NotificationJobPayload, FollowupJobPayload, DuplicateJobPayload } from '@/types'
import { startBoss } from '@/lib/boss'
import { runMatcherJob } from './matcher'
import { runOutreachJob } from './outreach'
import { runNotifierJob } from './notifier'
import { runFollowupJob } from './followup'
import { runExpiryCronJob } from './expiryCron'
import { runPerformanceJob } from './performance'
import { runDuplicateDetectorJob } from './duplicateDetector'

// pg-boss WorkHandler receives a Job[] batch. processBatch runs them concurrently
// and logs any individual job failure before re-throwing so pg-boss retries it.
function processBatch<T extends object>(
  queue: string,
  handler: (job: Job<T>) => Promise<void>
): WorkHandler<T> {
  return async (jobs: Job<T>[]) => {
    await Promise.all(
      jobs.map(async (job) => {
        try {
          await handler(job)
          log('job.completed', queue, job.id)
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err))
          console.error(JSON.stringify({
            level: 'error', event: 'job.failed', queue, jobId: job.id,
            caseId: (job.data as { caseId?: string }).caseId ?? null,
            error: error.message, stack: error.stack,
          }))
          throw error
        }
      })
    )
  }
}

async function startWorkers(): Promise<void> {
  const boss = await startBoss()

  // Create queues (idempotent — pg-boss ignores if already exists)
  await Promise.all([
    boss.createQueue('matching'),
    boss.createQueue('outreach'),
    boss.createQueue('notification'),
    boss.createQueue('followup'),
    boss.createQueue('expiry'),
    boss.createQueue('performance'),
    boss.createQueue('duplicate-detector'),
  ])

  // Register cron schedules (idempotent — pg-boss deduplicates by name)
  await boss.schedule('expiry', '*/5 * * * *')
  await boss.schedule('performance', '0 2 * * *') // 02:00 UTC nightly

  await boss.work<MatchJobPayload>('matching', { localConcurrency: 5 }, processBatch('matching', runMatcherJob))
  await boss.work<OutreachJobPayload>('outreach', { localConcurrency: 5 }, processBatch('outreach', runOutreachJob))
  await boss.work<NotificationJobPayload>('notification', { localConcurrency: 5 }, processBatch('notification', runNotifierJob))
  await boss.work<FollowupJobPayload>('followup', { localConcurrency: 2 }, processBatch('followup', runFollowupJob))
  await boss.work('expiry', { localConcurrency: 1 }, processBatch('expiry', runExpiryCronJob))
  await boss.work('performance', { localConcurrency: 1 }, processBatch('performance', () => runPerformanceJob()))
  await boss.work<DuplicateJobPayload>('duplicate-detector', { localConcurrency: 5 }, processBatch('duplicate-detector', runDuplicateDetectorJob))

  boss.on('error', (err: Error) => {
    console.error(JSON.stringify({ level: 'error', event: 'pgboss.error', error: err.message }))
  })

  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'))
  process.on('SIGINT', () => void gracefulShutdown('SIGINT'))

  console.warn('[workers] All workers started')
}

function log(event: string, queue: string, jobId: string): void {
  console.warn(JSON.stringify({ level: 'info', event, queue, jobId }))
}

async function gracefulShutdown(signal: string): Promise<void> {
  console.warn(`[workers] ${signal} received — stopping pg-boss`)
  const boss = await startBoss()
  await boss.stop()
  process.exit(0)
}

startWorkers().catch((err: Error) => {
  console.error('[workers] startup failed:', err.message)
  process.exit(1)
})
