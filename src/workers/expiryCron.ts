import type { Job } from 'pg-boss'
import { db } from '@/lib/db'
import { notifyNextProvider } from '@/lib/outreachCascade'
import { getSocketServer } from '@/lib/socket'
import { getSettings } from '@/lib/settings'

// ── Helpers ───────────────────────────────────────────────────────────────────

function emitOpsAlert(
  caseId: string,
  caseNumber: string,
  finalStatus: 'outreach_expired' | 'no_acceptance'
) {
  try {
    const io = getSocketServer()
    if (finalStatus === 'no_acceptance') {
      io?.to('ops').emit('case.no_acceptance', { caseId, caseNumber })
    } else {
      io?.to('ops').emit('case.outreach_expired', { caseId, caseNumber })
    }
  } catch {
    // non-fatal; ops can refresh manually
  }
}

async function closeStalledCase(
  caseId: string,
  toStatus: 'outreach_expired' | 'no_acceptance',
  expiryMinutes: number
): Promise<void> {
  // Fetch case number for the socket payload before the transaction
  const caseRow = await db.case.findUnique({
    where: { id: caseId },
    select: { caseNumber: true, status: true },
  })

  // Guard: only act on cases still waiting for a provider response
  if (caseRow?.status !== 'matched_outreach_pending') return

  await db.$transaction([
    db.case.update({
      where: { id: caseId },
      data: { status: toStatus },
    }),
    db.caseStatusHistory.create({
      data: {
        caseId,
        fromStatus: 'matched_outreach_pending',
        toStatus,
        changedBy: 'system',
        note:
          toStatus === 'no_acceptance'
            ? 'All matched providers declined'
            : `Outreach timed out — no provider accepted within ${expiryMinutes} minutes`,
      },
    }),
  ])

  console.warn(
    JSON.stringify({
      level: 'info',
      event: 'expiry_cron.case_closed',
      caseId,
      caseNumber: caseRow.caseNumber,
      toStatus,
    })
  )

  emitOpsAlert(caseId, caseRow.caseNumber, toStatus)
}

// ── Determine final status for a stalled case ─────────────────────────────────
//
// `no_acceptance` requires every non-failed outreach log for the case to have
// been an explicit decline. If any log expired without a response (timed out),
// the case is `outreach_expired`.

async function getFinalStatus(
  caseId: string
): Promise<'outreach_expired' | 'no_acceptance'> {
  const [totalCount, declinedCount] = await Promise.all([
    db.outreachLog.count({ where: { caseId, status: { not: 'failed' } } }),
    db.outreachLog.count({ where: { caseId, status: 'declined' } }),
  ])

  return totalCount > 0 && declinedCount === totalCount ? 'no_acceptance' : 'outreach_expired'
}

// ── Main job handler ──────────────────────────────────────────────────────────

export async function runExpiryCronJob(_job: Job): Promise<void> {
  const settings = await getSettings()
  const expiryMinutes = settings.outreach_expiry_minutes
  const cutoff = new Date(Date.now() - expiryMinutes * 60 * 1000)

  // ── 1. Find all sent logs whose SLA window has passed ─────────────────────
  const expiredLogs = await db.outreachLog.findMany({
    where: { status: 'sent', sentAt: { lt: cutoff } },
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
      logCount: logIds.length,
      caseCount: caseIds.length,
    })
  )

  // ── 2. Mark all found logs as expired ─────────────────────────────────────
  await db.outreachLog.updateMany({
    where: { id: { in: logIds } },
    data: { status: 'expired', respondedAt: new Date() },
  })

  // ── 3. Per case: attempt cascade, then close if no more providers ──────────
  await Promise.all(
    caseIds.map(async (caseId) => {
      // Re-fetch status — case may have been accepted/closed between the query above and now
      const caseRow = await db.case.findUnique({
        where: { id: caseId },
        select: { status: true },
      })
      if (caseRow?.status !== 'matched_outreach_pending') return

      // Try to cascade to the next ranked provider that hasn't been contacted yet
      const next = await notifyNextProvider(caseId)

      if (next) {
        console.warn(
          JSON.stringify({ level: 'info', event: 'expiry_cron.cascaded', caseId, to: next })
        )
        return
      }

      // No more providers in the ranked list — determine final status and close
      const toStatus = await getFinalStatus(caseId)
      await closeStalledCase(caseId, toStatus, expiryMinutes)
    })
  )
}
