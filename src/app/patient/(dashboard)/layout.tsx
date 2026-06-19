import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import Link from 'next/link'
import PatientSignOut from './PatientSignOut'

export const metadata: Metadata = {
  title: { default: 'My Cases', template: '%s | UPIC Patient Portal' },
  robots: { index: false, follow: false },
}

export default async function PatientLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'patient') {
    redirect('/patient/login')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Top nav */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-white/60 shadow-sm">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 flex items-center justify-between h-14">
          <Link href="/patient/cases" className="flex items-center gap-2.5 no-underline">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 shadow-md">
              <svg className="h-4 w-4 fill-white" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-4-4 1.41-1.41L11 14.17l6.59-6.59L19 9l-8 8z" />
              </svg>
            </div>
            <span className="text-sm font-bold text-gray-900">UPIC Patient Portal</span>
          </Link>
          <div className="flex items-center gap-4">
            <span className="hidden sm:block text-xs text-gray-500">{session.user.name}</span>
            <PatientSignOut />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  )
}
