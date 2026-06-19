'use client'

import Link from 'next/link'
import { useState, useEffect, useCallback } from 'react'
import s from './landing.module.css'
import Select from '@/components/ui/Select'

export interface LandingProvider {
  id: string
  practiceName: string
  dentistFirst: string
  dentistLast: string
  addressCity: string
  addressState: string
  emergencyServices: string[]
  available: boolean
}

function initials(practiceName: string): string {
  const words = practiceName.trim().split(/\s+/)
  return words.length >= 2
    ? (words[0][0] + words[1][0]).toUpperCase()
    : practiceName.slice(0, 2).toUpperCase()
}

export default function LandingClient({
  providers,
  serviceLabels,
}: {
  providers: LandingProvider[]
  serviceLabels: Record<string, string>
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' })
  const [honeypot, setHoneypot] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formStatus, setFormStatus] = useState<'idle' | 'success' | 'error' | 'captcha_failed'>('idle')
  const [captcha, setCaptcha] = useState<{ token: string; question: string } | null>(null)
  const [captchaAnswer, setCaptchaAnswer] = useState('')
  const [mounted, setMounted] = useState(false)

  const loadCaptcha = useCallback(() => {
    setCaptchaAnswer('')
    fetch('/api/captcha')
      .then((r) => r.json() as Promise<{ token: string; question: string }>)
      .then(setCaptcha)
      .catch(() => null)
  }, [])

  useEffect(() => {
    setMounted(true)
    loadCaptcha()
  }, [loadCaptcha])

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name || !form.email || !form.subject || !form.message) return
    setSubmitting(true)
    setFormStatus('idle')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          _hp: honeypot,
          captchaToken:  captcha?.token ?? '',
          captchaAnswer: captchaAnswer,
        }),
      })
      if (res.ok) {
        setFormStatus('success')
        setForm({ name: '', email: '', phone: '', subject: '', message: '' })
        loadCaptcha()
      } else {
        const data = (await res.json()) as { error?: string }
        setFormStatus(data.error === 'captcha_failed' ? 'captcha_failed' : 'error')
        loadCaptcha()
      }
    } catch {
      setFormStatus('error')
      loadCaptcha()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 font-sans">

      {/* ── NAV ──────────────────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-white/60 shadow-sm">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-md">
              <svg className="h-5 w-5 fill-white" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-4-4 1.41-1.41L11 14.17l6.59-6.59L19 9l-8 8z" />
              </svg>
            </div>
            <span className="text-lg font-bold tracking-tight text-gray-900">
              UPI<span className="text-teal-600">C</span>
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-7">
            <a href="#how-it-works" className="text-sm font-medium text-slate-600 hover:text-teal-600 transition-colors">How It Works</a>
            <a href="#providers"     className="text-sm font-medium text-slate-600 hover:text-teal-600 transition-colors">Providers</a>
            <a href="#for-providers" className="text-sm font-medium text-slate-600 hover:text-teal-600 transition-colors">For Dentists</a>
            <a href="#contact"       className="text-sm font-medium text-slate-600 hover:text-teal-600 transition-colors">Contact</a>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <Link href="/provider/login" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-all">
              Provider Login
            </Link>
            <Link href="/intake" className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all">
              Get Care Now
            </Link>
          </div>

          <button
            className="md:hidden flex flex-col gap-[5px] p-1.5 bg-transparent border-none cursor-pointer"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
          >
            <span className="block h-[2px] w-[22px] rounded bg-slate-700" />
            <span className="block h-[2px] w-[22px] rounded bg-slate-700" />
            <span className="block h-[2px] w-[22px] rounded bg-slate-700" />
          </button>
        </div>

        <div className={`${s.mobileMenu} ${menuOpen ? s.mobileMenuOpen : ''}`}>
          <a href="#how-it-works" className="text-sm font-medium text-slate-700" onClick={() => setMenuOpen(false)}>How It Works</a>
          <a href="#providers"     className="text-sm font-medium text-slate-700" onClick={() => setMenuOpen(false)}>Providers</a>
          <a href="#for-providers" className="text-sm font-medium text-slate-700" onClick={() => setMenuOpen(false)}>For Dentists</a>
          <a href="#contact"       className="text-sm font-medium text-slate-700" onClick={() => setMenuOpen(false)}>Contact</a>
          <div className="flex flex-col gap-2 pt-1 border-t border-slate-100">
            <Link href="/provider/login" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 text-center" onClick={() => setMenuOpen(false)}>Provider Login</Link>
            <Link href="/intake"         className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-2.5 text-sm font-semibold text-white text-center" onClick={() => setMenuOpen(false)}>Get Care Now</Link>
          </div>
        </div>
      </nav>

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section className={`relative overflow-hidden bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800 px-4 sm:px-6 pt-14 pb-24 sm:pt-20 sm:pb-32 ${s.heroDeco}`}>
        <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[700px] h-32 bg-gradient-to-t from-teal-500/10 to-transparent" />
        <div className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-teal-500/20 border border-teal-400/30 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-teal-300">
                <span className={s.liveDot} aria-hidden="true" />
                Emergency Dental Network
              </div>
              <h1 className="text-4xl sm:text-5xl font-bold leading-tight tracking-tight text-white mb-5">
                Dental emergency?<br />
                <span className="bg-gradient-to-r from-teal-400 to-emerald-400 bg-clip-text text-transparent">
                  Get matched in minutes.
                </span>
              </h1>
              <p className="text-base sm:text-lg text-white/65 leading-relaxed max-w-md mb-8">
                UPIC instantly connects you with the nearest available emergency dentist —
                no ER visits, no waiting rooms, no guesswork.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/intake" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-teal-900/30 transition-all">
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>
                  Find a Dentist Now
                </Link>
                <a href="#how-it-works" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-6 py-3.5 text-base font-semibold text-white/90 backdrop-blur-sm transition-all">
                  How it works
                </a>
              </div>
              <p className="mt-4 text-xs text-white/35">No account required · Free to use · Available 24/7</p>
            </div>

            {/* Decorative status card */}
            <div className="hidden lg:block" aria-hidden="true">
              <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-6 space-y-3">
                <div className="flex items-center gap-3 pb-3 border-b border-white/10">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-md">
                    <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="2"/><path d="M9 12h6M9 16h4"/></svg>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Case #UPIC-004821</p>
                    <p className="text-xs text-white/45">Acute tooth pain · Urgent</p>
                  </div>
                </div>
                {[
                  { label: 'Matching Engine', badge: '7 providers found', cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' },
                  { label: 'Case Status',     badge: 'Outreach Sent',    cls: 'bg-teal-500/20 text-teal-300 border border-teal-500/30' },
                  { label: 'Response',        badge: 'Awaiting…',        cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/30' },
                ].map(({ label, badge, cls }) => (
                  <div key={label} className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
                    <span className="text-sm text-white/70">{label}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{badge}</span>
                  </div>
                ))}
                <div className="rounded-xl border border-teal-400/30 bg-teal-500/10 px-4 py-3.5 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-sm font-bold text-white flex-shrink-0">SG</div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-white">Sunrise General Dentistry</p>
                    <p className="text-xs text-white/45">Dr. Sarah Green · Available now</p>
                  </div>
                  <span className="rounded-full bg-teal-500/25 border border-teal-400/30 px-2 py-0.5 text-xs font-semibold text-teal-300">2.4 mi</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── TRUST BAR ────────────────────────────────────────────────────── */}
      <div className="relative -mt-6 z-10 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl px-6 py-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-0 sm:divide-x divide-gray-200">
              {[
                { num: '<30', unit: 'min', desc: 'Avg. time to handoff' },
                { num: '60%+', unit: '',   desc: 'Provider acceptance rate' },
                { num: '24/7', unit: '',   desc: 'Always-on matching' },
                { num: '5–10×', unit: '',  desc: 'Cheaper than the ER' },
              ].map(({ num, unit, desc }) => (
                <div key={desc} className="text-center sm:px-6">
                  <p className="text-2xl sm:text-3xl font-bold tracking-tight text-teal-600">
                    {num}<span className="text-lg">{unit}</span>
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── HOW IT WORKS ─────────────────────────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6" id="how-it-works">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-2">How It Works</p>
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-3">From pain to provider<br />in three steps</h2>
          <p className="text-base text-gray-500 max-w-lg leading-relaxed mb-12">
            No phone trees. No insurance battles up front. Just fast, targeted matching to a dentist who can actually help you today.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[
              { num: '01', title: 'Describe your emergency', desc: 'Fill in your ZIP, issue, and urgency in under 2 minutes. No account, no insurance verification up front.', icon: <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></> },
              { num: '02', title: 'We find your best match',  desc: 'Our geospatial engine scores nearby providers by distance, services, and live availability in seconds.',          icon: <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></> },
              { num: '03', title: 'Get provider contact details', desc: 'The moment a provider accepts, you receive their name, phone, and address by text and email.',               icon: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.68 12 19.79 19.79 0 0 1 1.61 3.53 2 2 0 0 1 3.59 1.36h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.96a16 16 0 0 0 6.13 6.13l.92-.92a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/> },
            ].map(({ num, title, desc, icon }) => (
              <div key={num} className={`relative rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-6 overflow-hidden ${s.stepAccent}`}>
                <div className="mb-4 flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200 text-xs font-bold text-teal-700">{num}</span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-100">
                    <svg className="h-5 w-5 stroke-teal-600" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
                  </div>
                </div>
                <h3 className="text-base font-semibold text-gray-900 mb-2">{title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PROVIDER LIST (live from DB) ──────────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6 bg-white/40" id="providers">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-2">Provider Network</p>
              <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-3">
                Emergency providers<br />available right now
              </h2>
              <p className="text-base text-gray-500 max-w-md leading-relaxed">
                Every provider in our network is verified, geospatially indexed, and ready to accept emergency walk-ins.
              </p>
            </div>
            <Link href="/intake" className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all">
              Find providers for my case
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
            </Link>
          </div>

          {providers.length === 0 ? (
            <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-100 mx-auto mb-4">
                <svg className="h-7 w-7 stroke-teal-500" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              </div>
              <p className="text-sm font-semibold text-gray-900 mb-1">Building our network</p>
              <p className="text-sm text-gray-500">Providers are being onboarded. Start your intake and our ops team will assist you directly.</p>
              <Link href="/intake" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-teal-600 hover:to-emerald-700">
                Get Care Now
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {providers.map((p) => (
                <div key={p.id} className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-5 hover:shadow-2xl hover:-translate-y-0.5 transition-all duration-200">
                  <div className="flex items-start gap-4">
                    {/* Avatar */}
                    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-md ${p.available ? 'bg-gradient-to-br from-teal-500 to-emerald-600' : 'bg-gradient-to-br from-slate-400 to-slate-500'}`}>
                      {initials(p.practiceName)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-900 leading-snug">{p.practiceName}</p>
                          <p className="text-xs text-gray-500 mt-0.5">Dr. {p.dentistFirst} {p.dentistLast}</p>
                        </div>
                        {/* Availability badge */}
                        {p.available ? (
                          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            Available
                          </span>
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                            Unavailable
                          </span>
                        )}
                      </div>

                      {/* Location */}
                      <p className="flex items-center gap-1 text-xs text-gray-500 mb-3">
                        <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                        {p.addressCity}, {p.addressState}
                      </p>

                      {/* Services */}
                      {p.emergencyServices.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {p.emergencyServices.map((slug) => (
                            <span key={slug} className="rounded-full bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 px-2.5 py-0.5 text-xs font-medium text-teal-700">
                              {serviceLabels[slug] ?? slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="mt-6 text-center text-sm text-gray-500">
            Showing active providers in the network · Exact matching is based on your ZIP and issue type.{' '}
            <Link href="/intake" className="font-semibold text-teal-600 hover:text-teal-700 transition-colors">
              Start your intake →
            </Link>
          </p>
        </div>
      </section>

      {/* ── FEATURES ─────────────────────────────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6" id="features">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-2">Platform Features</p>
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-3">Built for real emergencies,<br />not appointment scheduling</h2>
          <p className="text-base text-gray-500 max-w-lg leading-relaxed mb-12">
            Every design decision optimizes for the worst moment — when you&apos;re in pain and need help fast.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { title: 'Geospatial matching',  desc: 'PostGIS-powered radius search ranks providers by proximity, services offered, and live availability.',            icon: <><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></> },
              { title: 'Auto cascade',          desc: 'Decline or no-response triggers instant outreach to the next ranked provider — no manual step needed.',           icon: <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/> },
              { title: 'SMS + Email outreach',  desc: 'Providers get tokenized accept/decline links via SMS and email. One tap — no login, no app.',                    icon: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.68 12 19.79 19.79 0 0 1 1.61 3.53 2 2 0 0 1 3.59 1.36h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.96a16 16 0 0 0 6.13 6.13l.92-.92a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/> },
              { title: 'Live status tracking',  desc: 'Your confirm page auto-refreshes every 15 s showing exactly which provider was notified and when.',               icon: <><path d="M1 6v16l7-4 8 4 7-4V2l-7 4-8-4-7 4z"/><path d="M8 2v16M16 6v16"/></> },
              { title: 'Privacy-first design', desc: 'Provider outreach never includes your last name, phone, or email — only ZIP, urgency, and issue type.',            icon: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/> },
              { title: '30-minute SLA',         desc: 'From submission to handoff in under 30 minutes for the majority of cases, with a human ops team on backup.',       icon: <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></> },
            ].map(({ title, desc, icon }) => (
              <div key={title} className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-5 hover:shadow-2xl hover:-translate-y-0.5 transition-all duration-200">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-100">
                  <svg className="h-5 w-5 stroke-teal-600" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
                </div>
                <h3 className="text-sm font-semibold text-gray-900 mb-1.5">{title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOR PROVIDERS ────────────────────────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6 bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800" id="for-providers">
        <div className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-teal-400 mb-3">For Dental Providers</p>
              <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight mb-3">A reliable inbound channel<br />for emergency walk-ins</h2>
              <p className="text-base text-white/60 leading-relaxed max-w-md mb-8">
                Receive pre-qualified emergency cases matched to your services, location, and live availability — no cold calls.
              </p>
              <div className="space-y-5 mb-10">
                {[
                  { title: 'One-tap accept or decline',         desc: 'Respond via a secure tokenized link in the SMS or email — no login required.',                          icon: <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/> },
                  { title: 'Only cases that match your profile', desc: 'Filtered by your service radius, emergency service types, and live availability status.',               icon: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></> },
                  { title: 'Provider portal included',           desc: 'Manage availability, update case statuses, and view your outreach history from a clean dashboard.',     icon: <><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></> },
                ].map(({ title, desc, icon }) => (
                  <div key={title} className="flex gap-4 items-start">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 border border-teal-500/25">
                      <svg className="h-[18px] w-[18px] stroke-teal-400" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white mb-0.5">{title}</p>
                      <p className="text-sm text-white/50 leading-relaxed">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              <Link href="/provider/login" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-all">
                Access Provider Portal
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
              </Link>
            </div>
            {/* Live cases mockup */}
            <div className="hidden lg:block">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-6">
                <div className="flex items-center justify-between mb-5">
                  <p className="text-xs font-semibold uppercase tracking-widest text-white/40">Incoming Cases</p>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <span className={s.liveDot} aria-hidden="true" /> Live
                  </span>
                </div>
                {[
                  { color: 'bg-emerald-400', case: 'Acute tooth pain · Urgent',       meta: 'ZIP 90210 · 1.8 mi away', time: 'just now'  },
                  { color: 'bg-teal-500',    case: 'Swelling / infection · Same day', meta: 'ZIP 90046 · 3.2 mi away', time: '4 min ago' },
                  { color: 'bg-amber-400',   case: 'Broken tooth · Next day',         meta: 'ZIP 90067 · 5.1 mi away', time: '11 min ago' },
                ].map(({ color, case: c, meta, time }) => (
                  <div key={c} className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/7 px-4 py-3.5 mb-2.5 last:mb-0">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white/80 truncate">{c}</p>
                      <p className="text-xs text-white/35">{meta}</p>
                    </div>
                    <p className="shrink-0 text-xs text-white/30">{time}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CONTACT US ───────────────────────────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6" id="contact">
        <div className="mx-auto max-w-6xl">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-2">Contact Us</p>
              <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-3">Questions?<br />We&apos;re here.</h2>
              <p className="text-base text-gray-500 leading-relaxed max-w-sm mb-10">
                Whether you&apos;re a patient, a dental practice interested in joining, or a partner — reach out and we&apos;ll get back to you quickly.
              </p>
              <div className="space-y-5">
                {[
                  { label: 'Email',                  value: 'contact@upic.care',   sub: 'We respond within a few hours',        icon: <><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></> },
                  { label: 'Emergency Line',          value: '(800) 555-0100',      sub: 'Available 24/7 for urgent cases',       icon: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.68 12 19.79 19.79 0 0 1 1.61 3.53 2 2 0 0 1 3.59 1.36h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.96a16 16 0 0 0 6.13 6.13l.92-.92a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/> },
                  { label: 'Provider Partnerships',  value: 'providers@upic.care', sub: 'Join our emergency dental network',     icon: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></> },
                ].map(({ label, value, sub, icon }) => (
                  <div key={label} className="flex gap-4 items-start">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-100 shadow-sm">
                      <svg className="h-5 w-5 stroke-teal-600" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-0.5">{label}</p>
                      <p className="text-sm font-semibold text-gray-900">{value}</p>
                      <p className="text-xs text-gray-500">{sub}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-6 sm:p-8">
              <h3 className="text-base font-semibold text-gray-900 mb-6">Send us a message</h3>

              {formStatus === 'success' ? (
                <div className="flex flex-col items-center py-10 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200 mb-4">
                    <svg className="h-7 w-7 stroke-teal-600" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
                  </div>
                  <p className="text-sm font-semibold text-gray-900 mb-1">Message sent!</p>
                  <p className="text-sm text-gray-500 mb-5">We&apos;ll get back to you within 24 hours.</p>
                  <button onClick={() => setFormStatus('idle')} type="button" className="text-sm font-semibold text-teal-600 hover:text-teal-700 transition-colors">
                    Send another message →
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  {(formStatus === 'error' || formStatus === 'captcha_failed') && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {formStatus === 'captcha_failed'
                        ? 'CAPTCHA verification failed. Please try again.'
                        : 'Something went wrong. Please try again.'}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="cf-name" className="block text-sm font-medium text-gray-700 mb-1.5">Name</label>
                      <input id="cf-name" type="text" placeholder="Jane Smith" required value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors" />
                    </div>
                    <div>
                      <label htmlFor="cf-email" className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                      <input id="cf-email" type="email" placeholder="jane@example.com" required value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="cf-phone" className="block text-sm font-medium text-gray-700 mb-1.5">
                      Mobile Number <span className="text-gray-400 font-normal">(optional)</span>
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                        <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.338c0-.966.784-1.75 1.75-1.75h1.386c.478 0 .9.296 1.063.742l1.172 3.292a1.125 1.125 0 01-.253 1.198l-.924.924a.75.75 0 00-.196.72 10.507 10.507 0 005.458 5.458.75.75 0 00.72-.197l.924-.923a1.125 1.125 0 011.198-.253l3.292 1.172c.446.163.742.585.742 1.063v1.386c0 .966-.784 1.75-1.75 1.75h-.25C9.164 21.75 2.25 14.836 2.25 6.588v-.25z"/>
                        </svg>
                      </span>
                      <input id="cf-phone" type="tel" placeholder="+1 (555) 000-0000" value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                        className="block w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="cf-subject" className="block text-sm font-medium text-gray-700 mb-1.5">Subject</label>
                    <Select
                      id="cf-subject"
                      value={form.subject}
                      onChange={(v) => setForm((f) => ({ ...f, subject: v }))}
                      placeholder="Select a topic…"
                      options={[
                        { value: 'Patient question',    label: 'Patient question' },
                        { value: 'Join as a provider',  label: 'Join as a provider' },
                        { value: 'Technical support',   label: 'Technical support' },
                        { value: 'Partnership inquiry', label: 'Partnership inquiry' },
                        { value: 'Other',               label: 'Other' },
                      ]}
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-message" className="block text-sm font-medium text-gray-700 mb-1.5">Message</label>
                    <textarea id="cf-message" rows={5} placeholder="Tell us how we can help…" required value={form.message}
                      onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                      className="block w-full rounded-xl border border-slate-200 bg-white/70 backdrop-blur-sm px-4 py-3 text-sm text-gray-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none transition-colors" />
                  </div>
                  {/* Honeypot — hidden from real users, traps bots */}
                  <div aria-hidden="true" style={{ position: 'absolute', opacity: 0, top: '-9999px', left: '-9999px', height: 0, overflow: 'hidden' }}>
                    <label htmlFor="cf-website">Website</label>
                    <input id="cf-website" name="website" type="text" tabIndex={-1} autoComplete="off"
                      value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
                  </div>

                  {/* CAPTCHA */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 shadow-sm">
                          <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"/>
                          </svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-700 mb-0.5">Security check</p>
                          <p className="text-sm font-medium text-gray-900">
                            What is <span className="font-bold text-teal-600">{captcha?.question ?? '…'}</span> ?
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          id="cf-captcha" type="text" inputMode="numeric" pattern="[0-9]*"
                          placeholder="?" required value={captchaAnswer} maxLength={3}
                          onChange={(e) => setCaptchaAnswer(e.target.value)}
                          className="w-16 rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm font-bold text-slate-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
                        />
                        <button type="button" onClick={loadCaptcha} title="New question"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-teal-600 hover:border-teal-300 transition-colors">
                          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"/>
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>

                  <button type="submit" disabled={!mounted || submitting || !captcha}
                    className="w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 py-3.5 text-sm font-semibold text-white shadow-sm transition-all active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                    {submitting && (
                      <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
                    )}
                    {submitting ? 'Sending…' : 'Send Message'}
                  </button>
                  <p className="text-center text-xs text-gray-400">We&apos;ll get back to you within 24 hours.</p>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA BAND ─────────────────────────────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6 bg-gradient-to-r from-teal-600 to-emerald-600">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight mb-4">
            Dental pain won&apos;t wait.<br />Neither should you.
          </h2>
          <p className="text-base text-white/75 leading-relaxed mb-8">
            No appointment needed, no insurance required upfront. Tell us what&apos;s wrong and we&apos;ll find you care — fast.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link href="/intake" className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-teal-50 px-6 py-3.5 text-sm font-semibold text-teal-700 shadow-lg transition-all">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>
              Start Your Intake
            </Link>
            <Link href="/provider/login" className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-all">
              I&apos;m a Provider
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <footer className="bg-slate-900 px-4 sm:px-6 py-8">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600">
              <svg className="h-4 w-4 fill-white" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-4-4 1.41-1.41L11 14.17l6.59-6.59L19 9l-8 8z"/></svg>
            </div>
            <span className="text-sm font-bold text-white/80">UPIC</span>
            <span className="text-sm text-white/30">— Emergency Dental Matching Platform</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/intake"         className="text-xs text-white/35 hover:text-white/70 transition-colors">Get Care</Link>
            <Link href="/provider/login" className="text-xs text-white/35 hover:text-white/70 transition-colors">Providers</Link>
            <a    href="#contact"        className="text-xs text-white/35 hover:text-white/70 transition-colors">Contact</a>
            <Link href="/admin/login"    className="text-xs text-white/35 hover:text-white/70 transition-colors">Ops Login</Link>
          </div>
          <p className="text-xs text-white/25">&copy; 2026 UPIC. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}
