import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const c = await db.case.findUnique({ where: { id }, select: { caseNumber: true } })
  return { title: c ? `Case ${c.caseNumber}` : 'Case Not Found' }
}

export default async function CaseDetailPage({ params }: Props) {
  const session = await auth()
  if (!session?.user) redirect('/login')

  const { id } = await params

  const c = await db.case.findUnique({
    where: { id },
    select: {
      id: true,
      caseNumber: true,
      status: true,
      urgency: true,
      riskLevel: true,
      issueCategories: true,
      issueOtherText: true,
      patientFirst: true,
      patientLast: true,
      patientPhone: true,
      patientEmail: true,
      patientZip: true,
      insuranceText: true,
      photoUrl: true,
      opsNotes: true,
      createdAt: true,
      updatedAt: true,
      handedOffAt: true,
      closedAt: true,
      acceptedProvider: {
        select: {
          id: true,
          practiceName: true,
          dentistFirst: true,
          dentistLast: true,
          phone: true,
          email: true,
          addressCity: true,
          addressState: true,
        },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          changedBy: true,
          note: true,
          createdAt: true,
        },
      },
      matches: {
        orderBy: { rank: 'asc' },
        take: 10,
        select: {
          id: true,
          rank: true,
          score: true,
          distanceMiles: true,
          matchedServices: true,
          provider: {
            select: {
              id: true,
              practiceName: true,
              dentistFirst: true,
              dentistLast: true,
              addressCity: true,
              addressState: true,
              available: true,
            },
          },
        },
      },
      outreachLogs: {
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          channel: true,
          status: true,
          sentAt: true,
          respondedAt: true,
          provider: {
            select: {
              id: true,
              practiceName: true,
              dentistFirst: true,
              dentistLast: true,
            },
          },
        },
      },
    },
  })

  if (!c) notFound()

  const fmtDate = (d: Date | null | undefined) =>
    d
      ? d.toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : '—'

  const URGENCY_BADGE: Record<string, string> = {
    urgent: 'bg-red-100 text-red-700',
    same_day: 'bg-amber-100 text-amber-700',
    next_day: 'bg-slate-100 text-slate-600',
  }
  const URGENCY_LABEL: Record<string, string> = {
    urgent: 'Urgent',
    same_day: 'Same-day',
    next_day: 'Next-day',
  }
  const RISK_BADGE: Record<string, string> = {
    critical: 'bg-red-600 text-white',
    high: 'bg-orange-100 text-orange-700',
    medium: 'bg-amber-100 text-amber-700',
    low: 'bg-slate-100 text-slate-600',
  }
  const STATUS_BADGE: Record<string, string> = {
    new_unassigned: 'bg-blue-100 text-blue-700',
    matched_outreach_pending: 'bg-violet-100 text-violet-700',
    outreach_expired: 'bg-orange-100 text-orange-700',
    no_match: 'bg-red-100 text-red-700',
    no_acceptance: 'bg-red-100 text-red-700',
    accepted: 'bg-teal-100 text-teal-700',
    handed_off: 'bg-green-100 text-green-700',
    closed: 'bg-slate-100 text-slate-500',
    duplicate: 'bg-slate-100 text-slate-500',
  }
  const STATUS_LABEL: Record<string, string> = {
    new_unassigned: 'New / Unassigned',
    matched_outreach_pending: 'Outreach Pending',
    outreach_expired: 'Expired',
    no_match: 'No Match',
    no_acceptance: 'No Acceptance',
    accepted: 'Accepted',
    handed_off: 'Handed Off',
    closed: 'Closed',
    duplicate: 'Duplicate',
  }
  const ISSUE_LABEL: Record<string, string> = {
    tooth_pain: 'Tooth pain',
    swelling_infection: 'Swelling / Infection',
    broken_tooth: 'Broken tooth',
    bleeding: 'Bleeding',
    other: 'Other',
  }
  const OUTREACH_BADGE: Record<string, string> = {
    sent: 'bg-blue-100 text-blue-700',
    delivered: 'bg-violet-100 text-violet-700',
    accepted: 'bg-teal-100 text-teal-700',
    declined: 'bg-red-100 text-red-700',
    expired: 'bg-orange-100 text-orange-700',
    filled: 'bg-green-100 text-green-700',
    failed: 'bg-red-100 text-red-700',
  }

  const badge = (map: Record<string, string>, key: string, label: string) => (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${map[key] ?? 'bg-slate-100 text-slate-500'}`}
    >
      {label}
    </span>
  )

  return (
    <div className="flex flex-col h-full">
      {/* Page header */}
      <header className="flex items-center gap-3 border-b border-white/50 bg-white/70 backdrop-blur-sm px-6 py-4 shrink-0">
        <Link
          href="/dashboard"
          className="text-sm text-slate-500 hover:text-slate-700 transition"
        >
          ← Cases
        </Link>
        <span className="text-slate-300">/</span>
        <h1 className="font-mono text-sm font-bold text-slate-800">{c.caseNumber}</h1>

        <div className="ml-auto flex items-center gap-2">
          {badge(STATUS_BADGE, c.status, STATUS_LABEL[c.status] ?? c.status)}
          {badge(URGENCY_BADGE, c.urgency, URGENCY_LABEL[c.urgency] ?? c.urgency)}
          {badge(RISK_BADGE, c.riskLevel, `${c.riskLevel.charAt(0).toUpperCase()}${c.riskLevel.slice(1)} risk`)}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">

          {/* Patient info */}
          <Section title="Patient">
            <Grid>
              <Field label="Name" value={`${c.patientFirst} ${c.patientLast}`} />
              <Field label="Phone" value={c.patientPhone} />
              <Field label="Email" value={c.patientEmail} />
              <Field label="ZIP" value={c.patientZip} />
              <Field label="Insurance" value={c.insuranceText ?? '—'} />
              <Field label="Submitted" value={fmtDate(c.createdAt)} />
            </Grid>
          </Section>

          {/* Issue */}
          <Section title="Issue">
            <Grid>
              <Field
                label="Categories"
                value={c.issueCategories.map((i) => ISSUE_LABEL[i] ?? i).join(', ') || '—'}
              />
              {c.issueOtherText && <Field label="Description" value={c.issueOtherText} />}
            </Grid>
            {c.photoUrl && (
              <div className="mt-4">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Photo</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.photoUrl}
                  alt="Patient-submitted photo"
                  className="max-h-60 rounded-lg border border-slate-200 object-contain"
                />
              </div>
            )}
          </Section>

          {/* Accepted provider */}
          {c.acceptedProvider && (
            <Section title="Accepted Provider">
              <Grid>
                <Field label="Practice" value={c.acceptedProvider.practiceName} />
                <Field label="Dentist" value={`Dr. ${c.acceptedProvider.dentistFirst} ${c.acceptedProvider.dentistLast}`} />
                <Field label="Location" value={`${c.acceptedProvider.addressCity}, ${c.acceptedProvider.addressState}`} />
                <Field label="Phone" value={c.acceptedProvider.phone} />
                <Field label="Email" value={c.acceptedProvider.email} />
              </Grid>
            </Section>
          )}

          {/* Ops notes */}
          {c.opsNotes && (
            <Section title="Ops Notes">
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{c.opsNotes}</p>
            </Section>
          )}

          {/* Matches */}
          {c.matches.length > 0 && (
            <Section title={`Provider Matches (${c.matches.length})`}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="pb-2 pr-4">#</th>
                      <th className="pb-2 pr-4">Practice</th>
                      <th className="pb-2 pr-4">Location</th>
                      <th className="pb-2 pr-4">Distance</th>
                      <th className="pb-2 pr-4">Score</th>
                      <th className="pb-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {c.matches.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-4 tabular-nums text-slate-500">{m.rank}</td>
                        <td className="py-2 pr-4 font-medium text-slate-800">
                          {m.provider.practiceName}
                          <span className="block text-xs text-slate-400 font-normal">
                            Dr. {m.provider.dentistFirst} {m.provider.dentistLast}
                          </span>
                        </td>
                        <td className="py-2 pr-4 text-slate-600">
                          {m.provider.addressCity}, {m.provider.addressState}
                        </td>
                        <td className="py-2 pr-4 tabular-nums text-slate-600">
                          {Number(m.distanceMiles).toFixed(1)} mi
                        </td>
                        <td className="py-2 pr-4 tabular-nums text-slate-600">
                          {Number(m.score).toFixed(2)}
                        </td>
                        <td className="py-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                              m.provider.available
                                ? 'bg-teal-100 text-teal-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {m.provider.available ? 'Available' : 'Unavailable'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}

          {/* Outreach logs */}
          {c.outreachLogs.length > 0 && (
            <Section title={`Outreach Log (${c.outreachLogs.length})`}>
              <div className="space-y-2">
                {c.outreachLogs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between rounded-lg bg-white/60 backdrop-blur-sm border border-white/40 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        {l.provider.practiceName}
                        <span className="ml-1.5 text-xs text-slate-400 font-normal">
                          via {l.channel.toUpperCase()}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Sent {fmtDate(l.sentAt)}
                        {l.respondedAt && ` · Responded ${fmtDate(l.respondedAt)}`}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${OUTREACH_BADGE[l.status] ?? 'bg-slate-100 text-slate-500'}`}
                    >
                      {l.status.charAt(0).toUpperCase() + l.status.slice(1)}
                    </span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Status history timeline */}
          {c.statusHistory.length > 0 && (
            <Section title="Status History">
              <ol className="relative ml-2 border-l border-slate-200 space-y-5">
                {c.statusHistory.map((h) => (
                  <li key={h.id} className="ml-5">
                    <span className="absolute -left-2 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 ring-4 ring-white shadow-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                    </span>
                    <p className="text-sm font-medium text-slate-800">
                      {h.fromStatus
                        ? `${STATUS_LABEL[h.fromStatus] ?? h.fromStatus} → ${STATUS_LABEL[h.toStatus] ?? h.toStatus}`
                        : STATUS_LABEL[h.toStatus] ?? h.toStatus}
                    </p>
                    <p className="text-xs text-slate-500">
                      {fmtDate(h.createdAt)} · by {h.changedBy}
                    </p>
                    {h.note && <p className="mt-0.5 text-xs text-slate-600 italic">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </Section>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Shared layout sub-components ──────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 p-4 sm:p-5 shadow-sm">
      <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h2>
      {children}
    </div>
  )
}

function Grid({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">{children}</dl>
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-800 break-words">{value}</dd>
    </div>
  )
}
