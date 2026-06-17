import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import DashboardNav from './DashboardNav'

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s | UPIC Ops' },
  robots: { index: false, follow: false },
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user || session.user.role !== 'ops') {
    redirect('/login')
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col bg-slate-900 md:flex">
        {/* Brand */}
        <div className="flex h-14 items-center gap-2 border-b border-slate-700 px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500">
            <svg
              aria-hidden="true"
              className="h-4 w-4 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
          <span className="text-sm font-semibold text-white">UPIC Ops</span>
        </div>

        {/* Nav links — client component handles active state */}
        <DashboardNav userName={session.user.name ?? session.user.email ?? 'Ops'} />
      </aside>

      {/* Main content */}
      <main className="flex flex-1 flex-col overflow-y-auto">
        {children}
      </main>
    </div>
  )
}
