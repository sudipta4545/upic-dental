'use client'

import { useState, useEffect, useId, type ChangeEvent, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { z } from 'zod'
import type { Urgency, ProviderOption } from '@/types'
import { DEFAULT_ISSUE_LABELS, DEFAULT_SERVICE_LABELS } from '@/lib/labelDefaults'
import DatePicker from '@/components/ui/DatePicker'
import Select from '@/components/ui/Select'

// ── Types ──────────────────────────────────────────────────────────────────────

interface FormValues {
  zip: string
  address_street: string
  address_city: string
  address_state: string
  issue_categories: string[]
  issue_other_text: string
  urgency: Urgency | ''
  patient_first: string
  patient_last: string
  patient_dob: string
  patient_sex: string
  patient_phone: string
  patient_email: string
  insurance_text: string
}

type FieldErrors = Partial<Record<keyof FormValues | 'form', string>>

// ── Validation schema (client-side) ────────────────────────────────────────────
// Phone accepts any reasonable US format; we normalize to E.164 before sending.

const URGENCY_OPTIONS: { value: Urgency; label: string; sub: string }[] = [
  { value: 'urgent', label: 'Right now', sub: 'Within 2 hours' },
  { value: 'same_day', label: 'Today', sub: 'Within 8 hours' },
  { value: 'next_day', label: 'Tomorrow', sub: 'Next available appointment' },
]

const CLIENT_PHOTO_MAX_BYTES = 5 * 1024 * 1024 // 5 MB
const ACCEPTED_PHOTO_TYPES = ['image/jpeg', 'image/png']

const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC',
]

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  return raw // let the server schema catch the error
}

const clientSchema = z
  .object({
    zip: z.string().regex(/^\d{5}$/, 'Must be a 5-digit ZIP code'),
    address_street: z.string().max(200).optional().or(z.literal('')),
    address_city: z.string().max(100).optional().or(z.literal('')),
    address_state: z.string().max(2).optional().or(z.literal('')),
    issue_categories: z.array(z.string()).min(1, 'Select at least one issue type'),
    issue_other_text: z.string().max(500, 'Max 500 characters').optional(),
    urgency: z.enum(['urgent', 'same_day', 'next_day'], {
      errorMap: () => ({ message: 'Select how urgent this is' }),
    }),
    patient_first: z.string().min(1, 'First name is required').max(50),
    patient_last: z.string().min(1, 'Last name is required').max(50),
    patient_dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date').optional().or(z.literal('')),
    patient_sex: z.enum(['male', 'female', 'other', 'prefer_not_to_say', '']).optional(),
    patient_phone: z
      .string()
      .regex(/^\+1\d{10}$/, 'Enter a valid 10-digit US phone number'),
    patient_email: z.string().email('Enter a valid email address'),
    insurance_text: z.string().max(100, 'Max 100 characters').optional(),
  })
  .refine(
    (d) =>
      !d.issue_categories.includes('other') ||
      (d.issue_other_text !== undefined && d.issue_other_text.trim().length > 0),
    { message: 'Please describe your issue', path: ['issue_other_text'] }
  )

// ── Component ──────────────────────────────────────────────────────────────────

export default function IntakePage() {
  const router = useRouter()
  const uid = useId()
  const { data: session } = useSession()

  const [issueOptions, setIssueOptions] = useState(
    Object.entries(DEFAULT_ISSUE_LABELS).map(([value, label]) => ({ value, label }))
  )
  const [serviceLabels, setServiceLabels] = useState<Record<string, string>>(DEFAULT_SERVICE_LABELS)

  useEffect(() => {
    fetch('/api/labels')
      .then((r) => r.json())
      .then((d: { service_labels: Record<string,string>; issue_labels: Record<string,string> }) => {
        setIssueOptions(Object.entries(d.issue_labels).map(([value, label]) => ({ value, label })))
        setServiceLabels(d.service_labels)
      })
      .catch(() => undefined)
  }, [])

  const [values, setValues] = useState<FormValues>({
    zip: '',
    address_street: '',
    address_city: '',
    address_state: '',
    issue_categories: [],
    issue_other_text: '',
    urgency: '',
    patient_first: '',
    patient_last: '',
    patient_dob: '',
    patient_sex: '',
    patient_phone: '',
    patient_email: '',
    insurance_text: '',
  })

  // Auto-fill contact fields from patient profile when logged in
  useEffect(() => {
    if (session?.user?.role !== 'patient') return
    fetch('/api/patient/me')
      .then((r) => r.json() as Promise<{
        name: string; email: string; phone: string | null;
        dob: string | null; sex: string | null;
        addressStreet: string | null; addressCity: string | null;
        addressState: string | null; addressZip: string | null
      }>)
      .then((profile) => {
        const [first = '', ...rest] = (profile.name ?? '').split(' ')
        const last = rest.join(' ')
        const rawPhone = profile.phone?.replace(/^\+1/, '') ?? ''
        setValues((prev) => ({
          ...prev,
          patient_first:  prev.patient_first  || first,
          patient_last:   prev.patient_last   || last,
          patient_email:  prev.patient_email  || (profile.email ?? ''),
          patient_phone:  prev.patient_phone  || rawPhone,
          patient_dob:    prev.patient_dob    || (profile.dob ?? ''),
          patient_sex:    prev.patient_sex    || (profile.sex ?? ''),
          address_street: prev.address_street || (profile.addressStreet ?? ''),
          address_city:   prev.address_city   || (profile.addressCity ?? ''),
          address_state:  prev.address_state  || (profile.addressState ?? ''),
          zip:            prev.zip            || (profile.addressZip ?? ''),
        }))
      })
      .catch(() => undefined)
  }, [session])
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)

  // Revoke object URL on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    }
  }, [photoPreviewUrl])
  const [errors, setErrors] = useState<FieldErrors>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Provider selection step
  const [step, setStep] = useState<'form' | 'providers'>('form')
  const [matchedProviders, setMatchedProviders] = useState<ProviderOption[]>([])
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null)
  const [validatedPayload, setValidatedPayload] = useState<Record<string, unknown> | null>(null)

  // Provider list filters
  const [filterDist, setFilterDist]       = useState<number | null>(null)
  const [filterService, setFilterService] = useState<string | null>(null)

  // ── Helpers ──────────────────────────────────────────────────────────────────

  function fieldId(name: string) {
    return `${uid}-${name}`
  }
  function errorId(name: string) {
    return `${uid}-${name}-error`
  }

  function set<K extends keyof FormValues>(key: K, val: FormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: val }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  function toggleIssue(cat: string) {
    setValues((prev) => {
      const next = prev.issue_categories.includes(cat)
        ? prev.issue_categories.filter((c) => c !== cat)
        : [...prev.issue_categories, cat]
      return { ...prev, issue_categories: next }
    })
    setErrors((prev) => ({ ...prev, issue_categories: undefined }))
  }

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null
    setPhotoError(null)
    if (!file) {
      setPhotoFile(null)
      if (photoPreviewUrl) { URL.revokeObjectURL(photoPreviewUrl); setPhotoPreviewUrl(null) }
      return
    }
    if (!ACCEPTED_PHOTO_TYPES.includes(file.type)) {
      setPhotoError('Only JPEG or PNG files are accepted')
      e.target.value = ''
      setPhotoFile(null)
      if (photoPreviewUrl) { URL.revokeObjectURL(photoPreviewUrl); setPhotoPreviewUrl(null) }
      return
    }
    if (file.size > CLIENT_PHOTO_MAX_BYTES) {
      setPhotoError('Photo must be smaller than 5 MB')
      e.target.value = ''
      setPhotoFile(null)
      if (photoPreviewUrl) { URL.revokeObjectURL(photoPreviewUrl); setPhotoPreviewUrl(null) }
      return
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    setPhotoFile(file)
    setPhotoPreviewUrl(URL.createObjectURL(file))
  }

  function removePhoto() {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    setPhotoFile(null)
    setPhotoPreviewUrl(null)
    setPhotoError(null)
    // Reset the file input so the same file can be re-selected
    const input = document.getElementById(fieldId('photo')) as HTMLInputElement | null
    if (input) input.value = ''
  }

  // ── Step 1: validate + search for providers ──────────────────────────────────

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const payload = {
      ...values,
      patient_phone: normalizePhone(values.patient_phone),
      urgency: values.urgency || undefined,
      issue_other_text: values.issue_other_text || undefined,
      insurance_text: values.insurance_text || undefined,
      address_street: values.address_street || undefined,
      address_city: values.address_city || undefined,
      address_state: values.address_state || undefined,
      patient_dob: values.patient_dob || undefined,
      patient_sex: values.patient_sex || undefined,
    }

    const result = clientSchema.safeParse(payload)
    if (!result.success) {
      const fieldErrs: FieldErrors = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof FormValues
        if (!fieldErrs[key]) fieldErrs[key] = issue.message
      }
      setErrors(fieldErrs)
      const firstKey = result.error.issues[0]?.path[0] as string | undefined
      if (firstKey) document.getElementById(fieldId(firstKey))?.focus()
      return
    }

    setIsSubmitting(true)
    setErrors({})

    try {
      const previewRes = await fetch('/api/cases/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zip: result.data.zip, issue_categories: result.data.issue_categories }),
      })

      if (!previewRes.ok) {
        setErrors({ form: 'Could not search for providers. Please try again.' })
        return
      }

      const { providers } = await previewRes.json() as { providers: ProviderOption[] }

      if (providers.length === 0) {
        // No providers nearby — create case directly so ops can follow up
        await submitCase(result.data, null)
        return
      }

      setValidatedPayload(result.data as unknown as Record<string, unknown>)
      setMatchedProviders(providers)
      setSelectedProviderId(null)
      setStep('providers')
    } catch {
      setErrors({ form: 'Network error. Please check your connection and try again.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  // ── Step 2: confirm provider selection → create case ─────────────────────────

  async function handleConfirm() {
    if (!selectedProviderId || !validatedPayload) return
    setIsSubmitting(true)
    try {
      await submitCase(validatedPayload, selectedProviderId)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function submitCase(data: Record<string, unknown>, providerId: string | null) {
    const caseRes = await fetch('/api/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(providerId ? { ...data, selected_provider_id: providerId } : data),
    })

    if (caseRes.status === 429) {
      setErrors({ form: 'Too many submissions. Please wait an hour before trying again.' })
      setStep('form')
      return
    }

    if (!caseRes.ok) {
      const body = await caseRes.json().catch(() => ({}))
      if (caseRes.status === 422 && (body as { fields?: Record<string, string> }).fields) {
        setErrors((body as { fields: FieldErrors }).fields)
        setStep('form')
        return
      }
      setErrors({ form: 'Something went wrong. Please try again.' })
      setStep('form')
      return
    }

    const { case_id, case_number } = await caseRes.json() as { case_id: string; case_number: string }

    if (photoFile) {
      const fd = new FormData()
      fd.append('photo', photoFile)
      await fetch(`/api/cases/${case_id}/photo`, { method: 'POST', body: fd }).catch(() => undefined)
    }

    router.push(`/intake/confirm?caseId=${case_id}&caseNumber=${encodeURIComponent(case_number)}`)
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  const showOtherText = values.issue_categories.includes('other')

  // ── Step 2: provider selection ────────────────────────────────────────────────
  if (step === 'providers') {
    const DIST_OPTS: { label: string; value: number | null }[] = [
      { label: 'All', value: null },
      { label: '≤5 mi', value: 5 },
      { label: '≤10 mi', value: 10 },
      { label: '≤20 mi', value: 20 },
    ]
    const allServices = Array.from(
      new Set(matchedProviders.flatMap((p) => p.emergency_services))
    ).sort()
    const filtered = matchedProviders.filter((p) => {
      if (filterDist !== null && p.distance_miles > filterDist) return false
      if (filterService !== null && !p.emergency_services.includes(filterService)) return false
      return true
    })

    return (
      <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 py-8 px-4">
        <div className="mx-auto max-w-xl">
          <div className="mb-6 text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg mb-3" aria-hidden="true">
              <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Available dentists near you</h1>
            <p className="mt-1 text-sm text-gray-600">Select a provider — we&apos;ll notify them right away</p>
          </div>

          {errors.form && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errors.form}
            </div>
          )}

          {/* ── Filters ────────────────────────────────────────────────── */}
          <div className="mb-4 rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-4 py-3 shadow-sm space-y-2.5">
            {/* Distance filter */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide w-16 shrink-0">Distance</span>
              <div className="flex gap-1.5 flex-wrap">
                {DIST_OPTS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setFilterDist(opt.value)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
                      filterDist === opt.value
                        ? 'bg-teal-500 text-white border-teal-400 shadow-sm'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-teal-300 hover:text-teal-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {/* Service filter */}
            {allServices.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide w-16 shrink-0">Service</span>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setFilterService(null)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
                      filterService === null
                        ? 'bg-teal-500 text-white border-teal-400 shadow-sm'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-teal-300 hover:text-teal-700'
                    }`}
                  >
                    All
                  </button>
                  {allServices.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setFilterService(filterService === s ? null : s)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
                        filterService === s
                          ? 'bg-teal-500 text-white border-teal-400 shadow-sm'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-teal-300 hover:text-teal-700'
                      }`}
                    >
                      {serviceLabels[s] ?? s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 mb-6">
            {filtered.length === 0 ? (
              <div className="rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-5 py-6 text-center text-sm text-gray-500 shadow-sm">
                No providers match your filters.{' '}
                <button
                  type="button"
                  onClick={() => { setFilterDist(null); setFilterService(null) }}
                  className="font-medium text-teal-600 underline underline-offset-2"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              filtered.map((p) => {
                const isSelected = selectedProviderId === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProviderId(p.id)}
                    className={`w-full text-left rounded-xl border bg-white/80 backdrop-blur-sm p-4 transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 hover:shadow-lg hover:-translate-y-0.5 ${
                      isSelected ? 'border-teal-500 ring-2 ring-teal-200 shadow-md' : 'border-white/50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-gray-900 text-sm">{p.practice_name}</p>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-700">
                              <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-600 mt-0.5">
                          Dr. {p.dentist_first} {p.dentist_last} · {p.address_city}, {p.address_state}
                        </p>
                        <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-600">
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                            </svg>
                            {p.distance_miles} mi away
                          </span>
                          <a
                            href={`tel:${p.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-teal-600 transition-colors"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                            </svg>
                            {p.phone}
                          </a>
                        </div>
                      </div>
                      <div
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          isSelected ? 'border-teal-600 bg-teal-600' : 'border-slate-300 bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && (
                          <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                          </svg>
                        )}
                      </div>
                    </div>
                    {p.emergency_services.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-3">
                        {p.emergency_services.slice(0, 4).map((s) => (
                          <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                            {serviceLabels[s] ?? s}
                          </span>
                        ))}
                        {p.emergency_services.length > 4 && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                            +{p.emergency_services.length - 4} more
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                )
              })
            )}
          </div>

          <p className="mb-4 text-center text-xs text-gray-500">
            Your contact info is only shared with the provider after you confirm
          </p>

          <button
            onClick={handleConfirm}
            disabled={!selectedProviderId || isSubmitting}
            className="w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-6 py-4 text-base font-semibold text-white shadow-sm transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ minHeight: '56px' }}
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="h-4 w-4 animate-spin" aria-hidden="true" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Submitting…
              </span>
            ) : selectedProviderId ? 'Confirm & request appointment' : 'Select a provider above'}
          </button>

          <button
            onClick={() => setStep('form')}
            className="mt-3 w-full rounded-xl border border-gray-200 bg-white/70 px-6 py-3 text-sm font-medium text-gray-600 hover:bg-white transition-all duration-200"
          >
            ← Back
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 py-8 sm:py-12 px-4">
      <div className="mx-auto max-w-xl">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="inline-flex w-14 h-14 items-center justify-center bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl shadow-lg mb-3">
            <svg
              aria-hidden="true"
              className="h-7 w-7 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.5 12.75l6 6 9-13.5"
              />
            </svg>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">Dental Emergency?</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-600">
            We&apos;ll connect you with an available dentist within&nbsp;30&nbsp;minutes.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate aria-label="Emergency dental intake">
          {/* Global form error */}
          {errors.form && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {errors.form}
            </div>
          )}

          {/* ── Section 1: Issue type ────────────────────────────────── */}
          <fieldset className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-5 shadow-sm mb-4 sm:mb-6">
            <legend className="text-lg sm:text-xl font-semibold text-gray-900">
              What&apos;s your dental emergency?{' '}
              <span className="text-red-500" aria-hidden="true">*</span>
            </legend>
            <p className="mb-3 text-xs sm:text-sm text-gray-600">Select all that apply.</p>

            <div className="space-y-2">
              {issueOptions.map(({ value, label }) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 px-4 py-3 hover:bg-gray-50 has-[:checked]:border-teal-500 has-[:checked]:bg-teal-50/80"
                >
                  <input
                    type="checkbox"
                    name="issue_categories"
                    value={value}
                    checked={values.issue_categories.includes(value)}
                    onChange={() => toggleIssue(value)}
                    className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                    aria-describedby={errors.issue_categories ? errorId('issue_categories') : undefined}
                  />
                  <span className="text-sm font-medium text-gray-700">{label}</span>
                </label>
              ))}
            </div>

            {errors.issue_categories && (
              <p
                id={errorId('issue_categories')}
                role="alert"
                className="mt-2 text-sm text-red-600"
              >
                {errors.issue_categories}
              </p>
            )}

            {showOtherText && (
              <div className="mt-4">
                <label
                  htmlFor={fieldId('issue_other_text')}
                  className="block text-sm font-medium text-gray-700"
                >
                  Please describe your issue{' '}
                  <span className="text-red-500" aria-hidden="true">*</span>
                </label>
                <textarea
                  id={fieldId('issue_other_text')}
                  name="issue_other_text"
                  rows={3}
                  maxLength={500}
                  value={values.issue_other_text}
                  onChange={(e) => set('issue_other_text', e.target.value)}
                  aria-required="true"
                  aria-invalid={!!errors.issue_other_text}
                  aria-describedby={[
                    errors.issue_other_text ? errorId('issue_other_text') : null,
                    `${uid}-other-count`,
                  ].filter(Boolean).join(' ') || undefined}
                  className={`mt-1 block w-full rounded-lg border px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 ${
                    errors.issue_other_text
                      ? 'border-red-400 bg-red-50'
                      : 'border-gray-300 bg-white'
                  }`}
                  placeholder="Describe your emergency in a few words…"
                />
                <div className="flex justify-between mt-1">
                  {errors.issue_other_text ? (
                    <p id={errorId('issue_other_text')} role="alert" className="text-sm text-red-600">
                      {errors.issue_other_text}
                    </p>
                  ) : (
                    <span />
                  )}
                  <span id={`${uid}-other-count`} className="text-xs text-gray-400" aria-live="polite">
                    {values.issue_other_text.length}/500
                  </span>
                </div>
              </div>
            )}
          </fieldset>

          {/* ── Section 2: Urgency ──────────────────────────────────── */}
          <fieldset className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-5 shadow-sm mb-4 sm:mb-6">
            <legend className="text-lg sm:text-xl font-semibold text-gray-900">
              How urgent is this?{' '}
              <span className="text-red-500" aria-hidden="true">*</span>
            </legend>
            <div className="mt-3 space-y-2">
              {URGENCY_OPTIONS.map(({ value, label, sub }) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 px-4 py-3 hover:bg-gray-50 has-[:checked]:border-teal-500 has-[:checked]:bg-teal-50/80"
                >
                  <input
                    type="radio"
                    name="urgency"
                    value={value}
                    checked={values.urgency === value}
                    onChange={() => set('urgency', value)}
                    className="mt-0.5 h-4 w-4 border-gray-300 text-teal-600 focus:ring-teal-500"
                    aria-describedby={errors.urgency ? errorId('urgency') : undefined}
                  />
                  <span>
                    <span className="block text-sm font-medium text-gray-700">{label}</span>
                    <span className="block text-xs text-gray-600">{sub}</span>
                  </span>
                </label>
              ))}
            </div>
            {errors.urgency && (
              <p id={errorId('urgency')} role="alert" className="mt-2 text-sm text-red-600">
                {errors.urgency}
              </p>
            )}
          </fieldset>

          {/* ── Section 3: Location ─────────────────────────────────── */}
          <div className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-5 shadow-sm mb-4 sm:mb-6">
            <h2 className="mb-4 text-lg sm:text-xl font-semibold text-gray-900">Your location</h2>
            <div className="space-y-4">
              <Field
                id={fieldId('address_street')}
                label="Street address"
                error={errors.address_street}
                errorId={errorId('address_street')}
              >
                <input
                  id={fieldId('address_street')}
                  name="address_street"
                  type="text"
                  maxLength={200}
                  placeholder="123 Main St"
                  value={values.address_street}
                  onChange={(e) => set('address_street', e.target.value)}
                  autoComplete="street-address"
                  aria-invalid={!!errors.address_street}
                  aria-describedby={errors.address_street ? errorId('address_street') : undefined}
                  className={inputClass(!!errors.address_street)}
                />
              </Field>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="col-span-2 sm:col-span-1">
                  <Field
                    id={fieldId('address_city')}
                    label="City"
                    error={errors.address_city}
                    errorId={errorId('address_city')}
                  >
                    <input
                      id={fieldId('address_city')}
                      name="address_city"
                      type="text"
                      maxLength={100}
                      placeholder="Los Angeles"
                      value={values.address_city}
                      onChange={(e) => set('address_city', e.target.value)}
                      autoComplete="address-level2"
                      aria-invalid={!!errors.address_city}
                      aria-describedby={errors.address_city ? errorId('address_city') : undefined}
                      className={inputClass(!!errors.address_city)}
                    />
                  </Field>
                </div>

                <Field
                  id={fieldId('address_state')}
                  label="State"
                  error={errors.address_state}
                  errorId={errorId('address_state')}
                >
                  <Select
                    id={fieldId('address_state')}
                    value={values.address_state}
                    onChange={(v) => set('address_state', v)}
                    placeholder="State"
                    invalid={!!errors.address_state}
                    aria-describedby={errors.address_state ? errorId('address_state') : undefined}
                    options={US_STATES.map((s) => ({ value: s, label: s }))}
                  />
                </Field>

                <Field
                  id={fieldId('zip')}
                  label="ZIP code"
                  required
                  error={errors.zip}
                  errorId={errorId('zip')}
                >
                  <input
                    id={fieldId('zip')}
                    name="zip"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{5}"
                    maxLength={5}
                    placeholder="90210"
                    value={values.zip}
                    onChange={(e) => set('zip', e.target.value.replace(/\D/g, '').slice(0, 5))}
                    autoComplete="postal-code"
                    aria-required="true"
                    aria-invalid={!!errors.zip}
                    aria-describedby={errors.zip ? errorId('zip') : undefined}
                    className={inputClass(!!errors.zip)}
                  />
                </Field>
              </div>
            </div>
          </div>

          {/* ── Section 4: Contact info ─────────────────────────────── */}
          <div className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-5 shadow-sm mb-4 sm:mb-6">
            <h2 className="mb-4 text-lg sm:text-xl font-semibold text-gray-900">Contact information</h2>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <Field
                id={fieldId('patient_first')}
                label="First name"
                required
                error={errors.patient_first}
                errorId={errorId('patient_first')}
              >
                <input
                  id={fieldId('patient_first')}
                  name="patient_first"
                  type="text"
                  autoComplete="given-name"
                  maxLength={50}
                  value={values.patient_first}
                  onChange={(e) => set('patient_first', e.target.value)}
                  aria-required="true"
                  aria-invalid={!!errors.patient_first}
                  aria-describedby={errors.patient_first ? errorId('patient_first') : undefined}
                  className={inputClass(!!errors.patient_first)}
                />
              </Field>

              <Field
                id={fieldId('patient_last')}
                label="Last name"
                required
                error={errors.patient_last}
                errorId={errorId('patient_last')}
              >
                <input
                  id={fieldId('patient_last')}
                  name="patient_last"
                  type="text"
                  autoComplete="family-name"
                  maxLength={50}
                  value={values.patient_last}
                  onChange={(e) => set('patient_last', e.target.value)}
                  aria-required="true"
                  aria-invalid={!!errors.patient_last}
                  aria-describedby={errors.patient_last ? errorId('patient_last') : undefined}
                  className={inputClass(!!errors.patient_last)}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <Field
                id={fieldId('patient_dob')}
                label="Date of birth"
                error={errors.patient_dob}
                errorId={errorId('patient_dob')}
              >
                <DatePicker
                  id={fieldId('patient_dob')}
                  value={values.patient_dob}
                  onChange={(v) => set('patient_dob', v)}
                  max={new Date().toISOString().slice(0, 10)}
                  invalid={!!errors.patient_dob}
                  aria-describedby={errors.patient_dob ? errorId('patient_dob') : undefined}
                />
              </Field>

              <Field
                id={fieldId('patient_sex')}
                label="Sex"
                error={errors.patient_sex}
                errorId={errorId('patient_sex')}
              >
                <Select
                  id={fieldId('patient_sex')}
                  value={values.patient_sex}
                  onChange={(v) => set('patient_sex', v)}
                  placeholder="Select"
                  invalid={!!errors.patient_sex}
                  aria-describedby={errors.patient_sex ? errorId('patient_sex') : undefined}
                  options={[
                    { value: 'male',              label: 'Male' },
                    { value: 'female',            label: 'Female' },
                    { value: 'other',             label: 'Other' },
                    { value: 'prefer_not_to_say', label: 'Prefer not to say' },
                  ]}
                />
              </Field>
            </div>

            <Field
              id={fieldId('patient_phone')}
              label="Phone number"
              required
              error={errors.patient_phone}
              errorId={errorId('patient_phone')}
              hint="10-digit US number, any format"
              className="mb-4"
            >
              <input
                id={fieldId('patient_phone')}
                name="patient_phone"
                type="tel"
                autoComplete="tel"
                placeholder="(310) 555-1234"
                value={values.patient_phone}
                onChange={(e) => set('patient_phone', e.target.value)}
                aria-required="true"
                aria-invalid={!!errors.patient_phone}
                aria-describedby={
                  errors.patient_phone ? errorId('patient_phone') : `${uid}-phone-hint`
                }
                className={inputClass(!!errors.patient_phone)}
              />
              {!errors.patient_phone && (
                <span id={`${uid}-phone-hint`} className="sr-only">
                  Enter a 10-digit US phone number in any format
                </span>
              )}
            </Field>

            <Field
              id={fieldId('patient_email')}
              label="Email address"
              required
              error={errors.patient_email}
              errorId={errorId('patient_email')}
            >
              <input
                id={fieldId('patient_email')}
                name="patient_email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={values.patient_email}
                onChange={(e) => set('patient_email', e.target.value)}
                aria-required="true"
                aria-invalid={!!errors.patient_email}
                aria-describedby={errors.patient_email ? errorId('patient_email') : undefined}
                className={inputClass(!!errors.patient_email)}
              />
            </Field>
          </div>

          {/* ── Section 5: Optional fields ──────────────────────────── */}
          <div className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-5 shadow-sm mb-4 sm:mb-6">
            <h2 className="mb-1 text-lg sm:text-xl font-semibold text-gray-900">
              Optional information
            </h2>
            <p className="mb-4 text-xs sm:text-sm text-gray-600">Helps us match you faster.</p>

            <Field
              id={fieldId('insurance_text')}
              label="Insurance provider"
              error={errors.insurance_text}
              errorId={errorId('insurance_text')}
              hint="E.g. Delta Dental, Cigna, Aetna"
              className="mb-4"
            >
              <input
                id={fieldId('insurance_text')}
                name="insurance_text"
                type="text"
                autoComplete="off"
                maxLength={100}
                placeholder="Delta Dental"
                value={values.insurance_text}
                onChange={(e) => set('insurance_text', e.target.value)}
                aria-invalid={!!errors.insurance_text}
                aria-describedby={
                  errors.insurance_text
                    ? errorId('insurance_text')
                    : `${uid}-insurance-hint`
                }
                className={inputClass(!!errors.insurance_text)}
              />
              {!errors.insurance_text && (
                <span id={`${uid}-insurance-hint`} className="mt-1 block text-xs text-gray-400">
                  E.g. Delta Dental, Cigna, Aetna
                </span>
              )}
            </Field>

            {/* Photo upload */}
            <div>
              <label
                htmlFor={fieldId('photo')}
                className="block text-sm font-medium text-gray-700"
              >
                Photo of issue{' '}
                <span className="font-normal text-gray-400">(optional)</span>
              </label>

              {/* Preview card — shown after a valid file is selected */}
              {photoFile && photoPreviewUrl ? (
                <div
                  className="mt-2 flex items-start gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3"
                  role="region"
                  aria-label="Selected photo preview"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoPreviewUrl}
                    alt="Preview of uploaded dental photo"
                    className="h-16 w-16 rounded-lg object-cover border border-teal-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-800">
                      {photoFile.name}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {(photoFile.size / 1024).toFixed(0)} KB · {photoFile.type === 'image/jpeg' ? 'JPEG' : 'PNG'}
                    </p>
                    <button
                      type="button"
                      onClick={removePhoto}
                      className="mt-2 text-xs font-medium text-red-600 hover:text-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-500 rounded"
                      aria-label={`Remove photo ${photoFile.name}`}
                    >
                      Remove photo
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-1">
                  <input
                    id={fieldId('photo')}
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handlePhotoChange}
                    aria-describedby={photoError ? `${uid}-photo-error` : `${uid}-photo-hint`}
                    aria-invalid={!!photoError}
                    className="block w-full text-sm text-gray-600 file:mr-4 file:rounded-lg file:border-0 file:bg-teal-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-teal-700 hover:file:bg-teal-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  />
                </div>
              )}


              {photoError ? (
                <p id={`${uid}-photo-error`} role="alert" className="mt-1 text-sm text-red-600">
                  {photoError}
                </p>
              ) : (
                <p id={`${uid}-photo-hint`} className="mt-1 text-xs text-gray-400">
                  JPEG or PNG, max 5 MB
                </p>
              )}
            </div>
          </div>

          {/* ── Submit ─────────────────────────────────────────────── */}
          <button
            type="submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            className="w-full bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 text-white font-semibold rounded-xl py-4 text-base shadow-sm transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Submitting…
              </span>
            ) : (
              'Find available dentists'
            )}
          </button>

          <p className="mt-4 text-center text-xs text-gray-400">
            By submitting you agree to be contacted by phone and email.
          </p>
        </form>
      </div>
    </main>
  )
}

// ── Small reusable Field wrapper ───────────────────────────────────────────────

function inputClass(hasError: boolean) {
  return [
    'mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm shadow-sm',
    'focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500',
    hasError ? 'border-red-400 bg-red-50 text-red-900' : 'border-gray-300 bg-white text-gray-900',
  ].join(' ')
}

interface FieldProps {
  id: string
  label: string
  required?: boolean
  error?: string
  errorId?: string
  hint?: string
  className?: string
  children: React.ReactNode
}

function Field({ id, label, required, error, errorId, className, children }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}
        {required && (
          <span className="ml-0.5 text-red-500" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error && errorId && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
