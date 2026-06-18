import * as Sentry from '@sentry/nextjs'
import type { Job, WorkHandler } from 'pg-boss'
import type { MatchJobPayload, OutreachJobPayload, NotificationJobPayload, FollowupJobPayload } from '@/types'
import { startBoss } from '@/lib/boss'
import { runMatcherJob } from './matcher'
import { runOutreachJob } from './outreach'
import { runNotifierJob } from './notifier'
import { runFollowupJob } from './followup'
import { runExpiryCronJob } from './expiryCron'

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 0,
  debug: false,
})

// pg-boss WorkHandler receives a Job[] batch. processBatch runs them concurrently
// and captures any individual job failure to Sentry before re-throwing.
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
            error: error.message, stack: error.stack,
          }))
          Sentry.withScope((scope) => {
            scope.setTag('queue', queue)
            scope.setTag('jobId', job.id)
            if ((job.data as { caseId?: string }).caseId) {
              scope.setTag('caseId', (job.data as { caseId: string }).caseId)
            }
            scope.setContext('job', { id: job.id, data: job.data })
            Sentry.captureException(error)
          })
          throw error
        }
      })
    )
  }
}

async function startWorkers(): Promise<void> {
  const boss = await startBoss()

  // Register cron schedule (idempotent — pg-boss deduplicates by name)
  await boss.schedule('expiry', '*/5 * * * *')

  await boss.work<MatchJobPayload>('matching', { localConcurrency: 5 }, processBatch('matching', runMatcherJob))
  await boss.work<OutreachJobPayload>('outreach', { localConcurrency: 5 }, processBatch('outreach', runOutreachJob))
  await boss.work<NotificationJobPayload>('notification', { localConcurrency: 5 }, processBatch('notification', runNotifierJob))
  await boss.work<FollowupJobPayload>('followup', { localConcurrency: 2 }, processBatch('followup', runFollowupJob))
  await boss.work('expiry', { localConcurrency: 1 }, processBatch('expiry', runExpiryCronJob))

  boss.on('error', (err: Error) => {
    console.error(JSON.stringify({ level: 'error', event: 'pgboss.error', error: err.message }))
    Sentry.captureException(err)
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
