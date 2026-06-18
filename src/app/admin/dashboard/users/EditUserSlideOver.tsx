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
  name: string
  email: string
  role: UserRole
  providerId: string
  password: string
}

const ROLE_LABELS: Record<UserRole, string> = { ops: 'Ops', provider: 'Provider', patient: 'Patient' }

interface Props {
  user: OpsUser
  providers: ProviderOption[]
  onClose: () => void
  onUpdated: (user: OpsUser) => void
}

export default function EditUserSlideOver({ user, providers, onClose, onUpdated }: Props) {
  const [form, setForm] = useState<FormState>({
    name: user.name,
    email: user.email,
    role: user.role,
    providerId: user.provider?.id ?? '',
    password: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string[]>>>({})
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    nameRef.current?.focus()
    function handleKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setSubmitting(true)

    try {
      const payload: Record<string, string | null> = {
        name: form.name,
        email: form.email,
        role: form.role,
        providerId: form.role === 'provider' ? form.providerId || null : null,
      }
      if (form.password) payload.password = form.password

      const res = await fetch(`/api/dashboard/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 422 && typeof data.error === 'object') {
          setFieldErrors(data.error as Partial<Record<keyof FormState, string[]>>)
        } else {
          setError(typeof data.error === 'string' ? data.error : 'Failed to update user')
        }
        return
      }

      onUpdated(data as OpsUser)
      onClose()
    } catch {
      setError('Network error — please try again')
    } finally {
      setSubmitting(false)
    }
  }

  function fieldError(field: keyof FormState): string | undefined {
    return fieldErrors[field]?.[0]
  }

  const initials = user.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Edit account">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />

      {/* Panel */}
      <div className="relative flex w-full max-w-lg flex-col shadow-2xl overflow-hidden" style={{ background: '#f8fafc' }}>

        {/* Gradient header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-5 pt-5 pb-10 shrink-0">
          <div className="absolute -top-6 -right-6 h-32 w-32 rounded-full bg-white/10 blur-xl" aria-hidden="true" />

          <div className="flex items-start justify-between gap-3 relative">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 text-sm font-bold text-white">
                {initials}
              </div>
              <div>
                <p className="text-slate-300 text-[10px] font-bold uppercase tracking-widest mb-0.5">Edit account</p>
                <p className="text-lg font-bold text-white leading-tight">{user.name}</p>
                <p className="text-slate-400 text-xs">{user.email}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white hover:bg-white/30 transition"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Body */}
        <form id="edit-user-form" onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto -mt-6">
          <div className="space-y-4 px-4 pt-4 pb-6">

            {error && (
              <div role="alert" aria-live="polite" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Role */}
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4">
              <fieldset>
                <legend className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Role</legend>
                <div className="flex gap-2">
                  {(['ops', 'provider', 'patient'] as UserRole[]).map(r => (
                    <label
                      key={r}
                      className={`flex flex-1 cursor-pointer items-center justify-center rounded-xl border py-2.5 text-sm font-semibold transition ${
                        form.role === r
                          ? 'border-teal-400 bg-teal-50 text-teal-800 ring-2 ring-teal-400/30'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-user-role"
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

            {/* Name + Email */}
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Account info</p>

              <div>
                <label htmlFor="eu-name" className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
                <input
                  id="eu-name"
                  ref={nameRef}
                  type="text"
                  autoComplete="name"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  aria-describedby={fieldError('name') ? 'eu-name-error' : undefined}
                  aria-invalid={!!fieldError('name')}
                  required
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 transition focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                />
                {fieldError('name') && (
                  <p id="eu-name-error" className="mt-1 text-xs text-red-600">{fieldError('name')}</p>
                )}
              </div>

              <div>
                <label htmlFor="eu-email" className="block text-sm font-medium text-slate-700 mb-1">Email address</label>
                <input
                  id="eu-email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  aria-describedby={fieldError('email') ? 'eu-email-error' : undefined}
                  aria-invalid={!!fieldError('email')}
                  required
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 transition focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                />
                {fieldError('email') && (
                  <p id="eu-email-error" className="mt-1 text-xs text-red-600">{fieldError('email')}</p>
                )}
              </div>
            </div>

            {/* Provider link */}
            {form.role === 'provider' && (
              <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Linked provider</p>
                <select
                  id="eu-provider"
                  value={form.providerId}
                  onChange={e => setForm(p => ({ ...p, providerId: e.target.value }))}
                  aria-describedby={fieldError('providerId') ? 'eu-provider-error' : undefined}
                  aria-invalid={!!fieldError('providerId')}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 transition focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                >
                  <option value="">Select a provider…</option>
                  {providers.map(p => (
                    <option key={p.id} value={p.id}>
                      Dr. {p.dentistFirst} {p.dentistLast} — {p.practiceName}
                    </option>
                  ))}
                </select>
                {fieldError('providerId') && (
                  <p id="eu-provider-error" className="mt-1 text-xs text-red-600">{fieldError('providerId')}</p>
                )}
              </div>
            )}

            {/* Password reset */}
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Reset password</p>
              <div>
                <label htmlFor="eu-password" className="block text-sm font-medium text-slate-700 mb-1">New password</label>
                <input
                  id="eu-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                  aria-describedby={fieldError('password') ? 'eu-password-error' : 'eu-password-hint'}
                  aria-invalid={!!fieldError('password')}
                  minLength={8}
                  placeholder="Leave blank to keep current"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 transition focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                />
                <p id="eu-password-hint" className="mt-1 text-xs text-gray-400">
                  Min. 8 characters. Leave blank to keep the current password.
                </p>
                {fieldError('password') && (
                  <p id="eu-password-error" className="mt-1 text-xs text-red-600">{fieldError('password')}</p>
                )}
              </div>
            </div>

          </div>
        </form>

        {/* Action bar */}
        <div className="shrink-0 border-t border-gray-100 bg-white px-4 py-3 flex gap-2.5">
          <button
            type="submit"
            form="edit-user-form"
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-teal-400 hover:to-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
                Saving…
              </>
            ) : 'Save changes'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
