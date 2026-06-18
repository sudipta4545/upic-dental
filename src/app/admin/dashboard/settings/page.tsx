import type { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import UsersPanel from './UsersPanel'

export const metadata: Metadata = { title: 'Settings' }

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') redirect('/admin/login')

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/4 h-28 w-28 rounded-full bg-teal-500/10 blur-xl" aria-hidden="true" />
        <div className="relative">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Ops Dashboard</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Settings</h1>
          <p className="mt-1 text-slate-300 text-sm">Manage ops accounts</p>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12">
        <UsersPanel currentUserId={session.user.id} />
      </div>
    </div>
  )
}
