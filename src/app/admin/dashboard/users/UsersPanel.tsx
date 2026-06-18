'use client'

import { useEffect, useRef, useState } from 'react'

type UserRole = 'ops' | 'provider' | 'patient'

interface ProviderOption {
  id: string
  practiceName: string
  dentistFirst: string
  dentistLast: string
}

interface OpsUser {
  id: string
  email: string
  name: string
  role: UserRole
  active: boolean
  createdAt: string
  provider: ProviderOption | null
}

interface FormState {
  role: UserRole
  email: string
  name: string
  password: string
  providerId: string
}

const EMPTY_FORM: FormState = { role: 'ops', email: '', name: '', password: '', providerId: '' }

const ROLE_LABELS: Record<UserRole, string> = { ops: 'Ops', provider: 'Provider', patient: 'Patient' }

const ROLE_COLORS: Record<UserRole, string> = {
  ops:      'bg-violet-50 text-violet-700 ring-violet-200',
  provider: 'bg-sky-50 text-sky-700 ring-sky-200',
  patient:  'bg-slate-100 text-slate-600 ring-slate-200',
}

export default function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<OpsUser[]>([])
  const [providers, setProviders] = useState<ProviderOption[]>([])
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all')
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string[]>>>({})
  const [success, setSuccess] = useState<string | null>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  async function loadUsers() {
    setLoading(true)
    try {
      const res = await fetch('/api/dashboard/users')
      if (res.ok) setUsers(await res.json())
    } finally {
      setLoading(false)
    }
  }

  async function loadProviders() {
    try {
      const res = await fetch('/api/dashboard/providers')
      if (res.ok) {
        const data = await res.json()
        // API returns snake_case; map to camelCase for the dropdown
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
      // non-fatal — provider dropdown will be empty
    }
  }

  useEffect(() => {
    void loadUsers()
    void loadProviders()
  }, [])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setSuccess(null)
    setSubmitting(true)

    try {
      const payload: Record<string, string> = {
        role: form.role,
        email: form.email,
        name: form.name,
        password: form.password,
      }
      if (form.role === 'provider') payload.providerId = form.providerId

      const res = await fetch('/api/dashboard/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 422 && typeof data.error === 'object') {
          setFieldErrors(data.error as Partial<Record<keyof FormState, string[]>>)
        } else {
          setError(typeof data.error === 'string' ? data.error : 'Failed to create user')
        }
        return
      }

      setUsers(prev => [...prev, data as OpsUser])
      setForm(EMPTY_FORM)
      setSuccess(`Account created for ${(data as OpsUser).name}`)
      emailRef.current?.focus()
    } catch {
      setError('Network error — please try again')
    } finally {
      setSubmitting(false)
    }
  }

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

  function fieldError(field: keyof FormState): string | undefined {
    return fieldErrors[field]?.[0]
  }

  const filtered = roleFilter === 'all' ? users : users.filter(u => u.role === roleFilter)

  const counts: Record<UserRole | 'all', number> = {
    all: users.length,
    ops: users.filter(u => u.role === 'ops').length,
    provider: users.filter(u => u.role === 'provider').length,
    patient: users.filter(u => u.role === 'patient').length,
  }

  return (
    <div className="space-y-6">

      {/* Status banner */}
      {(error || success) && (
        <div
          role="alert"
          aria-live="polite"
          className={`rounded-xl px-4 py-3 text-sm font-medium ${
            error
              ? 'bg-red-50 text-red-700 ring-1 ring-red-200'
              : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
          }`}
        >
          {error ?? success}
        </div>
      )}

      {/* Create user form */}
      <section
        aria-labelledby="create-user-heading"
        className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80 overflow-hidden"
      >
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 id="create-user-heading" className="text-base font-semibold text-slate-800">
            Create account
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">Create ops, provider, or patient accounts.</p>
        </div>

        <form onSubmit={handleCreate} noValidate className="px-5 py-5">
          <div className="grid gap-4 sm:grid-cols-2">

            {/* Role selector */}
            <div className="sm:col-span-2">
              <fieldset>
                <legend className="block text-sm font-medium text-slate-700 mb-2">Role</legend>
                <div className="flex gap-2 flex-wrap">
                  {(['ops', 'provider', 'patient'] as UserRole[]).map(r => (
                    <label
                      key={r}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                        form.role === r
                          ? 'border-teal-400 bg-teal-50 text-teal-800 ring-2 ring-teal-400/30'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="user-role"
                        value={r}
                        checked={form.role === r}
                        onChange={() => setForm(p => ({ ...p, role: r, providerId: '' }))}
                        className="sr-only"
                      />
                      {ROLE_LABELS[r]}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div>
              <label htmlFor="user-name" className="block text-sm font-medium text-slate-700 mb-1">
                Full name
              </label>
              <input
                id="user-name"
                type="text"
                autoComplete="name"
                value={form.name}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                aria-describedby={fieldError('name') ? 'user-name-error' : undefined}
                aria-invalid={!!fieldError('name')}
                required
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 placeholder-slate-400 transition focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/30"
                placeholder="Jane Smith"
              />
              {fieldError('name') && (
                <p id="user-name-error" className="mt-1 text-xs text-red-600">{fieldError('name')}</p>
              )}
            </div>

            <div>
              <label htmlFor="user-email" className="block text-sm font-medium text-slate-700 mb-1">
                Email address
              </label>
              <input
                id="user-email"
                ref={emailRef}
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                aria-describedby={fieldError('email') ? 'user-email-error' : undefined}
                aria-invalid={!!fieldError('email')}
                required
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 placeholder-slate-400 transition focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/30"
                placeholder="jane@clinic.com"
              />
              {fieldError('email') && (
                <p id="user-email-error" className="mt-1 text-xs text-red-600">{fieldError('email')}</p>
              )}
            </div>

            <div className={form.role === 'provider' ? '' : 'sm:col-span-2'}>
              <label htmlFor="user-password" className="block text-sm font-medium text-slate-700 mb-1">
                Temporary password
              </label>
              <input
                id="user-password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                aria-describedby={fieldError('password') ? 'user-password-error' : 'user-password-hint'}
                aria-invalid={!!fieldError('password')}
                required
                minLength={8}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 placeholder-slate-400 transition focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/30"
                placeholder="Min. 8 characters"
              />
              <p id="user-password-hint" className="mt-1 text-xs text-slate-500">
                Share securely — user should change this after first login.
              </p>
              {fieldError('password') && (
                <p id="user-password-error" className="mt-1 text-xs text-red-600">{fieldError('password')}</p>
              )}
            </div>

            {/* Provider link — shown only for provider role */}
            {form.role === 'provider' && (
              <div>
                <label htmlFor="user-provider" className="block text-sm font-medium text-slate-700 mb-1">
                  Linked provider
                </label>
                <select
                  id="user-provider"
                  value={form.providerId}
                  onChange={e => setForm(p => ({ ...p, providerId: e.target.value }))}
                  aria-describedby={fieldError('providerId') ? 'user-provider-error' : undefined}
                  aria-invalid={!!fieldError('providerId')}
                  required
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 transition focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/30"
                >
                  <option value="">Select a provider…</option>
                  {providers.map(p => (
                    <option key={p.id} value={p.id}>
                      Dr. {p.dentistFirst} {p.dentistLast} — {p.practiceName}
                    </option>
                  ))}
                </select>
                {fieldError('providerId') && (
                  <p id="user-provider-error" className="mt-1 text-xs text-red-600">{fieldError('providerId')}</p>
                )}
              </div>
            )}

          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-teal-400 hover:to-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
                  Creating…
                </>
              ) : 'Create account'}
            </button>
          </div>
        </form>
      </section>

      {/* User list */}
      <section aria-labelledby="users-list-heading" className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 id="users-list-heading" className="text-base font-semibold text-slate-800">
            All accounts
          </h2>

          {/* Role filter tabs */}
          <div className="flex gap-1" role="tablist" aria-label="Filter by role">
            {(['all', 'ops', 'provider', 'patient'] as const).map(r => (
              <button
                key={r}
                role="tab"
                aria-selected={roleFilter === r}
                onClick={() => setRoleFilter(r)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  roleFilter === r
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                {r === 'all' ? 'All' : ROLE_LABELS[r]}
                <span className="ml-1.5 tabular-nums opacity-60">{counts[r]}</span>
              </button>
            ))}
          </div>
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
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ${ROLE_COLORS[user.role]}`}>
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
                        <span className="ml-1 text-slate-400">
                          · {user.provider.practiceName}
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggle(user)}
                    disabled={toggling === user.id || isCurrentUser}
                    aria-label={`${user.active ? 'Deactivate' : 'Reactivate'} ${user.name}`}
                    title={isCurrentUser ? 'Cannot deactivate your own account' : undefined}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                      user.active
                        ? 'bg-red-50 text-red-600 hover:bg-red-100 ring-1 ring-red-200'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 ring-1 ring-emerald-200'
                    }`}
                  >
                    {toggling === user.id ? '…' : user.active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
