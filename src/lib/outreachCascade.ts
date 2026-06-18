import { db } from '@/lib/db'
import { enqueueOutreach } from '@/lib/queue'
import { generateToken } from '@/lib/tokens'
import { getOutreachExpiryMs } from '@/lib/settings'

/**
 * Find the next uncontacted ranked match for a case and create an outreach log
 * for it, then enqueue the outreach worker.
 *
 * A provider is considered "already contacted" if any non-failed outreach log
 * exists for them on this case (sent, declined, accepted, expired, filled).
 * We never re-contact the same provider for the same case.
 *
 * Returns the notified provider's practice name, or null if no more providers.
 */
export async function notifyNextProvider(caseId: string): Promise<string | null> {
  const [matches, existingLogs] = await Promise.all([
    db.caseMatch.findMany({
      where: { caseId },
      orderBy: { rank: 'asc' },
      select: {
        providerId: true,
        provider: { select: { practiceName: true, active: true } },
      },
    }),
    db.outreachLog.findMany({
      where: { caseId, status: { not: 'failed' } },
      select: { providerId: true },
    }),
  ])

  const contactedIds = new Set(existingLogs.map((l) => l.providerId))

  const next = matches.find(
    (m) => m.provider.active && !contactedIds.has(m.providerId)
  )
  if (!next) return null

  // Pre-create the log so the confirm page can immediately show who is being notified.
  // The outreach worker will detect this log (externalMsgId = null) and reuse its tokens.
  await db.outreachLog.create({
    data: {
      caseId,
      providerId: next.providerId,
      channel: 'sms',
      status: 'sent',
      acceptToken: generateToken(),
      declineToken: generateToken(),
      tokenExpiresAt: new Date(Date.now() + (await getOutreachExpiryMs())),
    },
  })

  await enqueueOutreach(caseId, [next.providerId])

  return next.provider.practiceName
}
