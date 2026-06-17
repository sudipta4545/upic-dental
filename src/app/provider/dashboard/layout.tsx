import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import ProviderNav from './ProviderNav'
import BottomNav from '@/components/BottomNav'

export const metadata: Metadata = {
  title: { default: 'Provider Dashboard', template: '%s | UPIC Provider' },
  robots: { index: false, follow: false },
}

const PROVIDER_NAV_ITEMS = [
  {
    href: '/provider/dashboard',
    exact: true,
    label: 'Overview',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
      </svg>
    ),
  },
  {
    href: '/provider/dashboard/cases',
    exact: false,
    label: 'My Cases',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
      </svg>
    ),
  },
]

export default async function ProviderDashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user || session.user.role !== 'provider') {
    redirect('/provider/login')
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Sidebar — desktop only */}
      <aside className="hidden w-56 shrink-0 flex-col bg-slate-900 md:flex">
        <div className="flex h-14 items-center gap-2 border-b border-slate-700 px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-400 to-emerald-500">
            <svg aria-hidden="true" className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
          <span className="text-sm font-semibold text-white">UPIC Provider</span>
        </div>
        <ProviderNav userName={session.user.name ?? session.user.email ?? 'Provider'} />
      </aside>

      {/* Main — leaves room for bottom nav on mobile */}
      <main className="flex flex-1 flex-col overflow-y-auto pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
        {children}
      </main>

      {/* Bottom nav — mobile only */}
      <BottomNav items={PROVIDER_NAV_ITEMS} signOutCallbackUrl="/provider/login" />
    </div>
  )
}
