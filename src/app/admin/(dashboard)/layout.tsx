import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import DashboardNav from './DashboardNav'
import BottomNav from '@/components/BottomNav'
import { RealTimeProvider } from '@/components/dashboard/RealTimeProvider'
import StatsBar from '@/components/dashboard/StatsBar'
import { getSettings } from '@/lib/settings'
import { LabelsProvider } from '@/lib/labelsContext'
import { db } from '@/lib/db'

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s | UPIC Ops' },
  robots: { index: false, follow: false },
}

const OPS_NAV_ITEMS = [
  {
    href: '/admin',
    exact: true,
    label: 'Cases',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
      </svg>
    ),
  },
  {
    href: '/admin/providers',
    exact: false,
    label: 'Providers',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
    ),
  },
  {
    href: '/admin/users',
    exact: false,
    label: 'Users',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    href: '/admin/contact',
    exact: false,
    label: 'Contact',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
        <polyline strokeLinecap="round" strokeLinejoin="round" points="22,6 12,13 2,6" />
      </svg>
    ),
  },
]

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user || session.user.role !== 'ops') {
    redirect('/admin/login')
  }

  const [settings, unreadContactCount] = await Promise.all([
    getSettings(),
    db.contactMessage.count({ where: { read: false } }),
  ])
  const serviceLabels = JSON.parse(settings.service_labels) as Record<string, string>
  const issueLabels = JSON.parse(settings.issue_labels) as Record<string, string>

  return (
    <LabelsProvider serviceLabels={serviceLabels} issueLabels={issueLabels} outreachExpiryMinutes={settings.outreach_expiry_minutes}>
    <div className="flex h-dvh overflow-hidden bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Sidebar — desktop only */}
      <aside className="hidden w-60 shrink-0 flex-col md:flex" style={{ background: 'linear-gradient(180deg, #0f172a 0%, #111827 100%)' }}>
        <div className="flex h-16 items-center gap-3 px-4 border-b border-slate-700/60">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-emerald-500 shadow-lg shadow-teal-900/40">
            <svg aria-hidden="true" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-tight">UPIC Dental</p>
            <p className="text-[10px] font-medium text-teal-400 tracking-wide">Ops Dashboard</p>
          </div>
        </div>
        <DashboardNav userName={session.user.name ?? session.user.email ?? 'Ops'} unreadContactCount={unreadContactCount} />
      </aside>

      {/* Main — leaves room for bottom nav on mobile */}
      <main className="flex flex-1 flex-col overflow-hidden bg-transparent pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <RealTimeProvider>
          <StatsBar />
          <div className="flex-1 overflow-y-auto">{children}</div>
        </RealTimeProvider>
      </main>

      {/* Bottom nav — mobile only */}
      <BottomNav items={OPS_NAV_ITEMS} signOutCallbackUrl="/admin/login" />
    </div>
    </LabelsProvider>
  )
}
