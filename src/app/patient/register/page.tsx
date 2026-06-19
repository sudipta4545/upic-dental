'use client'

import { useState, useId, type FormEvent } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function PatientRegisterPage() {
  const router = useRouter()
  const uid = useId()

  const [form, setForm]           = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError]         = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (form.password !== form.confirm) {
      setError('Passwords do not match.')
      return
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/patient/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, email: form.email, password: form.password }),
      })
      if (!res.ok) {
        const data = (await res.json()) as { error?: string }
        setError(data.error === 'email_taken' ? 'An account with this email already exists.' : 'Registration failed. Please try again.')
        return
      }
      // Auto sign-in after registration
      await signIn('patient', { email: form.email.trim().toLowerCase(), password: form.password, redirect: false })
      router.push('/patient/cases')
      router.refresh()
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const f = (field: keyof typeof form) => ({
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((p) => ({ ...p, [field]: e.target.value })),
    disabled: submitting,
  })

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 px-4 py-12">
      <div className="w-full max-w-sm">

        <div className="mb-8 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg mb-3">
            <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Create Account</h1>
          <p className="mt-1 text-sm text-gray-500">Track your cases and get updates</p>
        </div>

        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl px-6 py-8">
          {error && (
            <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor={`${uid}-name`} className="block text-sm font-medium text-slate-700 mb-1.5">Full name</label>
              <input id={`${uid}-name`} type="text" autoComplete="name" required placeholder="Jane Smith"
                {...f('name')}
                className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60 transition-colors" />
            </div>
            <div>
              <label htmlFor={`${uid}-email`} className="block text-sm font-medium text-slate-700 mb-1.5">Email address</label>
              <input id={`${uid}-email`} type="email" autoComplete="email" required placeholder="you@example.com"
                {...f('email')}
                className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60 transition-colors" />
              <p className="mt-1 text-xs text-gray-500">Use the same email as your intake form to link existing cases.</p>
            </div>
            <div>
              <label htmlFor={`${uid}-password`} className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
              <input id={`${uid}-password`} type="password" autoComplete="new-password" required
                {...f('password')}
                className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60 transition-colors" />
            </div>
            <div>
              <label htmlFor={`${uid}-confirm`} className="block text-sm font-medium text-slate-700 mb-1.5">Confirm password</label>
              <input id={`${uid}-confirm`} type="password" autoComplete="new-password" required
                {...f('confirm')}
                className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60 transition-colors" />
            </div>
            <button
              type="submit"
              disabled={submitting || !form.name || !form.email || !form.password || !form.confirm}
              className="w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 py-2.5 text-sm font-semibold text-white shadow-sm transition-all disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {submitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-sm text-gray-600">
          Already have an account?{' '}
          <Link href="/patient/login" className="font-semibold text-teal-600 hover:text-teal-700">Sign in</Link>
        </p>
      </div>
    </main>
  )
}
