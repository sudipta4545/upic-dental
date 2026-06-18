import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import DashboardNav from './DashboardNav'
import BottomNav from '@/components/BottomNav'
import { RealTimeProvider } from '@/components/dashboard/RealTimeProvider'
import StatsBar from '@/components/dashboard/StatsBar'

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s | UPIC Ops' },
  robots: { index: false, follow: false },
}

const OPS_NAV_ITEMS = [
  {
    href: '/admin/dashboard',
    exact: true,
    label: 'Cases',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
      </svg>
    ),
  },
  {
    href: '/admin/dashboard/providers',
    exact: false,
    label: 'Providers',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
    ),
  },
]

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user || session.user.role !== 'ops') {
    redirect('/admin/login')
  }

  return (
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
        <DashboardNav userName={session.user.name ?? session.user.email ?? 'Ops'} />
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
  )
}
