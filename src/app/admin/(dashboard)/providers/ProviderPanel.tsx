'use client'

import { useState, useEffect, useCallback, useId } from 'react'
import { useRealtimeTick } from '@/components/dashboard/RealTimeProvider'
import type { ProviderListItem, ProviderAdminDetail } from '@/types'

interface EditForm {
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
  [key: string]: unknown
}

type CreateForm = EditForm

const EMPTY_CREATE: CreateForm = {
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
  const [providers, setProviders] = useState<ProviderListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const [showCreate, setShowCreate] = useState(false)
  const [viewProvider, setViewProvider] = useState<ProviderAdminDetail | null>(null)
  const [editProvider, setEditProvider] = useState<ProviderAdminDetail | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProviderListItem | null>(null)

  const [createForm, setCreateForm] = useState<CreateForm>(EMPTY_CREATE)
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({})
  const [isCreating, setIsCreating] = useState(false)
  const [createdToggleUrl, setCreatedToggleUrl] = useState<string | null>(null)

  const [editForm, setEditForm] = useState<EditForm | null>(null)
  const [editErrors, setEditErrors] = useState<Record<string, string>>({})
  const [isSavingEdit, setIsSavingEdit] = useState(false)

  const [isDeleting, setIsDeleting] = useState(false)
  const [reactivateTarget, setReactivateTarget] = useState<ProviderListItem | null>(null)
  const [isReactivating, setIsReactivating] = useState(false)

  const refresh = useCallback(() => setTick((t) => t + 1), [])
  const { providerEventTick } = useRealtimeTick()

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch('/api/dashboard/providers?active=false')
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
  }, [tick, providerEventTick])

  async function fetchDetail(id: string): Promise<ProviderAdminDetail | null> {
    const res = await fetch(`/api/dashboard/providers/${id}`)
    if (!res.ok) return null
    return res.json()
  }

  async function openView(id: string) {
    const detail = await fetchDetail(id)
    if (detail) setViewProvider(detail)
  }

  async function openEdit(id: string) {
    const detail = await fetchDetail(id)
    if (!detail) return
    setEditProvider(detail)
    setEditForm({
      practice_name: detail.practice_name,
      dentist_first: detail.dentist_first,
      dentist_last: detail.dentist_last,
      phone: detail.phone,
      email: detail.email,
      address_street: detail.address_street,
      address_city: detail.address_city,
      address_state: detail.address_state,
      address_zip: detail.address_zip,
      service_radius_miles: String(detail.service_radius_miles),
      emergency_services: detail.emergency_services,
      accepts_new_patients: detail.accepts_new_patients,
      availability_notes: detail.availability_notes ?? '',
    })
    setEditErrors({})
  }

  function setCreateField<K extends keyof CreateForm>(key: K, val: CreateForm[K]) {
    setCreateForm((f) => ({ ...f, [key]: val }))
    setCreateErrors((e) => ({ ...e, [key]: '' }))
  }

  function toggleCreateService(val: string) {
    setCreateForm((f) => ({
      ...f,
      emergency_services: f.emergency_services.includes(val)
        ? f.emergency_services.filter((s) => s !== val)
        : [...f.emergency_services, val],
    }))
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setIsCreating(true)
    setCreateErrors({})
    setCreatedToggleUrl(null)

    const payload = {
      ...createForm,
      service_radius_miles: parseInt(createForm.service_radius_miles, 10) || 10,
    }

    try {
      const res = await fetch('/api/dashboard/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json()
      if (!res.ok) {
        if (res.status === 422 && body.fields) setCreateErrors(body.fields)
        else setCreateErrors({ practice_name: body.error ?? 'Creation failed' })
        return
      }
      setCreatedToggleUrl(body.availability_toggle_url)
      setCreateForm(EMPTY_CREATE)
      refresh()
    } catch {
      setCreateErrors({ practice_name: 'Network error. Please try again.' })
    } finally {
      setIsCreating(false)
    }
  }

  function setEditField<K extends keyof EditForm>(key: K, val: EditForm[K]) {
    setEditForm((f) => (f ? { ...f, [key]: val } : f))
    setEditErrors((e) => ({ ...e, [key]: '' }))
  }

  function toggleEditService(val: string) {
    setEditForm((f) => {
      if (!f) return f
      return {
        ...f,
        emergency_services: f.emergency_services.includes(val)
          ? f.emergency_services.filter((s) => s !== val)
          : [...f.emergency_services, val],
      }
    })
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault()
    if (!editProvider || !editForm) return
    setIsSavingEdit(true)
    setEditErrors({})

    const payload = {
      ...editForm,
      service_radius_miles: parseInt(editForm.service_radius_miles, 10) || 10,
      availability_notes: editForm.availability_notes || undefined,
    }

    try {
      const res = await fetch(`/api/dashboard/providers/${editProvider.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json()
      if (!res.ok) {
        if (res.status === 422 && body.fields) setEditErrors(body.fields)
        else setEditErrors({ practice_name: body.error ?? 'Update failed' })
        return
      }
      setEditProvider(null)
      setEditForm(null)
      refresh()
    } catch {
      setEditErrors({ practice_name: 'Network error. Please try again.' })
    } finally {
      setIsSavingEdit(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setIsDeleting(true)
    try {
      await fetch(`/api/dashboard/providers/${deleteTarget.id}`, { method: 'DELETE' })
      setDeleteTarget(null)
      refresh()
    } catch {
      // refresh shows current state
    } finally {
      setIsDeleting(false)
    }
  }

  async function handleReactivate() {
    if (!reactivateTarget) return
    setIsReactivating(true)
    try {
      await fetch(`/api/dashboard/providers/${reactivateTarget.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: true }),
      })
      setReactivateTarget(null)
      refresh()
    } catch {
      // refresh shows current state
    } finally {
      setIsReactivating(false)
    }
  }

  return (
    <div>
      {/* Main card */}
      <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">

        {/* Card header: count + add button */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-gray-100">
          <p className="text-xs sm:text-sm text-gray-600">
            {loading ? 'Loading…' : `${providers.length} provider${providers.length !== 1 ? 's' : ''}`}
          </p>
          <button
            onClick={() => { setShowCreate(true); setCreatedToggleUrl(null); setCreateErrors({}) }}
            className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            + Add provider
          </button>
        </div>

        {/* Provider list (error + mobile cards + desktop table) */}
        {error && (
          <div className="flex items-center justify-between px-4 py-3 bg-red-50/80 backdrop-blur-sm border-b border-red-200">
            <p className="text-sm text-red-700">{error}</p>
            <button onClick={refresh} className="text-sm font-medium text-red-700 underline">Retry</button>
          </div>
        )}

        {/* ── Mobile cards ──────────────────────────────────────────────── */}
        <div className="divide-y divide-white/50 md:hidden">
          {loading && providers.length === 0 ? (
            <div className="py-10 text-center text-xs sm:text-sm text-gray-600">Loading…</div>
          ) : providers.length === 0 ? (
            <div className="py-10 text-center text-xs sm:text-sm text-gray-600">No providers yet. Add one above.</div>
          ) : (
            providers.map((p) => (
              <div key={p.id} className={`px-4 py-4 hover:bg-white/60 transition-colors ${!p.active ? 'opacity-50' : ''} ${p.stale ? 'bg-amber-50/60' : ''}`}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <p className="font-semibold text-gray-800 text-sm">
                      {p.practice_name}
                      {!p.active && <span className="ml-1.5 text-xs font-normal text-gray-400">(inactive)</span>}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">Dr. {p.dentist_first} {p.dentist_last} · {p.address_city}, {p.address_state}</p>
                    {p.available_updated_at && (
                      <p className="text-xs mt-0.5">
                        <span className="text-gray-400">Updated </span>
                        <RelativeTime iso={p.available_updated_at} stale={p.stale} />
                      </p>
                    )}
                  </div>
                  <AvailabilityBadge available={p.available} stale={p.stale} />
                </div>
                <div className="flex flex-wrap gap-1 mb-3">
                  {p.emergency_services.slice(0, 3).map((s) => (
                    <span key={s} className="rounded-full bg-teal-500 text-white border border-teal-400 px-2 py-0.5 text-xs font-medium">
                      {SERVICE_LABEL[s] ?? s}
                    </span>
                  ))}
                  {p.emergency_services.length > 3 && (
                    <span className="rounded-full bg-slate-200 text-slate-700 border border-slate-300 px-2 py-0.5 text-xs font-medium">+{p.emergency_services.length - 3}</span>
                  )}
                </div>
                <div className="flex gap-3">
                  <button onClick={() => openView(p.id)} className="flex-1 rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 py-2 text-xs font-semibold text-gray-600 hover:bg-white/90 transition-all duration-200" style={{ minHeight: '36px' }}>
                    View
                  </button>
                  <button onClick={() => openEdit(p.id)} className="flex-1 rounded-xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 py-2 text-xs font-semibold text-teal-700 hover:from-teal-100 hover:to-emerald-100 transition-all duration-200" style={{ minHeight: '36px' }}>
                    Edit
                  </button>
                  {p.active ? (
                    <button onClick={() => setDeleteTarget(p)} className="rounded-xl bg-gradient-to-r from-red-50 to-red-100 border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:from-red-100 hover:to-red-200 transition-all duration-200" style={{ minHeight: '36px' }}>
                      Deactivate
                    </button>
                  ) : (
                    <button onClick={() => setReactivateTarget(p)} className="rounded-xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 px-3 py-2 text-xs font-semibold text-teal-700 hover:from-teal-100 hover:to-emerald-100 transition-all duration-200" style={{ minHeight: '36px' }}>
                      Activate
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* ── Desktop table ──────────────────────────────────────────────── */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm" aria-label="Providers">
            <thead>
              <tr className="border-b border-white/50 bg-white/40 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                <th className="px-4 py-3">Practice</th>
                <th className="px-4 py-3">Dentist</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Radius</th>
                <th className="px-4 py-3">Services</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/40">
              {loading && providers.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-600 text-xs sm:text-sm">Loading…</td></tr>
              ) : providers.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-600 text-xs sm:text-sm">No providers yet. Add one above.</td></tr>
              ) : (
                providers.map((p) => (
                  <tr key={p.id} className={`hover:bg-white/60 transition-colors ${!p.active ? 'opacity-50' : ''} ${p.stale ? 'bg-amber-50/60' : ''}`}>
                    <td className="px-4 py-3 font-medium text-gray-800">
                      {p.practice_name}
                      {!p.active && <span className="ml-1.5 text-xs text-gray-400">(inactive)</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-600">Dr. {p.dentist_first} {p.dentist_last}</td>
                    <td className="px-4 py-3 text-gray-600">{p.address_city}, {p.address_state}</td>
                    <td className="px-4 py-3 text-gray-600">{p.service_radius_miles} mi</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.emergency_services.slice(0, 2).map((s) => (
                          <span key={s} className="rounded-full bg-teal-500 text-white border border-teal-400 px-2 py-0.5 text-xs font-medium">{SERVICE_LABEL[s] ?? s}</span>
                        ))}
                        {p.emergency_services.length > 2 && (
                          <span className="rounded-full bg-slate-200 text-slate-700 border border-slate-300 px-2 py-0.5 text-xs font-medium">+{p.emergency_services.length - 2}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3"><AvailabilityBadge available={p.available} stale={p.stale} /></td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      {p.available_updated_at ? <RelativeTime iso={p.available_updated_at} stale={p.stale} /> : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 justify-end">
                        <button onClick={() => openView(p.id)} className="text-xs font-medium text-gray-500 hover:text-gray-700 transition">View</button>
                        <button onClick={() => openEdit(p.id)} className="text-xs font-medium text-teal-600 hover:text-teal-800 transition">Edit</button>
                        {p.active ? (
                          <button onClick={() => setDeleteTarget(p)} className="text-xs font-medium text-red-500 hover:text-red-700 transition">Deactivate</button>
                        ) : (
                          <button onClick={() => setReactivateTarget(p)} className="text-xs font-medium text-teal-600 hover:text-teal-800 transition">Activate</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View slide-over */}
      {viewProvider && (
        <SlideOver title={viewProvider.practice_name} onClose={() => setViewProvider(null)}>
          <dl className="space-y-4">
            <DetailField label="Dentist" value={`Dr. ${viewProvider.dentist_first} ${viewProvider.dentist_last}`} />
            <DetailField label="Phone" value={viewProvider.phone} />
            <DetailField label="Email" value={viewProvider.email} />
            <DetailField label="Address" value={`${viewProvider.address_street}, ${viewProvider.address_city}, ${viewProvider.address_state} ${viewProvider.address_zip}`} />
            <DetailField label="Service Radius" value={`${viewProvider.service_radius_miles} miles`} />
            <DetailField label="Accepts New Patients" value={viewProvider.accepts_new_patients ? 'Yes' : 'No'} />
            <div>
              <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1.5">Emergency Services</dt>
              <div className="flex flex-wrap gap-1.5">
                {viewProvider.emergency_services.map((s) => (
                  <span key={s} className="rounded-full bg-teal-500 text-white border border-teal-400 px-2.5 py-0.5 text-xs font-medium">
                    {SERVICE_LABEL[s] ?? s}
                  </span>
                ))}
              </div>
            </div>
            <DetailField label="Availability Notes" value={viewProvider.availability_notes ?? '—'} />
            <DetailField
              label="Availability Status"
              value={viewProvider.available ? (viewProvider.stale ? 'Available (stale — not confirmed in 8h+)' : 'Available') : 'Unavailable'}
            />
            <DetailField
              label="Added"
              value={new Date(viewProvider.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            />
          </dl>
        </SlideOver>
      )}

      {/* Create slide-over */}
      {showCreate && (
        <SlideOver title="New Provider" onClose={() => { setShowCreate(false); setCreateForm(EMPTY_CREATE); setCreateErrors({}) }}>
          {createdToggleUrl && (
            <div className="mb-4 rounded-xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 px-4 py-3">
              <p className="text-sm font-medium text-teal-800">Provider created successfully!</p>
            </div>
          )}
          <form onSubmit={handleCreate} noValidate className="space-y-4">
            <ProviderFormFields
              uid={`${uid}-create`}
              form={createForm}
              errors={createErrors}
              showAddress
              onField={(k, v) => setCreateField(k as keyof CreateForm, v as never)}
              onToggleService={toggleCreateService}
            />
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={isCreating} className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed">
                {isCreating ? 'Creating…' : 'Create provider'}
              </button>
              <button type="button" onClick={() => { setShowCreate(false); setCreateForm(EMPTY_CREATE); setCreateErrors({}) }} className="rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-white/90 transition-all duration-200">
                Cancel
              </button>
            </div>
          </form>
        </SlideOver>
      )}

      {/* Edit slide-over */}
      {editProvider && editForm && (
        <SlideOver title={`Edit: ${editProvider.practice_name}`} onClose={() => { setEditProvider(null); setEditForm(null) }}>
          <form onSubmit={handleEditSave} noValidate className="space-y-4">
            <ProviderFormFields
              uid={`${uid}-edit`}
              form={editForm}
              errors={editErrors}
              showAddress
              onField={(k, v) => setEditField(k as keyof EditForm, v as never)}
              onToggleService={toggleEditService}
            />
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={isSavingEdit} className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-60">
                {isSavingEdit ? 'Saving…' : 'Save changes'}
              </button>
              <button type="button" onClick={() => { setEditProvider(null); setEditForm(null) }} className="rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-white/90 transition-all duration-200">
                Cancel
              </button>
            </div>
          </form>
        </SlideOver>
      )}

      {/* Reactivate confirmation modal */}
      {reactivateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" role="dialog" aria-modal="true" aria-labelledby="reactivate-title">
          <div className="w-full max-w-sm rounded-2xl bg-white/95 backdrop-blur-md border border-white/50 p-6 shadow-2xl">
            <h3 id="reactivate-title" className="text-base font-semibold text-gray-900 mb-2">Reactivate provider?</h3>
            <p className="text-sm text-gray-600 mb-5">
              <strong>{reactivateTarget.practice_name}</strong> will be marked active and will appear in new matches again.
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setReactivateTarget(null)} className="rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-white/90 transition-all duration-200">
                Cancel
              </button>
              <button onClick={handleReactivate} disabled={isReactivating} className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-60">
                {isReactivating ? 'Activating…' : 'Activate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] px-4" role="dialog" aria-modal="true" aria-labelledby="delete-title">
          <div className="w-full max-w-sm rounded-2xl bg-white/95 backdrop-blur-md border border-white/50 p-6 shadow-2xl">
            <h3 id="delete-title" className="text-base font-semibold text-gray-900 mb-2">Deactivate provider?</h3>
            <p className="text-sm text-gray-600 mb-5">
              <strong>{deleteTarget.practice_name}</strong> will be marked inactive and won&apos;t appear in new matches. You can re-activate it by editing.
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeleteTarget(null)} className="rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-white/90 transition-all duration-200">
                Cancel
              </button>
              <button onClick={handleDelete} disabled={isDeleting} className="rounded-xl bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-60">
                {isDeleting ? 'Deactivating…' : 'Deactivate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Shared form fields ─────────────────────────────────────────────────────────

function ProviderFormFields({
  uid,
  form,
  errors,
  showAddress,
  onField,
  onToggleService,
}: {
  uid: string
  form: Record<string, unknown>
  errors: Record<string, string>
  showAddress: boolean
  onField: (key: string, value: unknown) => void
  onToggleService: (val: string) => void
}) {
  const services = form.emergency_services as string[]

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id={`${uid}-practice_name`} label="Practice name" required error={errors.practice_name} className="sm:col-span-2">
          <input id={`${uid}-practice_name`} type="text" value={form.practice_name as string} onChange={(e) => onField('practice_name', e.target.value)} className={inputCls(!!errors.practice_name)} />
        </FormField>

        <FormField id={`${uid}-dentist_first`} label="First name" required error={errors.dentist_first}>
          <input id={`${uid}-dentist_first`} type="text" value={form.dentist_first as string} onChange={(e) => onField('dentist_first', e.target.value)} className={inputCls(!!errors.dentist_first)} />
        </FormField>

        <FormField id={`${uid}-dentist_last`} label="Last name" required error={errors.dentist_last}>
          <input id={`${uid}-dentist_last`} type="text" value={form.dentist_last as string} onChange={(e) => onField('dentist_last', e.target.value)} className={inputCls(!!errors.dentist_last)} />
        </FormField>

        <FormField id={`${uid}-phone`} label="Phone" required error={errors.phone}>
          <input id={`${uid}-phone`} type="tel" placeholder="+13105551234" value={form.phone as string} onChange={(e) => onField('phone', e.target.value)} className={inputCls(!!errors.phone)} />
        </FormField>

        <FormField id={`${uid}-email`} label="Email" required error={errors.email}>
          <input id={`${uid}-email`} type="email" value={form.email as string} onChange={(e) => onField('email', e.target.value)} className={inputCls(!!errors.email)} />
        </FormField>

        {showAddress && (
          <>
            <FormField id={`${uid}-address_street`} label="Street" required error={errors.address_street} className="sm:col-span-2">
              <input id={`${uid}-address_street`} type="text" value={(form.address_street as string) ?? ''} onChange={(e) => onField('address_street', e.target.value)} className={inputCls(!!errors.address_street)} />
            </FormField>
            <FormField id={`${uid}-address_city`} label="City" required error={errors.address_city}>
              <input id={`${uid}-address_city`} type="text" value={(form.address_city as string) ?? ''} onChange={(e) => onField('address_city', e.target.value)} className={inputCls(!!errors.address_city)} />
            </FormField>
            <div className="grid grid-cols-2 gap-2">
              <FormField id={`${uid}-address_state`} label="State" required error={errors.address_state}>
                <input id={`${uid}-address_state`} type="text" maxLength={2} placeholder="CA" value={(form.address_state as string) ?? ''} onChange={(e) => onField('address_state', e.target.value.toUpperCase())} className={inputCls(!!errors.address_state)} />
              </FormField>
              <FormField id={`${uid}-address_zip`} label="ZIP" required error={errors.address_zip}>
                <input id={`${uid}-address_zip`} type="text" inputMode="numeric" maxLength={5} value={(form.address_zip as string) ?? ''} onChange={(e) => onField('address_zip', e.target.value.replace(/\D/g, ''))} className={inputCls(!!errors.address_zip)} />
              </FormField>
            </div>
          </>
        )}

        <FormField id={`${uid}-service_radius_miles`} label="Service radius (miles)" required error={errors.service_radius_miles}>
          <input id={`${uid}-service_radius_miles`} type="number" min={1} max={100} value={form.service_radius_miles as string} onChange={(e) => onField('service_radius_miles', e.target.value)} className={inputCls(!!errors.service_radius_miles)} />
        </FormField>

        <FormField id={`${uid}-availability_notes`} label="Availability notes" error={errors.availability_notes}>
          <input id={`${uid}-availability_notes`} type="text" maxLength={500} placeholder="e.g. Mon–Fri 9 AM–5 PM" value={form.availability_notes as string} onChange={(e) => onField('availability_notes', e.target.value)} className={inputCls(false)} />
        </FormField>
      </div>

      <fieldset>
        <legend className="block text-sm font-medium text-gray-700 mb-2">
          Emergency services <span className="text-red-500">*</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {EMERGENCY_SERVICE_OPTIONS.map(({ value, label }) => (
            <label key={value} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 ${services.includes(value) ? 'border-teal-500 bg-teal-500 text-white' : 'border-slate-200 bg-white/70 text-slate-600 hover:border-slate-300 backdrop-blur-sm'}`}>
              <input type="checkbox" className="sr-only" checked={services.includes(value)} onChange={() => onToggleService(value)} />
              {label}
            </label>
          ))}
        </div>
        {errors.emergency_services && <p className="mt-1 text-sm text-red-600">{errors.emergency_services}</p>}
      </fieldset>

      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
        <input type="checkbox" checked={form.accepts_new_patients as boolean} onChange={(e) => onField('accepts_new_patients', e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500" />
        Accepts new patients
      </label>
    </>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SlideOver({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-md bg-white shadow-2xl flex flex-col h-full overflow-hidden">
        <div className="flex items-center justify-between bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-5 py-4 shrink-0">
          <h2 className="text-base font-semibold text-white truncate">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-300 hover:text-white hover:bg-white/10 transition">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

function RelativeTime({ iso, stale }: { iso: string; stale: boolean }) {
  const date = new Date(iso)
  const diffMs = Date.now() - date.getTime()
  const diffMins = Math.floor(diffMs / 60_000)
  let label: string
  if (diffMins < 1) label = 'Just now'
  else if (diffMins < 60) label = `${diffMins}m ago`
  else if (diffMins < 1440) label = `${Math.floor(diffMins / 60)}h ago`
  else label = `${Math.floor(diffMins / 1440)}d ago`

  return (
    <span className={stale ? 'font-semibold text-amber-700' : ''} title={date.toLocaleString()}>
      {label}
    </span>
  )
}

function AvailabilityBadge({ available, stale }: { available: boolean; stale: boolean }) {
  if (!available) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-300 text-slate-700 border border-slate-400 px-3 py-1 text-xs font-semibold shadow-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-500" aria-hidden="true" />
        Unavailable
      </span>
    )
  }
  if (stale) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 text-amber-900 border border-amber-300 px-3 py-1 text-xs font-semibold shadow-sm" title="Available status not confirmed in 8+ hours">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-700" aria-hidden="true" />
        Available · Stale
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500 text-white border border-teal-400 px-3 py-1 text-xs font-semibold shadow-sm">
      <span className="h-1.5 w-1.5 rounded-full bg-white/70" aria-hidden="true" />
      Available
    </span>
  )
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-800 break-words">{value}</dd>
    </div>
  )
}

function inputCls(hasError: boolean) {
  return `mt-1 block w-full rounded-lg border px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 ${hasError ? 'border-red-400 bg-red-50' : 'border-slate-300 bg-white'}`
}

function FormField({ id, label, required, error, className, children }: {
  id: string
  label: string
  required?: boolean
  error?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}{required && <span className="ml-0.5 text-red-500" aria-hidden="true">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}
