import Redis from 'ioredis'

function createRedisClient(): Redis {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379'
  const client = new Redis(url, {
    // Required by BullMQ — disables the default 3-retry limit so workers
    // can block on BLPOP without the connection being dropped after 3 failures.
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: false,
  })

  client.on('error', (err) => {
    console.error('[redis] connection error', err)
  })

  return client
}

const globalForRedis = globalThis as unknown as { redis: Redis }

export const redis = globalForRedis.redis ?? createRedisClient()

if (process.env.NODE_ENV !== 'production') globalForRedis.redis = redis

// Worker processes need a separate client because BullMQ requires
// maxRetriesPerRequest: null which conflicts with the normal request lifecycle.
export function createWorkerRedisClient(): Redis {
  return createRedisClient()
}
