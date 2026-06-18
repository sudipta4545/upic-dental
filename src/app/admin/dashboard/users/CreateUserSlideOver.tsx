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

interface Props {
  providers: ProviderOption[]
  onClose: () => void
  onCreated: (user: OpsUser) => void
}

export default function CreateUserSlideOver({ providers, onClose, onCreated }: Props) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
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

      onCreated(data as OpsUser)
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Create account">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />

      {/* Panel */}
      <div className="relative flex w-full max-w-lg flex-col shadow-2xl overflow-hidden" style={{ background: '#f8fafc' }}>

        {/* Gradient header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-5 pt-5 pb-10 shrink-0">
          <div className="absolute -top-6 -right-6 h-32 w-32 rounded-full bg-white/10 blur-xl" aria-hidden="true" />

          <div className="flex items-start justify-between gap-3 relative">
            <div>
              <p className="text-slate-300 text-[10px] font-bold uppercase tracking-widest mb-1">User Management</p>
              <p className="text-xl font-bold text-white">Create account</p>
              <p className="mt-1 text-slate-400 text-sm">Add a new ops, provider, or patient user.</p>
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
        <form id="create-user-form" onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto -mt-6">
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

            {/* Name + Email */}
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Account info</p>

              <div>
                <label htmlFor="cu-name" className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
                <input
                  id="cu-name"
                  ref={nameRef}
                  type="text"
                  autoComplete="name"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  aria-describedby={fieldError('name') ? 'cu-name-error' : undefined}
                  aria-invalid={!!fieldError('name')}
                  required
                  placeholder="Jane Smith"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 transition focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                />
                {fieldError('name') && (
                  <p id="cu-name-error" className="mt-1 text-xs text-red-600">{fieldError('name')}</p>
                )}
              </div>

              <div>
                <label htmlFor="cu-email" className="block text-sm font-medium text-slate-700 mb-1">Email address</label>
                <input
                  id="cu-email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  aria-describedby={fieldError('email') ? 'cu-email-error' : undefined}
                  aria-invalid={!!fieldError('email')}
                  required
                  placeholder="jane@clinic.com"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 transition focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                />
                {fieldError('email') && (
                  <p id="cu-email-error" className="mt-1 text-xs text-red-600">{fieldError('email')}</p>
                )}
              </div>

              <div>
                <label htmlFor="cu-password" className="block text-sm font-medium text-slate-700 mb-1">Temporary password</label>
                <input
                  id="cu-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                  aria-describedby={fieldError('password') ? 'cu-password-error' : 'cu-password-hint'}
                  aria-invalid={!!fieldError('password')}
                  required
                  minLength={8}
                  placeholder="Min. 8 characters"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 transition focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                />
                <p id="cu-password-hint" className="mt-1 text-xs text-gray-400">
                  Share securely — user should change this after first login.
                </p>
                {fieldError('password') && (
                  <p id="cu-password-error" className="mt-1 text-xs text-red-600">{fieldError('password')}</p>
                )}
              </div>
            </div>

            {/* Provider link */}
            {form.role === 'provider' && (
              <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Linked provider</p>
                <select
                  id="cu-provider"
                  value={form.providerId}
                  onChange={e => setForm(p => ({ ...p, providerId: e.target.value }))}
                  aria-describedby={fieldError('providerId') ? 'cu-provider-error' : undefined}
                  aria-invalid={!!fieldError('providerId')}
                  required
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
                  <p id="cu-provider-error" className="mt-1 text-xs text-red-600">{fieldError('providerId')}</p>
                )}
              </div>
            )}

          </div>
        </form>

        {/* Action bar */}
        <div className="shrink-0 border-t border-gray-100 bg-white px-4 py-3 flex gap-2.5">
          <button
            type="submit"
            form="create-user-form"
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-teal-400 hover:to-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
                Creating…
              </>
            ) : 'Create account'}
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
