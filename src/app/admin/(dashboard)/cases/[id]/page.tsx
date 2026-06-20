import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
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
  if (!session?.user) redirect('/admin/login')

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
      patientAddressStreet: true,
      patientAddressCity: true,
      patientAddressState: true,
      patientDob: true,
      patientSex: true,
      insuranceText: true,
      patient: {
        select: {
          dob: true, sex: true, phone: true,
          addressStreet: true, addressCity: true, addressState: true, addressZip: true,
        },
      },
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
          phone: true,
          email: true,
          addressCity: true,
          addressState: true,
          doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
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
              addressCity: true,
              addressState: true,
              available: true,
              doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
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
          doctor: { select: { firstName: true, lastName: true } },
          provider: {
            select: {
              id: true,
              practiceName: true,
              doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
            },
          },
        },
      },
    },
  })

  if (!c) notFound()

  const { issue_labels } = await getSettings().then((s) => ({
    issue_labels: JSON.parse(s.issue_labels) as Record<string, string>,
  }))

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

  const calcAge = (dob: Date) => {
    const today = new Date()
    let age = today.getFullYear() - dob.getFullYear()
    if (today.getMonth() - dob.getMonth() < 0 ||
      (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())) age--
    return age >= 0 ? age : null
  }
  const SEX_LABEL: Record<string, string> = {
    male: 'Male', female: 'Female', other: 'Other', prefer_not_to_say: 'Prefer not to say',
  }

  const URGENCY_BADGE: Record<string, string> = {
    urgent: 'bg-red-500 text-white',
    same_day: 'bg-amber-400 text-amber-900',
    next_day: 'bg-slate-200 text-slate-700',
  }
  const URGENCY_LABEL: Record<string, string> = {
    urgent: 'Urgent',
    same_day: 'Same-day',
    next_day: 'Next-day',
  }
  const RISK_BADGE: Record<string, string> = {
    critical: 'bg-red-600 text-white',
    high: 'bg-orange-500 text-white',
    medium: 'bg-amber-400 text-amber-900',
    low: 'bg-slate-200 text-slate-700',
  }
  const STATUS_BADGE: Record<string, string> = {
    new_unassigned: 'bg-blue-500 text-white',
    matched_outreach_pending: 'bg-violet-500 text-white',
    outreach_expired: 'bg-orange-500 text-white',
    no_match: 'bg-red-500 text-white',
    no_acceptance: 'bg-red-500 text-white',
    accepted: 'bg-teal-500 text-white',
    handed_off: 'bg-green-500 text-white',
    closed: 'bg-slate-300 text-slate-700',
    duplicate: 'bg-slate-300 text-slate-700',
  }
  const STATUS_LABEL: Record<string, string> = {
    new_unassigned: 'New / Unassigned',
    matched_outreach_pending: 'Outreach Pending',
    outreach_expired: 'Expired',
    no_match: 'No Match',
    no_acceptance: 'No Acceptance',
    accepted: 'Accepted',
    provider_accepted: 'Provider Accepted',
    handed_off: 'Handed Off',
    contacted: 'Contacted',
    appointment_scheduled: 'Appointment Scheduled',
    closed: 'Closed',
    duplicate: 'Duplicate',
  }
  const ISSUE_LABEL = issue_labels
  const OUTREACH_BADGE: Record<string, string> = {
    sent: 'bg-blue-500 text-white',
    delivered: 'bg-violet-500 text-white',
    accepted: 'bg-teal-500 text-white',
    declined: 'bg-red-500 text-white',
    expired: 'bg-orange-500 text-white',
    filled: 'bg-green-500 text-white',
    failed: 'bg-slate-300 text-slate-700',
  }

  // Opaque badges for use on the dark gradient hero header
  const STATUS_HEADER: Record<string, string> = {
    new_unassigned: 'bg-blue-500 text-white border border-blue-400',
    matched_outreach_pending: 'bg-violet-500 text-white border border-violet-400',
    outreach_expired: 'bg-orange-500 text-white border border-orange-400',
    no_match: 'bg-red-500 text-white border border-red-400',
    no_acceptance: 'bg-red-500 text-white border border-red-400',
    accepted: 'bg-teal-500 text-white border border-teal-400',
    provider_accepted: 'bg-teal-500 text-white border border-teal-400',
    handed_off: 'bg-green-500 text-white border border-green-400',
    contacted: 'bg-blue-400 text-white border border-blue-300',
    appointment_scheduled: 'bg-violet-500 text-white border border-violet-400',
    closed: 'bg-white/90 text-gray-700 border border-white/60',
    duplicate: 'bg-white/90 text-gray-700 border border-white/60',
  }
  const URGENCY_HEADER: Record<string, string> = {
    urgent: 'bg-red-500 text-white border border-red-400',
    same_day: 'bg-amber-400 text-amber-900 border border-amber-300',
    next_day: 'bg-white/90 text-gray-700 border border-white/60',
  }
  const RISK_HEADER: Record<string, string> = {
    critical: 'bg-red-600 text-white border border-red-500',
    high: 'bg-orange-500 text-white border border-orange-400',
    medium: 'bg-amber-400 text-amber-900 border border-amber-300',
    low: 'bg-white/90 text-gray-700 border border-white/60',
  }

  const badge = (map: Record<string, string>, key: string, label: string) => (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${map[key] ?? 'bg-slate-100 text-slate-500'}`}
    >
      {label}
    </span>
  )

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Gradient hero header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/4 h-28 w-28 rounded-full bg-teal-500/10 blur-xl" aria-hidden="true" />
        <div className="relative">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 text-xs font-medium transition mb-3"
          >
            ← Cases
          </Link>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Ops Dashboard</p>
              <h1 className="font-mono text-2xl sm:text-3xl font-bold text-white">{c.caseNumber}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {badge(STATUS_HEADER, c.status, STATUS_LABEL[c.status] ?? c.status)}
              {badge(URGENCY_HEADER, c.urgency, URGENCY_LABEL[c.urgency] ?? c.urgency)}
              {badge(RISK_HEADER, c.riskLevel, `${c.riskLevel.charAt(0).toUpperCase()}${c.riskLevel.slice(1)} risk`)}
            </div>
          </div>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12">
        <div className="space-y-4">

          {/* Patient info */}
          <Section title="Patient">
            <Grid>
              <Field label="Name" value={`${c.patientFirst} ${c.patientLast}`} />
              <Field label="Phone" value={c.patient?.phone ?? c.patientPhone} />
              <Field label="Email" value={c.patientEmail} />
              {(() => {
                const dob = c.patientDob ?? c.patient?.dob
                const sex = c.patientSex ?? c.patient?.sex
                const addrStreet = c.patientAddressStreet ?? c.patient?.addressStreet
                const addrParts = [
                  addrStreet,
                  c.patientAddressCity ?? c.patient?.addressCity,
                  c.patientAddressState ?? c.patient?.addressState,
                  c.patientZip,
                ].filter(Boolean)
                return (<>
                  {dob && <Field label="DOB" value={dob.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} />}
                  {dob && <Field label="Age" value={`${calcAge(dob) ?? '—'} yrs`} />}
                  {sex && <Field label="Sex" value={SEX_LABEL[sex] ?? sex} />}
                  <Field label="Address" value={addrParts.join(', ') || c.patientZip} className="col-span-2" />
                </>)
              })()}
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
          {c.acceptedProvider && (() => {
            const acceptedLog = c.outreachLogs.find(l => l.status === 'accepted')
            const assignedDoc = acceptedLog?.doctor ?? c.acceptedProvider!.doctors[0]
            return (
              <Section title="Accepted Provider">
                <Grid>
                  <Field label="Practice" value={c.acceptedProvider!.practiceName} />
                  {assignedDoc && (
                    <Field label="Dentist" value={`Dr. ${assignedDoc.firstName} ${assignedDoc.lastName}`} />
                  )}
                  <Field label="Location" value={`${c.acceptedProvider!.addressCity}, ${c.acceptedProvider!.addressState}`} />
                  <Field label="Phone" value={c.acceptedProvider!.phone} />
                  <Field label="Email" value={c.acceptedProvider!.email} />
                </Grid>
              </Section>
            )
          })()}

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
                            {m.provider.doctors[0] ? `Dr. ${m.provider.doctors[0].firstName} ${m.provider.doctors[0].lastName}` : ''}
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
                                ? 'bg-teal-500 text-white'
                                : 'bg-slate-300 text-slate-700'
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
                    className="flex items-center justify-between rounded-xl bg-gray-50 border border-gray-100 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        {l.provider.practiceName}
                        <span className="ml-1.5 text-xs text-slate-400 font-normal">
                          via {l.channel.toUpperCase()}
                        </span>
                      </p>
                      {(() => {
                        const doc = l.doctor ?? l.provider.doctors[0]
                        return doc ? (
                          <p className="text-xs text-slate-600 font-medium">
                            Dr. {doc.firstName} {doc.lastName}
                          </p>
                        ) : null
                      })()}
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
    <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 p-4 sm:p-5 shadow-xl">
      <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      {children}
    </div>
  )
}

function Grid({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">{children}</dl>
}

function Field({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-800 break-words">{value}</dd>
    </div>
  )
}
