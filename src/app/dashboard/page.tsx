import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import CaseQueue from './CaseQueue'

export const metadata: Metadata = { title: 'Case Queue' }

// Revalidate every 30 s so tab-switched server renders stay fresh
export const revalidate = 30

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 shrink-0">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Case Queue</h1>
          <p className="text-xs text-slate-500">Real-time emergency dental cases</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <CaseQueue />
      </div>
    </div>
  )
}
