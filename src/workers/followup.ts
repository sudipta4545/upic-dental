import type { Job } from 'pg-boss'
import type { FollowupJobPayload } from '@/types'
import { db } from '@/lib/db'
import { sendFollowupMessages } from '@/lib/sendFollowup'

export async function runFollowupJob(job: Job<FollowupJobPayload>): Promise<void> {
  const { caseId } = job.data
  const log = (msg: string, extra?: Record<string, unknown>) =>
    console.warn(JSON.stringify({ level: 'info', event: msg, caseId, jobId: job.id, ...extra }))

  log('followup.start')

  const c = await db.case.findUnique({ where: { id: caseId }, select: { status: true } })
  if (!c) throw new Error(`followup: case ${caseId} not found`)

  if (c.status !== 'handed_off' && c.status !== 'closed') {
    log('followup.skip', { reason: 'wrong_status', status: c.status })
    return
  }

  const existing = await db.followUpResponse.findFirst({ where: { caseId }, select: { id: true } })
  if (existing) {
    log('followup.skip', { reason: 'already_sent' })
    return
  }

  const { sms, email } = await sendFollowupMessages(caseId)
  if (!sms && !email) throw new Error(`followup: all channels failed for case ${caseId}`)

  log('followup.done', { sms, email })
}
