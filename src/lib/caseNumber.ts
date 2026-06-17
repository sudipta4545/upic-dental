import { db } from '@/lib/db'

/**
 * Generates the next sequential UPIC-XXXXXX case number.
 * Uses a DB count to derive the sequence — simple and collision-safe
 * under the serialized insert that creates the case.
 */
export async function generateCaseNumber(): Promise<string> {
  const count = await db.case.count()
  const seq = (count + 1).toString().padStart(6, '0')
  return `UPIC-${seq}`
}
