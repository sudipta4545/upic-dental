import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import type { Metadata } from 'next'
import ProviderHome from './ProviderHome'

export const metadata: Metadata = { title: 'Overview' }

export default async function ProviderDashboardPage() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider') redirect('/provider/login')

  return (
    <div className="flex-1 overflow-y-auto">
      <ProviderHome />
    </div>
  )
}
