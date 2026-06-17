import { Worker } from 'bullmq'
import { runMatcherJob } from './matcher'
import { runOutreachJob } from './outreach'
import { runNotifierJob } from './notifier'
import { runFollowupJob } from './followup'
import { runExpiryCronJob } from './expiryCron'
import { expiryQueue, EXPIRY_CRON_MS } from '@/lib/queue'

// BullMQ bundles its own ioredis — pass plain options to avoid type conflicts
function getConnection() {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379'
  try {
    const { hostname, port, password, username } = new URL(url)
    return {
      host: hostname,
      port: parseInt(port || '6379', 10),
      ...(password ? { password: decodeURIComponent(password) } : {}),
      ...(username ? { username: decodeURIComponent(username) } : {}),
      maxRetriesPerRequest: null as null,
      enableReadyCheck: false,
    }
  } catch {
    return { host: 'localhost', port: 6379, maxRetriesPerRequest: null as null, enableReadyCheck: false }
  }
}

const connection = getConnection()

const matcherWorker = new Worker('matching', runMatcherJob, { connection, concurrency: 5 })
const outreachWorker = new Worker('outreach', runOutreachJob, { connection, concurrency: 5 })
const notifierWorker = new Worker('notification', runNotifierJob, { connection, concurrency: 5 })
const followupWorker = new Worker('followup', runFollowupJob, { connection, concurrency: 2 })
const expiryWorker = new Worker('expiry', runExpiryCronJob, { connection, concurrency: 1 })

const workers = [matcherWorker, outreachWorker, notifierWorker, followupWorker, expiryWorker]

// Register repeatable cron — runs every EXPIRY_CRON_MS (5 min)
expiryQueue
  .add('expiry-scan', {}, {
    jobId: 'expiry-cron-singleton',
    repeat: { every: EXPIRY_CRON_MS },
    removeOnComplete: { count: 20 },
    removeOnFail: { count: 20 },
  })
  .then(() => console.warn('[workers] expiry cron scheduled'))
  .catch((err: Error) => console.error('[workers] failed to schedule expiry cron', err.message))

workers.forEach((worker) => {
  worker.on('completed', (job) => {
    console.warn(
      JSON.stringify({ level: 'info', event: 'job.completed', queue: worker.name, jobId: job.id })
    )
  })

  worker.on('failed', (job, err) => {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'job.failed',
        queue: worker.name,
        jobId: job?.id,
        error: err.message,
        stack: err.stack,
      })
    )
  })
})

async function gracefulShutdown(signal: string): Promise<void> {
  console.warn(`[workers] ${signal} received — draining queues`)
  await Promise.all(workers.map((w) => w.close()))
  process.exit(0)
}

process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => void gracefulShutdown('SIGINT'))

console.warn('[workers] All workers started')
