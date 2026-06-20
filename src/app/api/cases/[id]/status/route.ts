import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { notifyNextProvider } from '@/lib/outreachCascade'

// GET /api/cases/:id/status — public, no auth, no PII
// Used by the patient confirm page to poll case status
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const now = new Date()

  const c = await db.case.findUnique({
    where: { id },
    select: {
      caseNumber: true,
      status: true,
      acceptedProvider: {
        select: {
          practiceName: true,
          phone: true,
          doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
      },
      acceptedProviderId: true,
      matches: {
        orderBy: { rank: 'asc' },
        select: {
          providerId: true,
          distanceMiles: true,
          provider: {
            select: {
              practiceName: true,
              addressCity: true,
              addressState: true,
              emergencyServices: true,
              active: true,
              doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
            },
          },
        },
      },
      outreachLogs: {
        orderBy: { createdAt: 'desc' },
        select: {
          providerId: true,
          status: true,
          tokenExpiresAt: true,
          sentAt: true,
          doctor: { select: { firstName: true, lastName: true } },
          provider: {
            select: { practiceName: true },
          },
        },
      },
    },
  })

  if (!c) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  // The currently active outreach: sent + token not yet expired
  const activeLog = c.outreachLogs.find(
    (l) => l.status === 'sent' && l.tokenExpiresAt > now
  )

  const hasAnyOutreach = c.outreachLogs.length > 0
  const hasDeclined = c.outreachLogs.some((l) => l.status === 'declined')
  const hasExpiredOutreach = c.outreachLogs.some(
    (l) => l.status === 'sent' && l.tokenExpiresAt <= now
  )

  // Show provider selection cards only when no outreach has been initiated yet.
  // Once any outreach log exists the cascade handles subsequent contacts automatically.
  const needsSelection =
    c.status === 'matched_outreach_pending' && !hasAnyOutreach

  const selectionProviders = needsSelection
    ? c.matches
        .filter((m) => m.provider.active)
        .map((m) => {
          const doc = m.provider.doctors[0]
          return {
            id: m.providerId,
            practice_name: m.provider.practiceName,
            dentist_first: doc?.firstName ?? '',
            dentist_last: doc?.lastName ?? '',
            address_city: m.provider.addressCity,
            address_state: m.provider.addressState,
            emergency_services: m.provider.emergencyServices,
            distance_miles: Number(m.distanceMiles),
          }
        })
    : []

  // When the token has expired but the cron hasn't run yet, trigger the cascade immediately.
  // The updateMany is atomic — only the first concurrent caller gets count > 0 and cascades.
  if (hasExpiredOutreach && c.status === 'matched_outreach_pending') {
    void db.outreachLog
      .updateMany({
        where: { caseId: id, status: 'sent', tokenExpiresAt: { lte: now } },
        data: { status: 'expired', respondedAt: now },
      })
      .then((r) => { if (r.count > 0) return notifyNextProvider(id) })
      .catch(() => undefined)
  }

  return NextResponse.json({
    status: c.status,
    case_number: c.caseNumber,
    needs_selection: needsSelection,
    has_active_outreach: !!activeLog,
    has_prior_decline: hasDeclined,
    has_expired_outreach: hasExpiredOutreach,
    // Providers to choose from (only populated before first outreach)
    selection_providers: selectionProviders,
    // Which provider is currently being notified (practice name only, no PII)
    current_outreach: activeLog
      ? {
          practice_name: activeLog.provider.practiceName,
          notified_at: activeLog.sentAt,
        }
      : null,
    accepted_provider: c.acceptedProvider
      ? (() => {
          const acceptedLog = c.outreachLogs.find(l => l.status === 'accepted')
          const assignedDoc = acceptedLog?.doctor ?? c.acceptedProvider.doctors[0]
          return {
            practice_name: c.acceptedProvider.practiceName,
            dentist_first: assignedDoc?.firstName ?? '',
            dentist_last: assignedDoc?.lastName ?? '',
            phone: c.acceptedProvider.phone,
            distance_miles: c.matches.find((m) => m.providerId === c.acceptedProviderId)
              ? Number(c.matches.find((m) => m.providerId === c.acceptedProviderId)!.distanceMiles)
              : null,
          }
        })()
      : null,
  })
}
