'use client'

import { useState, useId, type FormEvent } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Input } from '@/components/ui/Input'

export default function DoctorLoginPage() {
  const router = useRouter()
  const uid = useId()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const result = await signIn('doctor', {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      })

      if (result?.error) {
        setError('Invalid email or password.')
        document.getElementById(`${uid}-email`)?.focus()
      } else {
        router.push('/doctor')
        router.refresh()
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="inline-flex w-12 h-12 items-center justify-center bg-gradient-to-br from-indigo-500 to-violet-600 rounded-2xl shadow-lg mb-3">
            <svg aria-hidden="true" className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">Doctor Portal</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-600">Sign in to view your assigned cases</p>
        </div>

        <div className="bg-white/80 backdrop-blur-sm border border-white/50 rounded-2xl shadow-xl px-6 py-8">
          {error && (
            <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          <form onSubmit={handleSubmit} noValidate aria-label="Doctor sign-in">
            <div className="mb-4">
              <label htmlFor={`${uid}-email`} className="block text-sm font-medium text-slate-700">Email address</label>
              <Input id={`${uid}-email`} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={isSubmitting} placeholder="dr.smith@practice.com" className="mt-1" />
            </div>

            <div className="mb-6">
              <label htmlFor={`${uid}-password`} className="block text-sm font-medium text-slate-700">Password</label>
              <Input id={`${uid}-password`} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} disabled={isSubmitting} className="mt-1" />
            </div>

            <button type="submit" disabled={isSubmitting || !email || !password} aria-busy={isSubmitting} className="w-full bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 text-white shadow-sm transition-all duration-200 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60">
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-gray-600">
          Practice admin? <a href="/provider/login" className="text-indigo-600 hover:underline">Provider portal</a>
        </p>
      </div>
    </main>
  )
}
