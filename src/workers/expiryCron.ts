import type { Job } from 'bullmq'
import { db } from '@/lib/db'
import { notifyNextProvider } from '@/lib/outreachCascade'
import { getSocketServer } from '@/lib/socket'

async function closeCase(
  caseId: string,
  fromStatus: string,
  toStatus: 'outreach_expired' | 'no_acceptance'
): Promise<void> {
  await db.$transaction([
    db.case.update({
      where: { id: caseId },
      data: { status: toStatus },
    }),
    db.caseStatusHistory.create({
      data: {
        caseId,
        fromStatus,
        toStatus,
        changedBy: 'system',
        note:
          toStatus === 'no_acceptance'
            ? 'All matched providers declined'
            : 'Outreach timed out with no acceptance',
      },
    }),
  ])

  try {
    const caseRow = await db.case.findUnique({
      where: { id: caseId },
      select: { caseNumber: true },
    })
    getSocketServer()?.to('ops').emit('case.outreach_expired', {
      caseId,
      caseNumber: caseRow?.caseNumber,
      finalStatus: toStatus,
    })
  } catch {
    // non-fatal
  }
}

export async function runExpiryCronJob(_job: Job): Promise<void> {
  const now = new Date()

  // ── 1. Find all sent logs whose token window has passed ───────────────────
  const expiredLogs = await db.outreachLog.findMany({
    where: { status: 'sent', tokenExpiresAt: { lt: now } },
    select: { id: true, caseId: true },
  })

  if (expiredLogs.length === 0) {
    console.warn(JSON.stringify({ level: 'info', event: 'expiry_cron.nothing_expired' }))
    return
  }

  const logIds = expiredLogs.map((l) => l.id)
  const caseIds = [...new Set(expiredLogs.map((l) => l.caseId))]

  console.warn(
    JSON.stringify({
      level: 'info',
      event: 'expiry_cron.found',
      count: logIds.length,
      cases: caseIds.length,
    })
  )

  // ── 2. Mark all found logs as expired ─────────────────────────────────────
  await db.outreachLog.updateMany({
    where: { id: { in: logIds } },
    data: { status: 'expired', respondedAt: now },
  })

  // ── 3. Per case: cascade or close ─────────────────────────────────────────
  await Promise.all(
    caseIds.map(async (caseId) => {
      const caseRow = await db.case.findUnique({
        where: { id: caseId },
        select: { status: true },
      })

      // Only act on cases still awaiting a provider
      if (caseRow?.status !== 'matched_outreach_pending') return

      const next = await notifyNextProvider(caseId)

      if (next) {
        console.warn(
          JSON.stringify({ level: 'info', event: 'expiry_cron.cascaded', caseId, to: next })
        )
        return
      }

      // No more providers — check if any were active declines (vs pure timeouts)
      const declinedCount = await db.outreachLog.count({
        where: { caseId, status: 'declined' },
      })

      const toStatus = declinedCount > 0 ? 'no_acceptance' : 'outreach_expired'
      await closeCase(caseId, 'matched_outreach_pending', toStatus)

      console.warn(
        JSON.stringify({ level: 'info', event: 'expiry_cron.case_closed', caseId, toStatus })
      )
    })
  )
}
