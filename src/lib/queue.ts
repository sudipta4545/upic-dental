import { Queue } from 'bullmq'
import type {
  MatchJobPayload,
  OutreachJobPayload,
  NotificationJobPayload,
  FollowupJobPayload,
} from '@/types'

// BullMQ bundles its own ioredis, so we pass a plain options object rather than
// a shared Redis instance to avoid a duplicate-package type conflict.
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

export const matchingQueue = new Queue<MatchJobPayload>('matching', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5_000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500 },
  },
})

export const outreachQueue = new Queue<OutreachJobPayload>('outreach', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'fixed', delay: 10_000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500 },
  },
})

export const notificationQueue = new Queue<NotificationJobPayload>('notification', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5_000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500 },
  },
})

export const followupQueue = new Queue<FollowupJobPayload>('followup', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 10_000 },
    removeOnComplete: { count: 500 },
    removeOnFail: { count: 200 },
  },
})

export const expiryQueue = new Queue('expiry', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'fixed', delay: 30_000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 100 },
  },
})

export const FOLLOWUP_DELAY_MS = 24 * 60 * 60 * 1000 // 24 hours
export const EXPIRY_CRON_MS = 5 * 60 * 1000 // every 5 minutes
export const OUTREACH_EXPIRY_WINDOW_MS = 30 * 60 * 1000 // 30-min SLA window before case expires
