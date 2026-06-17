import { redis } from '@/lib/redis'

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetInSeconds: number
}

/**
 * Sliding window rate limiter backed by Redis.
 * Uses a sorted set keyed by `ratelimit:{key}` where members are
 * request timestamps. Entries older than `windowMs` are pruned on each call.
 */
export async function checkRateLimit(
  identifier: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now()
  const windowStart = now - windowMs
  const redisKey = `ratelimit:${identifier}`

  const pipeline = redis.pipeline()
  // Remove entries outside the current window
  pipeline.zremrangebyscore(redisKey, '-inf', windowStart)
  // Count remaining requests in window
  pipeline.zcard(redisKey)
  // Add current request timestamp
  pipeline.zadd(redisKey, now, `${now}-${Math.random()}`)
  // Set TTL slightly longer than the window to auto-clean up
  pipeline.pexpire(redisKey, windowMs + 1_000)

  const results = await pipeline.exec()
  const count = (results?.[1]?.[1] as number) ?? 0

  const allowed = count < limit
  const resetInSeconds = Math.ceil(windowMs / 1000)

  return {
    allowed,
    remaining: Math.max(0, limit - count - 1),
    resetInSeconds,
  }
}

// Convenience wrapper for the intake form rate limit (5 req / hour / IP)
// In development, allow unlimited submissions from loopback IPs
export async function checkIntakeRateLimit(ip: string): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === 'development' && (ip === '127.0.0.1' || ip === '::1')) {
    return { allowed: true, remaining: 99, resetInSeconds: 0 }
  }
  return checkRateLimit(`intake:${ip}`, 5, 60 * 60 * 1000)
}
