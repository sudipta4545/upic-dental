import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import ProviderHome from './ProviderHome'

export const metadata: Metadata = { title: 'Overview' }

export default async function ProviderDashboardPage() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider') redirect('/provider/login')

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center border-b border-white/50 bg-white/70 backdrop-blur-sm px-6 py-4 shrink-0">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-gray-900">Provider Dashboard</h1>
          <p className="text-xs sm:text-sm text-gray-500">Manage your availability and view incoming cases</p>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <ProviderHome />
      </div>
    </div>
  )
}
