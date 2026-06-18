import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import CaseQueue from './CaseQueue'

export const metadata: Metadata = { title: 'Case Queue' }

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) redirect('/admin/login')

  return (
    <div className="flex-1 overflow-y-auto">
      <CaseQueue />
    </div>
  )
}
