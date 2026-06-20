import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { DEFAULT_SERVICE_LABELS } from '@/lib/labelDefaults'
import PatientCaseNotes from './PatientCaseNotes'
import PatientCaseActions from './PatientCaseActions'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Case Detail' }

const STATUS_LABEL: Record<string, string> = {
  new_unassigned:           'Finding a provider',
  matched_outreach_pending: 'Provider notified',
  provider_accepted:        'Provider matched',
  outreach_expired:         'Re-searching providers',
  no_match:                 'No providers available',
  no_acceptance:            'No providers available',
  handed_off:               'Provider confirmed',
  contacted:                'Provider contacted you',
  appointment_scheduled:    'Appointment scheduled',
  appointment_confirmed:    'Appointment confirmed',
  doctor_assigned:          'Doctor assigned',
  patient_cancelled:        'Cancelled',
  patient_unreachable:      'Unable to reach',
  closed:                   'Completed',
  duplicate:                'Duplicate case',
}

const STATUS_COLOR: Record<string, string> = {
  new_unassigned:           'bg-blue-100 text-blue-700 border-blue-200',
  matched_outreach_pending: 'bg-amber-100 text-amber-700 border-amber-200',
  provider_accepted:        'bg-teal-100 text-teal-700 border-teal-200',
  outreach_expired:         'bg-orange-100 text-orange-700 border-orange-200',
  no_match:                 'bg-red-100 text-red-700 border-red-200',
  no_acceptance:            'bg-red-100 text-red-700 border-red-200',
  handed_off:               'bg-teal-100 text-teal-700 border-teal-200',
  contacted:                'bg-violet-100 text-violet-700 border-violet-200',
  appointment_scheduled:    'bg-emerald-100 text-emerald-700 border-emerald-200',
  appointment_confirmed:    'bg-emerald-100 text-emerald-700 border-emerald-200',
  doctor_assigned:          'bg-teal-100 text-teal-700 border-teal-200',
  patient_cancelled:        'bg-slate-100 text-slate-600 border-slate-200',
  patient_unreachable:      'bg-slate-100 text-slate-600 border-slate-200',
  closed:                   'bg-slate-100 text-slate-600 border-slate-200',
  duplicate:                'bg-slate-100 text-slate-600 border-slate-200',
}

const URGENCY_LABEL: Record<string, string> = { urgent: 'Urgent', same_day: 'Same-day', next_day: 'Next-day' }

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default async function PatientCaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') redirect('/patient/login')

  const { id } = await params

  const c = await db.case.findUnique({
    where: { id },
    select: {
      id: true, caseNumber: true, status: true, urgency: true,
      issueCategories: true, issueOtherText: true,
      patientFirst: true, patientLast: true, patientPhone: true, patientEmail: true,
      patientZip: true, patientAddressStreet: true, patientAddressCity: true, patientAddressState: true,
      patientDob: true, patientSex: true,
      insuranceText: true, patientId: true,
      createdAt: true, handedOffAt: true, appointmentAt: true, closedAt: true,
      patient: {
        select: {
          dob: true, sex: true, phone: true,
          addressStreet: true, addressCity: true, addressState: true, addressZip: true,
        },
      },
      acceptedProvider: {
        select: {
          practiceName: true,
          phone: true, email: true,
          addressStreet: true, addressCity: true, addressState: true, addressZip: true,
          doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
      },
      outreachLogs: {
        where: { status: 'accepted' },
        take: 1,
        select: { doctor: { select: { firstName: true, lastName: true } } },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' },
        select: { toStatus: true, createdAt: true },
      },
      followUpResponses: {
        orderBy: { receivedAt: 'desc' },
        select: { channel: true, receivedCare: true, receivedAt: true },
      },
      survey: { select: { id: true } },
      notes: {
        where: { parentId: null },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, body: true, followUp: true, createdAt: true,
          author: { select: { name: true } },
          replies: {
            orderBy: { createdAt: 'asc' },
            select: { id: true, body: true, createdAt: true, author: { select: { name: true } } },
          },
        },
      },
    },
  })

  if (!c) notFound()
  if (c.patientId !== session.user.id) redirect('/patient/cases')

  const provider = c.acceptedProvider
  const assignedDoctor = c.outreachLogs[0]?.doctor ?? provider?.doctors[0] ?? null
  const isActive = !['closed', 'duplicate'].includes(c.status)

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/4 h-28 w-28 rounded-full bg-teal-500/10 blur-xl" aria-hidden="true" />
        <div className="relative">
          <Link href="/patient/cases" className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white text-xs font-medium mb-3 transition-colors">
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            Back to My Cases
          </Link>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Case Details</p>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white">{c.caseNumber}</p>
              <p className="text-slate-300 text-sm mt-1">
                Submitted {fmtDate(c.createdAt.toISOString())} · {URGENCY_LABEL[c.urgency] ?? c.urgency}
              </p>
            </div>
            <span className={`mt-1 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_COLOR[c.status] ?? 'bg-gray-100 text-gray-600 border-gray-200'}`}>
              {STATUS_LABEL[c.status] ?? c.status}
            </span>
          </div>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

      {/* Detail card */}
      <div className="rounded-2xl overflow-hidden bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl">

        {/* Issues */}
        <div className="px-5 py-4 border-b border-gray-100">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Dental Issues</p>
          <div className="flex flex-wrap gap-2">
            {c.issueCategories.map((cat) => (
              <span key={cat} className="inline-flex items-center rounded-full bg-teal-50 border border-teal-100 px-3 py-1 text-xs font-medium text-teal-700">
                {DEFAULT_SERVICE_LABELS[cat] ?? cat}
              </span>
            ))}
          </div>
          {c.issueOtherText && <p className="mt-2 text-sm text-gray-600">{c.issueOtherText}</p>}
        </div>

        {/* Patient info */}
        <div className="px-5 py-4 border-b border-gray-100">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Your Information</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <InfoField label="Name" value={`${c.patientFirst} ${c.patientLast}`} />
            <InfoField label="Phone" value={c.patient?.phone ?? c.patientPhone} />
            <InfoField label="Email" value={c.patientEmail} />
            {(() => {
              const dob = c.patientDob ?? c.patient?.dob
              const sex = c.patientSex ?? c.patient?.sex
              const SEX: Record<string, string> = { male: 'Male', female: 'Female', other: 'Other', prefer_not_to_say: 'Prefer not to say' }
              const addrParts = [
                c.patientAddressStreet ?? c.patient?.addressStreet,
                c.patientAddressCity ?? c.patient?.addressCity,
                c.patientAddressState ?? c.patient?.addressState,
                c.patientZip,
              ].filter(Boolean)
              return (<>
                {dob && <InfoField label="Date of Birth" value={dob.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} />}
                {sex && <InfoField label="Sex" value={SEX[sex] ?? sex} />}
                <div className="col-span-2">
                  <dt className="text-xs font-medium text-gray-500">Address</dt>
                  <dd className="mt-0.5 text-gray-800">{addrParts.join(', ') || c.patientZip}</dd>
                </div>
              </>)
            })()}
            {c.insuranceText && <InfoField label="Insurance" value={c.insuranceText} />}
          </dl>
        </div>

        {/* Appointment */}
        {c.appointmentAt && (
          <div className="px-5 py-4 border-b border-gray-100 bg-emerald-50/40">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Appointment</p>
            <p className="text-sm font-semibold text-emerald-700">
              <svg className="inline h-4 w-4 mr-1 -mt-0.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
              </svg>
              {fmtDateTime(c.appointmentAt.toISOString())}
            </p>
          </div>
        )}
      </div>

      {/* Provider card */}
      {provider ? (
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md p-5">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Your Provider</p>
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white text-sm font-bold shadow-md">
              {provider.practiceName.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900">{provider.practiceName}</p>
              {assignedDoctor && (
                <p className="text-sm text-gray-500">Dr. {assignedDoctor.firstName} {assignedDoctor.lastName}</p>
              )}
              <p className="text-sm text-gray-500 mt-0.5">
                {provider.addressStreet}, {provider.addressCity}, {provider.addressState} {provider.addressZip}
              </p>
              <div className="flex flex-wrap gap-3 mt-3">
                <a href={`tel:${provider.phone}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all">
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.338c0-.966.784-1.75 1.75-1.75h1.386c.478 0 .9.296 1.063.742l1.172 3.292a1.125 1.125 0 01-.253 1.198l-.924.924a.75.75 0 00-.196.72 10.507 10.507 0 005.458 5.458.75.75 0 00.72-.197l.924-.923a1.125 1.125 0 011.198-.253l3.292 1.172c.446.163.742.585.742 1.063v1.386c0 .966-.784 1.75-1.75 1.75h-.25C9.164 21.75 2.25 14.836 2.25 6.588v-.25z"/>
                  </svg>
                  Call
                </a>
                <a href={`mailto:${provider.email}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-sm transition-all">
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"/>
                  </svg>
                  Email
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : isActive && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 shadow-md px-5 py-4 flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-white shadow-sm">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-amber-900">Searching for a provider</p>
            <p className="text-xs text-amber-700 mt-0.5">We&apos;re contacting nearby providers. You&apos;ll hear back soon.</p>
          </div>
        </div>
      )}

      {/* Appointment actions */}
      <PatientCaseActions
        caseId={c.id}
        status={c.status}
        hasSurvey={c.survey !== null}
      />

      {/* Follow-up responses */}
      {c.followUpResponses.length > 0 && (
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md p-5">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Follow-up</p>
          <div className="space-y-2">
            {c.followUpResponses.map((r, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="text-gray-600 capitalize">{r.channel} follow-up</span>
                <span className={`font-medium ${r.receivedCare === true ? 'text-emerald-600' : r.receivedCare === false ? 'text-red-600' : 'text-gray-400'}`}>
                  {r.receivedCare === true ? 'Received care ✓' : r.receivedCare === false ? 'Did not receive care' : 'Awaiting reply'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Notes */}
      <PatientCaseNotes
        caseId={c.id}
        initialNotes={c.notes.map((n) => ({
          id: n.id,
          author: n.author.name ?? '',
          body: n.body,
          followUp: n.followUp,
          createdAt: n.createdAt,
          replies: n.replies.map((r) => ({
            id: r.id,
            author: r.author.name ?? '',
            body: r.body,
            created_at: r.createdAt.toISOString(),
          })),
        }))}
      />

      {/* Timeline */}
      {c.statusHistory.length > 0 && (
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md p-5">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">Timeline</p>
          <ol className="relative border-l border-gray-200 space-y-4 ml-3">
            {c.statusHistory.map((h, i) => (
              <li key={i} className="ml-5">
                <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white bg-teal-500" />
                <p className="text-sm font-medium text-gray-900">{STATUS_LABEL[h.toStatus] ?? h.toStatus}</p>
                <p className="text-xs text-gray-400">{fmtDateTime(h.createdAt.toISOString())}</p>
              </li>
            ))}
          </ol>
        </div>
      )}

      </div>
    </div>
  )
}

function InfoField({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-gray-800 break-words">{value}</dd>
    </div>
  )
}
