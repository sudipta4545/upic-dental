import type { Job } from 'pg-boss'
import type { DuplicateJobPayload } from '@/types'
import { db } from '@/lib/db'

// Duplicate detection window — 24 hours
const WINDOW_MS = 24 * 60 * 60 * 1000

// Score above this threshold → flagged for ops review
const FLAG_THRESHOLD = 60

// Scoring weights (total = 100)
const WEIGHT_EMAIL    = 40
const WEIGHT_PHONE    = 25
const WEIGHT_ZIP_ISSUE = 20
const WEIGHT_TIME     = 15

export async function runDuplicateDetectorJob(job: Job<DuplicateJobPayload>): Promise<void> {
  const { caseId } = job.data
  const log = (msg: string, extra?: Record<string, unknown>) =>
    console.warn(JSON.stringify({ level: 'info', event: msg, caseId, jobId: job.id, ...extra }))

  log('duplicate.start')

  const target = await db.case.findUnique({
    where: { id: caseId },
    select: {
      id: true,
      patientEmail: true,
      patientPhone: true,
      patientZip: true,
      issueCategories: true,
      createdAt: true,
    },
  })

  if (!target) throw new Error(`duplicate: case ${caseId} not found`)

  const windowStart = new Date(target.createdAt.getTime() - WINDOW_MS)

  // Fetch other cases in the 24h window excluding this one
  const candidates = await db.case.findMany({
    where: {
      id: { not: caseId },
      createdAt: { gte: windowStart, lte: target.createdAt },
      status: { notIn: ['duplicate', 'closed'] },
    },
    select: {
      id: true,
      patientEmail: true,
      patientPhone: true,
      patientZip: true,
      issueCategories: true,
      createdAt: true,
    },
  })

  log('duplicate.candidates', { count: candidates.length })

  if (candidates.length === 0) {
    await db.case.update({ where: { id: caseId }, data: { duplicateScore: 0, duplicateFlagged: false } })
    log('duplicate.done', { score: 0, flagged: false })
    return
  }

  let maxScore = 0

  for (const c of candidates) {
    let score = 0

    // Email match (exact, normalized)
    if (
      target.patientEmail.trim().toLowerCase() === c.patientEmail.trim().toLowerCase()
    ) {
      score += WEIGHT_EMAIL
    }

    // Phone match (digits only)
    const normalizePhone = (p: string) => p.replace(/\D/g, '')
    const tp = normalizePhone(target.patientPhone)
    const cp = normalizePhone(c.patientPhone)
    if (tp.length >= 10 && cp.length >= 10 && tp.slice(-10) === cp.slice(-10)) {
      score += WEIGHT_PHONE
    }

    // Same ZIP + overlapping issue category
    if (target.patientZip === c.patientZip) {
      const overlap = target.issueCategories.some(cat => c.issueCategories.includes(cat))
      if (overlap) score += WEIGHT_ZIP_ISSUE
    }

    // Time proximity — full score if within 1 hour, decays to 0 at 24 hours
    const hoursDiff = Math.abs(target.createdAt.getTime() - c.createdAt.getTime()) / (60 * 60 * 1000)
    const timeScore = Math.max(0, WEIGHT_TIME * (1 - hoursDiff / 24))
    score += timeScore

    if (score > maxScore) maxScore = score
  }

  const rounded = Math.round(maxScore)
  const flagged = rounded >= FLAG_THRESHOLD

  await db.case.update({
    where: { id: caseId },
    data: { duplicateScore: rounded, duplicateFlagged: flagged },
  })

  log('duplicate.done', { score: rounded, flagged })
}
