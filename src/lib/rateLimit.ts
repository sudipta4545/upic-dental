export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetInSeconds: number
}

// In-memory sliding window — works for single-process deployments (no Redis needed).
// Cleans up stale entries when the map grows large to prevent memory leaks.
const windows = new Map<string, number[]>()

export async function checkRateLimit(
  identifier: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now()
  const key = `ratelimit:${identifier}`
  const cutoff = now - windowMs
  const timestamps = (windows.get(key) ?? []).filter((t) => t > cutoff)

  if (timestamps.length >= limit) {
    return { allowed: false, remaining: 0, resetInSeconds: Math.ceil(windowMs / 1000) }
  }

  timestamps.push(now)
  windows.set(key, timestamps)

  if (windows.size > 10_000) {
    for (const [k, v] of windows) {
      if (v.every((t) => t < cutoff)) windows.delete(k)
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    resetInSeconds: Math.ceil(windowMs / 1000),
  }
}

export async function checkIntakeRateLimit(ip: string): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === 'development' && (ip === '127.0.0.1' || ip === '::1')) {
    return { allowed: true, remaining: 99, resetInSeconds: 0 }
  }
  return checkRateLimit(`intake:${ip}`, 5, 60 * 60 * 1000)
}
