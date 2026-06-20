import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { db } from '@/lib/db'
import { DEFAULT_SERVICE_LABELS } from '@/lib/labelDefaults'

export const metadata: Metadata = { title: 'Overview' }
export const dynamic = 'force-dynamic'

const URGENCY_LABEL: Record<string, string> = { urgent: 'Urgent', same_day: 'Same-day', next_day: 'Next-day' }
const URGENCY_COLOR: Record<string, string> = {
  urgent:   'bg-red-500 text-white',
  same_day: 'bg-amber-400 text-amber-900',
  next_day: 'bg-slate-200 text-slate-700',
}
const STATUS_LABEL: Record<string, string> = {
  provider_accepted:        'Awaiting contact',
  handed_off:               'Handed off',
  contacted:                'Contacted',
  appointment_scheduled:    'Appointment scheduled',
  closed:                   'Completed',
}

function fmtDate(d: Date) {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default async function DoctorHomePage() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'doctor' || !session.user.doctorId) {
    redirect('/doctor/login')
  }

  const doctor = await db.doctor.findUnique({
    where: { id: session.user.doctorId },
    select: {
      firstName: true,
      lastName: true,
      provider: { select: { practiceName: true } },
      outreachLogs: {
        where: { status: 'accepted' },
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          case: {
            select: {
              id: true,
              caseNumber: true,
              urgency: true,
              issueCategories: true,
              status: true,
              createdAt: true,
              appointmentAt: true,
            },
          },
        },
      },
    },
  })

  if (!doctor) redirect('/doctor/login')

  const logs = doctor.outreachLogs
  const total = logs.length
  const needsAction = logs.filter(l => ['provider_accepted', 'handed_off', 'contacted'].includes(l.case.status)).length
  const upcoming = logs.filter(l => l.case.status === 'appointment_scheduled' && l.case.appointmentAt && l.case.appointmentAt > new Date()).length
  const recent = logs.slice(0, 3)

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/4 h-28 w-28 rounded-full bg-indigo-500/10 blur-xl" aria-hidden="true" />
        <div className="relative">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Doctor Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Dr. {doctor.firstName} {doctor.lastName}
          </h1>
          <p className="mt-1 text-slate-300 text-sm">{doctor.provider.practiceName}</p>

          <div className="mt-5 flex flex-wrap gap-2">
            {[
              { label: 'Total Cases',     value: total,      color: 'bg-white/20 text-white border-white/30' },
              { label: 'Needs Action',    value: needsAction, color: needsAction > 0 ? 'bg-amber-400/90 text-amber-900 border-amber-300/50' : 'bg-white/20 text-white border-white/30' },
              { label: 'Upcoming Appts',  value: upcoming,   color: upcoming > 0 ? 'bg-indigo-400/90 text-indigo-900 border-indigo-300/50' : 'bg-white/20 text-white border-white/30' },
            ].map(({ label, value, color }) => (
              <span key={label} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-sm ${color}`}>
                <span className="text-sm font-bold">{value}</span>
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-4">

        {/* Recent cases */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Recent Cases</p>
            <Link href="/doctor/cases" className="text-xs font-medium text-indigo-600 hover:text-indigo-800 transition-colors">
              View all →
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-gray-500">No cases assigned yet.</p>
              <p className="text-xs text-gray-400 mt-1">Cases will appear here once a provider assigns you to them.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {recent.map((log) => (
                <Link
                  key={log.id}
                  href="/doctor/cases"
                  className="flex items-center justify-between px-5 py-4 hover:bg-indigo-50/40 transition-colors group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-mono text-xs font-bold text-gray-500">{log.case.caseNumber}</span>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${URGENCY_COLOR[log.case.urgency] ?? 'bg-gray-200 text-gray-700'}`}>
                        {URGENCY_LABEL[log.case.urgency] ?? log.case.urgency}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-gray-800 truncate">
                      {log.case.issueCategories.slice(0, 2).map(s => DEFAULT_SERVICE_LABELS[s] ?? s).join(', ')}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{fmtDate(log.case.createdAt)}</p>
                  </div>
                  <div className="shrink-0 ml-3 text-right">
                    <p className="text-xs text-gray-500">{STATUS_LABEL[log.case.status] ?? log.case.status}</p>
                    {log.case.appointmentAt && (
                      <p className="text-xs text-indigo-600 font-medium mt-0.5">
                        {new Date(log.case.appointmentAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Action card if cases need attention */}
        {needsAction > 0 && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 shadow-md px-5 py-4 flex items-center gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-white shadow-sm">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-900">
                {needsAction} case{needsAction !== 1 ? 's' : ''} need{needsAction === 1 ? 's' : ''} a status update
              </p>
              <p className="text-xs text-amber-700 mt-0.5">Contact the patient and update the case status.</p>
            </div>
            <Link
              href="/doctor/cases"
              className="shrink-0 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-90 transition"
            >
              View
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
