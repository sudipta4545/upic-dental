'use client'

import { useState, useId, type FormEvent } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function PatientLoginPage() {
  const router = useRouter()
  const uid = useId()

  const [email, setEmail]         = useState('')
  const [password, setPassword]   = useState('')
  const [error, setError]         = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const result = await signIn('patient', {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      })
      if (result?.error) {
        setError('Invalid email or password.')
        document.getElementById(`${uid}-email`)?.focus()
      } else {
        router.push('/patient/cases')
        router.refresh()
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 px-4">
      <div className="w-full max-w-sm">

        <div className="mb-8 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg mb-3">
            <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Patient Portal</h1>
          <p className="mt-1 text-sm text-gray-500">Sign in to track your dental cases</p>
        </div>

        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl px-6 py-8">
          {error && (
            <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-4">
              <label htmlFor={`${uid}-email`} className="block text-sm font-medium text-slate-700 mb-1.5">
                Email address
              </label>
              <input
                id={`${uid}-email`} type="email" autoComplete="email" required
                value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting}
                placeholder="you@example.com"
                className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60 transition-colors"
              />
            </div>
            <div className="mb-6">
              <label htmlFor={`${uid}-password`} className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id={`${uid}-password`} type="password" autoComplete="current-password" required
                value={password} onChange={(e) => setPassword(e.target.value)} disabled={submitting}
                className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60 transition-colors"
              />
            </div>
            <button
              type="submit" disabled={submitting || !email || !password}
              className="w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 py-2.5 text-sm font-semibold text-white shadow-sm transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-sm text-gray-600">
          Don&apos;t have an account?{' '}
          <Link href="/patient/register" className="font-semibold text-teal-600 hover:text-teal-700">
            Create one
          </Link>
        </p>
        <p className="mt-2 text-center text-sm text-gray-600">
          Need emergency dental care?{' '}
          <Link href="/intake" className="font-semibold text-teal-600 hover:text-teal-700">
            Submit a case
          </Link>
        </p>
      </div>
    </main>
  )
}
