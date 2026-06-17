import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import ProviderPanel from './ProviderPanel'

export const metadata: Metadata = { title: 'Providers' }

export const revalidate = 30

export default async function ProvidersPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center justify-between border-b border-white/50 bg-white/70 backdrop-blur-sm px-6 py-4 shrink-0">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-gray-900">Provider Directory</h1>
          <p className="text-xs sm:text-sm text-gray-500">Manage providers and monitor availability</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <ProviderPanel />
      </div>
    </div>
  )
}
