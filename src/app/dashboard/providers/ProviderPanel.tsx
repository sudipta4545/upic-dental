'use client'

import { useState, useEffect, useCallback, useId } from 'react'

// ── Types ──────────────────────────────────────────────────────────────────────

interface ProviderRow {
  id: string
  practice_name: string
  dentist_first: string
  dentist_last: string
  address_city: string
  address_state: string
  service_radius_miles: number
  emergency_services: string[]
  available: boolean
  stale: boolean
  available_updated_at: string | null
  active: boolean
}

interface CreateForm {
  practice_name: string
  dentist_first: string
  dentist_last: string
  phone: string
  email: string
  address_street: string
  address_city: string
  address_state: string
  address_zip: string
  service_radius_miles: string
  emergency_services: string[]
  accepts_new_patients: boolean
  availability_notes: string
}

const EMPTY_FORM: CreateForm = {
  practice_name: '',
  dentist_first: '',
  dentist_last: '',
  phone: '',
  email: '',
  address_street: '',
  address_city: '',
  address_state: '',
  address_zip: '',
  service_radius_miles: '10',
  emergency_services: [],
  accepts_new_patients: true,
  availability_notes: '',
}

const EMERGENCY_SERVICE_OPTIONS = [
  { value: 'tooth_pain', label: 'Tooth pain' },
  { value: 'swelling_infection', label: 'Swelling / infection' },
  { value: 'broken_tooth', label: 'Broken tooth' },
  { value: 'bleeding', label: 'Bleeding' },
  { value: 'extraction', label: 'Extraction' },
  { value: 'root_canal', label: 'Root canal' },
  { value: 'other_emergency', label: 'Other emergency' },
]

const SERVICE_LABEL: Record<string, string> = Object.fromEntries(
  EMERGENCY_SERVICE_OPTIONS.map(({ value, label }) => [value, label])
)

// ── Component ──────────────────────────────────────────────────────────────────

export default function ProviderPanel() {
  const uid = useId()
  const [providers, setProviders] = useState<ProviderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<CreateForm>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [isCreating, setIsCreating] = useState(false)
  const [createdToggleUrl, setCreatedToggleUrl] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch('/api/dashboard/providers')
        if (!res.ok) throw new Error('Failed to load providers')
        const data = await res.json()
        if (!cancelled) setProviders(data.providers)
      } catch {
        if (!cancelled) setError('Could not load providers')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    const timer = setInterval(load, 15_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [tick])

  // ── Create form ──────────────────────────────────────────────────────────────

  function setField<K extends keyof CreateForm>(key: K, val: CreateForm[K]) {
    setForm((f) => ({ ...f, [key]: val }))
    setFormErrors((e) => ({ ...e, [key]: '' }))
  }

  function toggleService(val: string) {
    setForm((f) => ({
      ...f,
      emergency_services: f.emergency_services.includes(val)
        ? f.emergency_services.filter((s) => s !== val)
        : [...f.emergency_services, val],
    }))
    setFormErrors((e) => ({ ...e, emergency_services: '' }))
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setIsCreating(true)
    setFormErrors({})
    setCreatedToggleUrl(null)

    const payload = {
      ...form,
      service_radius_miles: parseInt(form.service_radius_miles, 10) || 10,
    }

    try {
      const res = await fetch('/api/dashboard/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const body = await res.json()

      if (!res.ok) {
        if (res.status === 422 && body.fields) {
          setFormErrors(body.fields)
        } else {
          setFormErrors({ practice_name: body.error ?? 'Creation failed' })
        }
        return
      }

      setCreatedToggleUrl(body.availability_toggle_url)
      setForm(EMPTY_FORM)
      refresh()
    } catch {
      setFormErrors({ practice_name: 'Network error. Please try again.' })
    } finally {
      setIsCreating(false)
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {/* Action bar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {loading ? 'Loading…' : `${providers.length} provider${providers.length !== 1 ? 's' : ''}`}
        </p>
        <button
          onClick={() => { setShowForm((s) => !s); setCreatedToggleUrl(null) }}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
        >
          {showForm ? 'Cancel' : '+ Add provider'}
        </button>
      </div>

      {/* Create form */}
      {showForm && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-800">New Provider</h2>

          {createdToggleUrl && (
            <div className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3">
              <p className="text-sm font-medium text-teal-800">Provider created!</p>
              <p className="mt-1 text-xs text-teal-700">Share this toggle URL with the provider:</p>
              <a
                href={createdToggleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block break-all text-xs font-mono text-teal-600 underline hover:text-teal-800"
              >
                {createdToggleUrl}
              </a>
            </div>
          )}

          <form onSubmit={handleCreate} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id={`${uid}-practice_name`}
                label="Practice name"
                required
                error={formErrors.practice_name}
              >
                <input
                  id={`${uid}-practice_name`}
                  type="text"
                  value={form.practice_name}
                  onChange={(e) => setField('practice_name', e.target.value)}
                  className={inputCls(!!formErrors.practice_name)}
                />
              </FormField>

              <div className="grid grid-cols-2 gap-2">
                <FormField
                  id={`${uid}-dentist_first`}
                  label="First name"
                  required
                  error={formErrors.dentist_first}
                >
                  <input
                    id={`${uid}-dentist_first`}
                    type="text"
                    value={form.dentist_first}
                    onChange={(e) => setField('dentist_first', e.target.value)}
                    className={inputCls(!!formErrors.dentist_first)}
                  />
                </FormField>
                <FormField
                  id={`${uid}-dentist_last`}
                  label="Last name"
                  required
                  error={formErrors.dentist_last}
                >
                  <input
                    id={`${uid}-dentist_last`}
                    type="text"
                    value={form.dentist_last}
                    onChange={(e) => setField('dentist_last', e.target.value)}
                    className={inputCls(!!formErrors.dentist_last)}
                  />
                </FormField>
              </div>

              <FormField id={`${uid}-phone`} label="Phone" required error={formErrors.phone}>
                <input
                  id={`${uid}-phone`}
                  type="tel"
                  placeholder="+13105551234"
                  value={form.phone}
                  onChange={(e) => setField('phone', e.target.value)}
                  className={inputCls(!!formErrors.phone)}
                />
              </FormField>

              <FormField id={`${uid}-email`} label="Email" required error={formErrors.email}>
                <input
                  id={`${uid}-email`}
                  type="email"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  className={inputCls(!!formErrors.email)}
                />
              </FormField>

              <FormField
                id={`${uid}-address_street`}
                label="Street address"
                required
                error={formErrors.address_street}
                className="sm:col-span-2"
              >
                <input
                  id={`${uid}-address_street`}
                  type="text"
                  value={form.address_street}
                  onChange={(e) => setField('address_street', e.target.value)}
                  className={inputCls(!!formErrors.address_street)}
                />
              </FormField>

              <FormField id={`${uid}-address_city`} label="City" required error={formErrors.address_city}>
                <input
                  id={`${uid}-address_city`}
                  type="text"
                  value={form.address_city}
                  onChange={(e) => setField('address_city', e.target.value)}
                  className={inputCls(!!formErrors.address_city)}
                />
              </FormField>

              <div className="grid grid-cols-2 gap-2">
                <FormField id={`${uid}-address_state`} label="State" required error={formErrors.address_state}>
                  <input
                    id={`${uid}-address_state`}
                    type="text"
                    maxLength={2}
                    placeholder="CA"
                    value={form.address_state}
                    onChange={(e) => setField('address_state', e.target.value.toUpperCase())}
                    className={inputCls(!!formErrors.address_state)}
                  />
                </FormField>
                <FormField id={`${uid}-address_zip`} label="ZIP" required error={formErrors.address_zip}>
                  <input
                    id={`${uid}-address_zip`}
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    value={form.address_zip}
                    onChange={(e) => setField('address_zip', e.target.value.replace(/\D/g, ''))}
                    className={inputCls(!!formErrors.address_zip)}
                  />
                </FormField>
              </div>

              <FormField
                id={`${uid}-service_radius_miles`}
                label="Service radius (miles)"
                required
                error={formErrors.service_radius_miles}
              >
                <input
                  id={`${uid}-service_radius_miles`}
                  type="number"
                  min={1}
                  max={100}
                  value={form.service_radius_miles}
                  onChange={(e) => setField('service_radius_miles', e.target.value)}
                  className={inputCls(!!formErrors.service_radius_miles)}
                />
              </FormField>

              <FormField
                id={`${uid}-availability_notes`}
                label="Availability notes"
                error={formErrors.availability_notes}
              >
                <input
                  id={`${uid}-availability_notes`}
                  type="text"
                  maxLength={500}
                  placeholder="e.g. Mon–Fri 9 AM–5 PM"
                  value={form.availability_notes}
                  onChange={(e) => setField('availability_notes', e.target.value)}
                  className={inputCls(false)}
                />
              </FormField>
            </div>

            {/* Emergency services */}
            <fieldset>
              <legend className="block text-sm font-medium text-slate-700 mb-2">
                Emergency services <span className="text-red-500">*</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {EMERGENCY_SERVICE_OPTIONS.map(({ value, label }) => (
                  <label
                    key={value}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                      form.emergency_services.includes(value)
                        ? 'border-teal-500 bg-teal-50 text-teal-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={form.emergency_services.includes(value)}
                      onChange={() => toggleService(value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {formErrors.emergency_services && (
                <p className="mt-1 text-sm text-red-600">{formErrors.emergency_services}</p>
              )}
            </fieldset>

            {/* Accepts new patients */}
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.accepts_new_patients}
                onChange={(e) => setField('accepts_new_patients', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              Accepts new patients
            </label>

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={isCreating}
                className="rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
              >
                {isCreating ? 'Creating…' : 'Create provider'}
              </button>
              <button
                type="button"
                onClick={() => { setShowForm(false); setForm(EMPTY_FORM); setFormErrors({}) }}
                className="rounded-lg border border-slate-200 px-5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Provider table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {error && (
          <div className="flex items-center justify-between px-4 py-3 bg-red-50 border-b border-red-200">
            <p className="text-sm text-red-700">{error}</p>
            <button onClick={refresh} className="text-sm font-medium text-red-700 underline">
              Retry
            </button>
          </div>
        )}

        <table className="w-full text-sm" aria-label="Providers">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3">Practice</th>
              <th className="px-4 py-3">Dentist</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Radius</th>
              <th className="px-4 py-3">Services</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && providers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400 text-sm">
                  Loading…
                </td>
              </tr>
            ) : providers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400 text-sm">
                  No providers yet. Add one above.
                </td>
              </tr>
            ) : (
              providers.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-slate-800">{p.practice_name}</td>
                  <td className="px-4 py-3 text-slate-600">
                    Dr. {p.dentist_first} {p.dentist_last}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {p.address_city}, {p.address_state}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.service_radius_miles} mi</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {p.emergency_services.slice(0, 3).map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                        >
                          {SERVICE_LABEL[s] ?? s}
                        </span>
                      ))}
                      {p.emergency_services.length > 3 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                          +{p.emergency_services.length - 3}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <AvailabilityBadge available={p.available} stale={p.stale} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function AvailabilityBadge({ available, stale }: { available: boolean; stale: boolean }) {
  if (!available) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" aria-hidden="true" />
        Unavailable
      </span>
    )
  }
  if (stale) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700"
        title="Available status not confirmed in 8+ hours"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
        Available · Stale
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-medium text-teal-700">
      <span className="h-1.5 w-1.5 rounded-full bg-teal-500" aria-hidden="true" />
      Available
    </span>
  )
}

function inputCls(hasError: boolean) {
  return `mt-1 block w-full rounded-lg border px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${
    hasError ? 'border-red-400 bg-red-50' : 'border-slate-300 bg-white'
  }`
}

function FormField({
  id,
  label,
  required,
  error,
  className,
  children,
}: {
  id: string
  label: string
  required?: boolean
  error?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-red-500" aria-hidden="true">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}
