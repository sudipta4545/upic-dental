import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import Link from 'next/link'
import { DEFAULT_SERVICE_LABELS } from '@/lib/labelDefaults'

export const metadata: Metadata = { title: 'My Cases' }
export const dynamic = 'force-dynamic'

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
  closed:                   'bg-slate-100 text-slate-600 border-slate-200',
  duplicate:                'bg-slate-100 text-slate-600 border-slate-200',
}

const URGENCY_COLOR: Record<string, string> = {
  urgent:   'bg-red-500 text-white',
  same_day: 'bg-amber-400 text-amber-900',
  next_day: 'bg-slate-200 text-slate-700',
}

const URGENCY_LABEL: Record<string, string> = {
  urgent:   'Urgent',
  same_day: 'Same-day',
  next_day: 'Next-day',
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default async function PatientCasesPage() {
  const session = await auth()
  const cases = await db.case.findMany({
    where: { patientId: session!.user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      caseNumber: true,
      status: true,
      urgency: true,
      issueCategories: true,
      createdAt: true,
      appointmentAt: true,
      acceptedProvider: {
        select: { practiceName: true, addressCity: true, addressState: true, doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 } },
      },
    },
  })

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/4 h-28 w-28 rounded-full bg-teal-500/10 blur-xl" aria-hidden="true" />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Patient Portal</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">My Cases</h1>
            <p className="mt-1 text-slate-300 text-sm">{cases.length} case{cases.length !== 1 ? 's' : ''} total</p>
          </div>
          <Link
            href="/intake"
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            New Case
          </Link>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12">

      {cases.length === 0 ? (
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-100 mb-4">
            <svg className="h-7 w-7 stroke-teal-400" fill="none" strokeWidth="1.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
            </svg>
          </div>
          <p className="text-sm font-semibold text-gray-900 mb-1">No cases yet</p>
          <p className="text-sm text-gray-500 mb-5">Submit your first case to get matched with an emergency dental provider.</p>
          <Link href="/intake" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-teal-600 hover:to-emerald-700">
            Get dental care now
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {cases.map((c) => (
            <Link
              key={c.id}
              href={`/patient/cases/${c.id}`}
              className="block rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md hover:shadow-lg hover:border-teal-200 transition-all p-5 group"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <span className="font-mono text-xs font-bold text-gray-500">{c.caseNumber}</span>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLOR[c.status] ?? 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                      {STATUS_LABEL[c.status] ?? c.status}
                    </span>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${URGENCY_COLOR[c.urgency] ?? 'bg-gray-200 text-gray-700'}`}>
                      {URGENCY_LABEL[c.urgency] ?? c.urgency}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-gray-900 truncate">
                    {c.issueCategories.slice(0, 2).map((s) => DEFAULT_SERVICE_LABELS[s] ?? s).join(', ')}
                  </p>

                  {c.acceptedProvider && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      {c.acceptedProvider.practiceName} · {c.acceptedProvider.addressCity}, {c.acceptedProvider.addressState}
                    </p>
                  )}

                  {c.appointmentAt && (
                    <p className="text-xs text-teal-600 font-medium mt-1">
                      Appt: {new Date(c.appointmentAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  <p className="text-xs text-gray-400">{fmtDate(c.createdAt.toISOString())}</p>
                  <svg className="h-4 w-4 text-gray-400 group-hover:text-teal-500 transition-colors mt-2 ml-auto" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      </div>
    </div>
  )
}
