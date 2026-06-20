import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import DoctorNav from './DoctorNav'
import BottomNav from '@/components/BottomNav'
import { getSettings } from '@/lib/settings'
import { LabelsProvider } from '@/lib/labelsContext'

export const metadata: Metadata = {
  title: { default: 'Doctor Dashboard', template: '%s | UPIC Doctor' },
  robots: { index: false, follow: false },
}

const DOCTOR_NAV_ITEMS = [
  {
    href: '/doctor',
    exact: true,
    label: 'Overview',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
      </svg>
    ),
  },
  {
    href: '/doctor/cases',
    exact: false,
    label: 'My Cases',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
      </svg>
    ),
  },
  {
    href: '/doctor/settings',
    exact: false,
    label: 'Settings',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
]

export default async function DoctorDashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user || session.user.role !== 'doctor') {
    redirect('/doctor/login')
  }

  const settings = await getSettings()
  const serviceLabels = JSON.parse(settings.service_labels) as Record<string, string>
  const issueLabels = JSON.parse(settings.issue_labels) as Record<string, string>

  return (
    <LabelsProvider serviceLabels={serviceLabels} issueLabels={issueLabels} outreachExpiryMinutes={settings.outreach_expiry_minutes}>
    <div className="flex h-dvh overflow-hidden bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Sidebar — desktop only */}
      <aside className="hidden w-60 shrink-0 flex-col md:flex" style={{ background: 'linear-gradient(180deg, #0f172a 0%, #111827 100%)' }}>
        <div className="flex h-16 items-center gap-3 px-4 border-b border-slate-700/60">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-900/40">
            <svg aria-hidden="true" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-tight">UPIC Dental</p>
            <p className="text-[10px] font-medium text-indigo-400 tracking-wide">Doctor Portal</p>
          </div>
        </div>
        <DoctorNav userName={session.user.name ?? session.user.email ?? 'Doctor'} />
      </aside>

      {/* Main */}
      <main className="flex flex-1 flex-col overflow-y-auto pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
        {children}
      </main>

      {/* Bottom nav — mobile only */}
      <BottomNav items={DOCTOR_NAV_ITEMS} signOutCallbackUrl="/doctor/login" />
    </div>
    </LabelsProvider>
  )
}
