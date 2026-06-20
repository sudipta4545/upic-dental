'use client'

import { useEffect, useState } from 'react'
import CreateUserSlideOver from './CreateUserSlideOver'
import EditUserSlideOver from './EditUserSlideOver'

type UserRole = 'ops' | 'provider' | 'patient' | 'doctor'

interface ProviderOption {
  id: string
  practiceName: string
  dentistFirst: string
  dentistLast: string
}

interface DoctorOption {
  id: string
  first_name: string
  last_name: string
  practice_name: string
}

interface OpsUser {
  id: string
  email: string
  name: string
  role: UserRole
  active: boolean
  createdAt: string
  provider: ProviderOption | null
  doctor: { id: string; firstName: string; lastName: string; provider: { practiceName: string } | null } | null
}

const ROLE_LABELS: Record<UserRole, string> = { ops: 'Ops', provider: 'Provider', patient: 'Patient', doctor: 'Doctor' }

const ROLE_COLORS: Record<UserRole, string> = {
  ops:      'bg-violet-500 text-white border border-violet-400',
  provider: 'bg-sky-500 text-white border border-sky-400',
  patient:  'bg-slate-400 text-white border border-slate-300',
  doctor:   'bg-indigo-500 text-white border border-indigo-400',
}

export default function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<OpsUser[]>([])
  const [providers, setProviders] = useState<ProviderOption[]>([])
  const [doctors, setDoctors] = useState<DoctorOption[]>([])
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all')
  const [toggling, setToggling] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editUser, setEditUser] = useState<OpsUser | null>(null)

  async function loadUsers() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/dashboard/users')
      if (res.ok) {
        setUsers(await res.json())
      } else {
        const d = await res.json().catch(() => ({}))
        setError(typeof d.error === 'string' ? d.error : `Failed to load users (${res.status})`)
      }
    } catch {
      setError('Network error — could not load users')
    } finally {
      setLoading(false)
    }
  }

  async function loadProviders() {
    try {
      const res = await fetch('/api/dashboard/providers')
      if (res.ok) {
        const data = await res.json()
        const raw = (data.providers ?? data) as Array<{
          id: string
          practice_name: string
          dentist_first: string
          dentist_last: string
        }>
        setProviders(raw.map(p => ({
          id: p.id,
          practiceName: p.practice_name,
          dentistFirst: p.dentist_first,
          dentistLast: p.dentist_last,
        })))
      }
    } catch {
      // non-fatal
    }
  }

  async function loadDoctors() {
    try {
      const res = await fetch('/api/dashboard/doctors')
      if (res.ok) setDoctors(await res.json())
    } catch {
      // non-fatal
    }
  }

  useEffect(() => {
    void loadUsers()
    void loadProviders()
    void loadDoctors()
  }, [])

  async function handleToggle(user: OpsUser) {
    setToggling(user.id)
    setError(null)
    setSuccess(null)

    try {
      const res = await fetch(`/api/dashboard/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !user.active }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Failed to update user')
        return
      }

      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, active: (data as OpsUser).active } : u))
      setSuccess(`${(data as OpsUser).name} is now ${(data as OpsUser).active ? 'active' : 'deactivated'}`)
    } catch {
      setError('Network error — please try again')
    } finally {
      setToggling(null)
    }
  }

  function handleCreated(user: OpsUser) {
    setUsers(prev => [...prev, user])
    setSuccess(`Account created for ${user.name}`)
  }

  function handleUpdated(user: OpsUser) {
    setUsers(prev => prev.map(u => u.id === user.id ? user : u))
    setSuccess(`${user.name} updated successfully`)
  }

  const filtered = roleFilter === 'all' ? users : users.filter(u => u.role === roleFilter)

  const counts: Record<UserRole | 'all', number> = {
    all:      users.length,
    ops:      users.filter(u => u.role === 'ops').length,
    provider: users.filter(u => u.role === 'provider').length,
    patient:  users.filter(u => u.role === 'patient').length,
    doctor:   users.filter(u => u.role === 'doctor').length,
  }

  return (
    <>
      {/* Status banner */}
      {(error || success) && (
        <div
          role="alert"
          aria-live="polite"
          className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${
            error
              ? 'bg-red-50 text-red-700 ring-1 ring-red-200'
              : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
          }`}
        >
          {error ?? success}
        </div>
      )}

      {/* User list */}
      <section aria-labelledby="users-list-heading" className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 id="users-list-heading" className="text-base font-semibold text-slate-800">
              All accounts
            </h2>

            {/* Role filter pills */}
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by role">
              {(['all', 'ops', 'provider', 'doctor', 'patient'] as const).map(r => (
                <button
                  key={r}
                  role="tab"
                  aria-selected={roleFilter === r}
                  onClick={() => setRoleFilter(r)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
                    roleFilter === r
                      ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-800 border border-slate-200'
                  }`}
                >
                  {r === 'all' ? 'All' : ROLE_LABELS[r]}
                  <span className="ml-1.5 tabular-nums opacity-70">{counts[r]}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => { setError(null); setSuccess(null); setShowCreate(true) }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-teal-400 hover:to-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Create account
          </button>
        </div>

        {loading ? (
          <div className="space-y-3 px-5 py-5" aria-label="Loading users">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="h-9 w-9 rounded-full bg-slate-100" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-32 rounded bg-slate-100" />
                  <div className="h-3 w-48 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">No accounts found.</p>
        ) : (
          <ul role="list" className="divide-y divide-slate-100">
            {filtered.map(user => {
              const isCurrentUser = user.id === currentUserId
              const initials = user.name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)
              return (
                <li key={user.id} className="flex items-center gap-3 px-5 py-3.5">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                    user.active
                      ? 'bg-gradient-to-br from-teal-500 to-emerald-600'
                      : 'bg-slate-300'
                  }`}>
                    {initials}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-slate-800 truncate">{user.name}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide shadow-sm ${ROLE_COLORS[user.role]}`}>
                        {ROLE_LABELS[user.role]}
                      </span>
                      {isCurrentUser && (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal-600 ring-1 ring-teal-200">
                          you
                        </span>
                      )}
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ${
                        user.active
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                          : 'bg-slate-100 text-slate-500 ring-slate-200'
                      }`}>
                        {user.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {user.email}
                      {user.provider && (
                        <span className="ml-1 text-slate-400">· {user.provider.practiceName}</span>
                      )}
                      {user.doctor && (
                        <span className="ml-1 text-slate-400">
                          · Dr. {user.doctor.firstName} {user.doctor.lastName}
                          {user.doctor.provider && ` — ${user.doctor.provider.practiceName}`}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setError(null); setSuccess(null); setEditUser(user) }}
                      aria-label={`Edit ${user.name}`}
                      className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 ring-1 ring-slate-200 transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(user)}
                      disabled={toggling === user.id || isCurrentUser}
                      aria-label={`${user.active ? 'Deactivate' : 'Reactivate'} ${user.name}`}
                      title={isCurrentUser ? 'Cannot deactivate your own account' : undefined}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                        user.active
                          ? 'bg-red-50 text-red-600 hover:bg-red-100 ring-1 ring-red-200'
                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 ring-1 ring-emerald-200'
                      }`}
                    >
                      {toggling === user.id ? '…' : user.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {showCreate && (
        <CreateUserSlideOver
          providers={providers}
          doctors={doctors}
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}

      {editUser && (
        <EditUserSlideOver
          user={editUser}
          providers={providers}
          doctors={doctors}
          onClose={() => setEditUser(null)}
          onUpdated={handleUpdated}
        />
      )}
    </>
  )
}
