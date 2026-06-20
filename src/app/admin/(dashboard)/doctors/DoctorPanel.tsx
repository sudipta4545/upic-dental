'use client'

import { useEffect, useRef, useState } from 'react'
import { Input } from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import type { DoctorListItem } from '@/types'

type ActiveFilter = 'all' | 'active' | 'inactive'

interface ProviderOption { id: string; practice_name: string }

interface CreateForm { provider_id: string; first_name: string; last_name: string }
interface EditForm {
  first_name: string
  last_name: string
  phone: string
  dob: string
  sex: string
  specialties: string[]
  accepting_emergency_cases: boolean
}

const DENTAL_SPECIALTIES = [
  'General Dentistry', 'Orthodontics', 'Periodontics', 'Endodontics',
  'Oral Surgery', 'Pediatric Dentistry', 'Prosthodontics', 'Cosmetic Dentistry',
]

const EMPTY_EDIT: EditForm = {
  first_name: '', last_name: '', phone: '', dob: '', sex: '',
  specialties: [], accepting_emergency_cases: true,
}

const EMPTY_CREATE: CreateForm = { provider_id: '', first_name: '', last_name: '' }

// ── Slide-over shell ──────────────────────────────────────────────────────────

function SlideOver({ title, subtitle, onClose, children, footer }: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  footer: React.ReactNode
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function handleKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div ref={panelRef} className="relative flex w-full max-w-lg flex-col shadow-2xl overflow-hidden" style={{ background: '#f8fafc' }}>
        <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-5 pt-5 pb-10 shrink-0">
          <div className="absolute -top-6 -right-6 h-32 w-32 rounded-full bg-white/10 blur-xl" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3 relative">
            <div>
              <p className="text-slate-300 text-[10px] font-bold uppercase tracking-widest mb-1">Doctor Management</p>
              <p className="text-xl font-bold text-white">{title}</p>
              {subtitle && <p className="mt-0.5 text-slate-400 text-sm">{subtitle}</p>}
            </div>
            <button onClick={onClose} aria-label="Close" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white hover:bg-white/30 transition">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto -mt-6 px-4 pt-4 pb-6 space-y-4">
          {children}
        </div>
        <div className="shrink-0 border-t border-gray-100 bg-white px-4 py-3 flex gap-2.5">
          {footer}
        </div>
      </div>
    </div>
  )
}

// ── Field helpers ─────────────────────────────────────────────────────────────

function FormField({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

// ── Status pill ───────────────────────────────────────────────────────────────

function StatusPill({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide shadow-sm border ${
      active ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-slate-400 text-white border-slate-300'
    }`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

// ── Main panel ────────────────────────────────────────────────────────────────

export default function DoctorPanel() {
  const [doctors, setDoctors]           = useState<DoctorListItem[]>([])
  const [providers, setProviders]       = useState<ProviderOption[]>([])
  const [loading, setLoading]           = useState(true)
  const [error, setError]               = useState<string | null>(null)
  const [success, setSuccess]           = useState<string | null>(null)
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('all')

  const [showCreate, setShowCreate]       = useState(false)
  const [createForm, setCreateForm]       = useState<CreateForm>(EMPTY_CREATE)
  const [createErrors, setCreateErrors]   = useState<Record<string, string>>({})
  const [isCreating, setIsCreating]       = useState(false)

  const [editDoctor, setEditDoctor]       = useState<DoctorListItem | null>(null)
  const [editForm, setEditForm]           = useState<EditForm>(EMPTY_EDIT)
  const [editErrors, setEditErrors]       = useState<Record<string, string>>({})
  const [isSavingEdit, setIsSavingEdit]   = useState(false)
  const [editLoading, setEditLoading]     = useState(false)

  const [deleteTarget, setDeleteTarget]         = useState<DoctorListItem | null>(null)
  const [reactivateTarget, setReactivateTarget] = useState<DoctorListItem | null>(null)
  const [isToggling, setIsToggling]             = useState(false)

  // ── Load ────────────────────────────────────────────────────────────────────

  async function loadDoctors() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/dashboard/doctors?active=false')
      if (res.ok) {
        setDoctors(await res.json())
      } else {
        setError('Failed to load doctors')
      }
    } catch {
      setError('Network error — could not load doctors')
    } finally {
      setLoading(false)
    }
  }

  async function loadProviders() {
    try {
      const res = await fetch('/api/dashboard/providers')
      if (res.ok) {
        const data = await res.json()
        const raw = (data.providers ?? data) as Array<{ id: string; practice_name: string }>
        setProviders(raw.map(p => ({ id: p.id, practice_name: p.practice_name })))
      }
    } catch { /* non-fatal */ }
  }

  useEffect(() => {
    void loadDoctors()
    void loadProviders()
  }, [])

  // ── Create ──────────────────────────────────────────────────────────────────

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreateErrors({})
    setIsCreating(true)
    try {
      const res = await fetch('/api/dashboard/doctors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createForm),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.fields) setCreateErrors(data.fields as Record<string, string>)
        else setError(typeof data.error === 'string' ? data.error : 'Failed to create doctor')
        return
      }
      setDoctors(prev => [data as DoctorListItem, ...prev])
      setSuccess(`Dr. ${(data as DoctorListItem).first_name} ${(data as DoctorListItem).last_name} added`)
      setShowCreate(false)
      setCreateForm(EMPTY_CREATE)
    } catch {
      setError('Network error — please try again')
    } finally {
      setIsCreating(false)
    }
  }

  // ── Edit ────────────────────────────────────────────────────────────────────

  async function openEdit(doc: DoctorListItem) {
    setEditDoctor(doc)
    setEditForm({ ...EMPTY_EDIT, first_name: doc.first_name, last_name: doc.last_name })
    setEditErrors({})
    setEditLoading(true)
    try {
      const res = await fetch(`/api/dashboard/doctors/${doc.id}`)
      if (res.ok) {
        const d = await res.json() as {
          first_name: string; last_name: string; phone: string | null
          dob: string | null; sex: string | null; specialties: string[]
          accepting_emergency_cases: boolean
        }
        setEditForm({
          first_name: d.first_name,
          last_name: d.last_name,
          phone: d.phone ?? '',
          dob: d.dob ?? '',
          sex: d.sex ?? '',
          specialties: d.specialties ?? [],
          accepting_emergency_cases: d.accepting_emergency_cases ?? true,
        })
      }
    } catch { /* keep defaults */ }
    finally { setEditLoading(false) }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editDoctor) return
    setEditErrors({})
    setIsSavingEdit(true)
    try {
      const payload = {
        first_name: editForm.first_name,
        last_name: editForm.last_name,
        phone: editForm.phone.trim() || null,
        dob: editForm.dob || null,
        sex: editForm.sex || null,
        specialties: editForm.specialties,
        accepting_emergency_cases: editForm.accepting_emergency_cases,
      }
      const res = await fetch(`/api/dashboard/doctors/${editDoctor.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.fields) setEditErrors(data.fields as Record<string, string>)
        else setError(typeof data.error === 'string' ? data.error : 'Failed to update doctor')
        return
      }
      setDoctors(prev => prev.map(d => d.id === editDoctor.id
        ? { ...d, first_name: editForm.first_name, last_name: editForm.last_name }
        : d
      ))
      setSuccess(`Dr. ${editForm.first_name} ${editForm.last_name} updated`)
      setEditDoctor(null)
    } catch {
      setError('Network error — please try again')
    } finally {
      setIsSavingEdit(false)
    }
  }

  // ── Toggle active ────────────────────────────────────────────────────────────

  async function handleToggle(doc: DoctorListItem, active: boolean) {
    setIsToggling(true)
    try {
      const res = await fetch(`/api/dashboard/doctors/${doc.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      })
      if (!res.ok) { setError('Failed to update doctor'); return }
      setDoctors(prev => prev.map(d => d.id === doc.id ? { ...d, active } : d))
      setSuccess(`Dr. ${doc.first_name} ${doc.last_name} ${active ? 'reactivated' : 'deactivated'}`)
    } catch {
      setError('Network error — please try again')
    } finally {
      setIsToggling(false)
      setDeleteTarget(null)
      setReactivateTarget(null)
    }
  }

  // ── Filtered list ────────────────────────────────────────────────────────────

  const filtered = activeFilter === 'all'
    ? doctors
    : doctors.filter(d => activeFilter === 'active' ? d.active : !d.active)

  const counts = {
    all: doctors.length,
    active: doctors.filter(d => d.active).length,
    inactive: doctors.filter(d => !d.active).length,
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <>
      {/* Status banner */}
      {(error || success) && (
        <div
          role="alert"
          aria-live="polite"
          onClick={() => { setError(null); setSuccess(null) }}
          className={`mb-4 cursor-pointer rounded-xl px-4 py-3 text-sm font-medium ${
            error ? 'bg-red-50 text-red-700 ring-1 ring-red-200' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
          }`}
        >
          {error ?? success}
        </div>
      )}

      <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80 overflow-hidden">

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-base font-semibold text-slate-800">
              All doctors
              <span className="ml-2 text-sm font-normal text-slate-400 tabular-nums">{doctors.length}</span>
            </h2>
            {/* Filter pills */}
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'active', 'inactive'] as ActiveFilter[]).map(f => (
                <button
                  key={f}
                  onClick={() => setActiveFilter(f)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
                    activeFilter === f
                      ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-800 border border-slate-200'
                  }`}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                  <span className="ml-1.5 tabular-nums opacity-70">{counts[f]}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => { setError(null); setSuccess(null); setShowCreate(true) }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-teal-400 hover:to-emerald-500"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add doctor
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="space-y-3 px-5 py-5">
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
          <p className="px-5 py-6 text-sm text-slate-500">
            {activeFilter === 'all' ? 'No doctors found.' : `No ${activeFilter} doctors.`}
          </p>
        ) : (
          <>
            {/* Mobile cards */}
            <ul role="list" className="divide-y divide-slate-100 md:hidden">
              {filtered.map(doc => (
                <li key={doc.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">Dr. {doc.first_name} {doc.last_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{doc.practice_name}</p>
                    </div>
                    <StatusPill active={doc.active} />
                  </div>
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => { setError(null); setSuccess(null); openEdit(doc) }}
                      className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 ring-1 ring-slate-200 transition"
                    >
                      Edit
                    </button>
                    {doc.active ? (
                      <button
                        onClick={() => { setError(null); setSuccess(null); setDeleteTarget(doc) }}
                        className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 ring-1 ring-red-200 transition"
                      >
                        Deactivate
                      </button>
                    ) : (
                      <button
                        onClick={() => { setError(null); setSuccess(null); setReactivateTarget(doc) }}
                        className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 ring-1 ring-emerald-200 transition"
                      >
                        Reactivate
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-bold uppercase tracking-widest text-slate-400">
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Practice</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Added</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map(doc => (
                    <tr key={doc.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3.5">
                        <span className="font-semibold text-slate-800">Dr. {doc.first_name} {doc.last_name}</span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{doc.practice_name}</td>
                      <td className="px-5 py-3.5">
                        <StatusPill active={doc.active} />
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums text-xs">
                        {new Date(doc.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => { setError(null); setSuccess(null); openEdit(doc) }}
                            className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 ring-1 ring-slate-200 transition"
                          >
                            Edit
                          </button>
                          {doc.active ? (
                            <button
                              onClick={() => { setError(null); setSuccess(null); setDeleteTarget(doc) }}
                              className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 ring-1 ring-red-200 transition"
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              onClick={() => { setError(null); setSuccess(null); setReactivateTarget(doc) }}
                              className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 ring-1 ring-emerald-200 transition"
                            >
                              Reactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* ── Create slide-over ─────────────────────────────────────────────────── */}
      {showCreate && (
        <SlideOver
          title="Add doctor"
          subtitle="Add a new doctor to a practice."
          onClose={() => { setShowCreate(false); setCreateForm(EMPTY_CREATE); setCreateErrors({}) }}
          footer={
            <>
              <button
                type="submit"
                form="create-doctor-form"
                disabled={isCreating}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-teal-400 hover:to-emerald-500 disabled:opacity-60"
              >
                {isCreating ? (
                  <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />Adding…</>
                ) : 'Add doctor'}
              </button>
              <button
                type="button"
                onClick={() => { setShowCreate(false); setCreateForm(EMPTY_CREATE); setCreateErrors({}) }}
                className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
            </>
          }
        >
          <form id="create-doctor-form" onSubmit={handleCreate} noValidate className="space-y-4">
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Practice</p>
              <FormField label="Practice" error={createErrors.provider_id}>
                <Select
                  id="cd-provider"
                  value={createForm.provider_id}
                  onChange={val => setCreateForm(p => ({ ...p, provider_id: val }))}
                  options={providers.map(p => ({ value: p.id, label: p.practice_name }))}
                  placeholder="Select a practice…"
                  invalid={!!createErrors.provider_id}
                />
              </FormField>
            </div>
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Doctor info</p>
              <FormField label="First name" error={createErrors.first_name}>
                <Input
                  type="text"
                  autoComplete="given-name"
                  value={createForm.first_name}
                  onChange={e => setCreateForm(p => ({ ...p, first_name: e.target.value }))}
                  placeholder="Jane"
                  invalid={!!createErrors.first_name}
                  required
                />
              </FormField>
              <FormField label="Last name" error={createErrors.last_name}>
                <Input
                  type="text"
                  autoComplete="family-name"
                  value={createForm.last_name}
                  onChange={e => setCreateForm(p => ({ ...p, last_name: e.target.value }))}
                  placeholder="Smith"
                  invalid={!!createErrors.last_name}
                  required
                />
              </FormField>
            </div>
          </form>
        </SlideOver>
      )}

      {/* ── Edit slide-over ───────────────────────────────────────────────────── */}
      {editDoctor && (
        <SlideOver
          title="Edit doctor"
          subtitle={`Dr. ${editDoctor.first_name} ${editDoctor.last_name} · ${editDoctor.practice_name}`}
          onClose={() => { setEditDoctor(null); setEditErrors({}) }}
          footer={
            <>
              <button
                type="submit"
                form="edit-doctor-form"
                disabled={isSavingEdit}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-teal-400 hover:to-emerald-500 disabled:opacity-60"
              >
                {isSavingEdit ? (
                  <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />Saving…</>
                ) : 'Save changes'}
              </button>
              <button
                type="button"
                onClick={() => { setEditDoctor(null); setEditErrors({}) }}
                className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
            </>
          }
        >
          {editLoading ? (
            <div className="space-y-3 animate-pulse">
              {[...Array(4)].map((_, i) => <div key={i} className="h-10 rounded-xl bg-slate-100" />)}
            </div>
          ) : (
          <form id="edit-doctor-form" onSubmit={handleEdit} noValidate className="space-y-4">
            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Name</p>
              <FormField label="First name" error={editErrors.first_name}>
                <Input
                  type="text"
                  autoComplete="given-name"
                  value={editForm.first_name}
                  onChange={e => setEditForm(p => ({ ...p, first_name: e.target.value }))}
                  invalid={!!editErrors.first_name}
                  required
                />
              </FormField>
              <FormField label="Last name" error={editErrors.last_name}>
                <Input
                  type="text"
                  autoComplete="family-name"
                  value={editForm.last_name}
                  onChange={e => setEditForm(p => ({ ...p, last_name: e.target.value }))}
                  invalid={!!editErrors.last_name}
                  required
                />
              </FormField>
            </div>

            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Contact &amp; personal</p>
              <FormField label="Phone" error={editErrors.phone}>
                <Input
                  type="tel"
                  autoComplete="tel"
                  value={editForm.phone}
                  onChange={e => setEditForm(p => ({ ...p, phone: e.target.value }))}
                  placeholder="e.g. (555) 123-4567"
                  invalid={!!editErrors.phone}
                />
              </FormField>
              <FormField label="Date of birth" error={editErrors.dob}>
                <input
                  type="date"
                  value={editForm.dob}
                  onChange={e => setEditForm(p => ({ ...p, dob: e.target.value }))}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${editErrors.dob ? 'border-red-400 bg-red-50' : 'border-gray-300 bg-white'}`}
                />
              </FormField>
              <FormField label="Sex" error={editErrors.sex}>
                <Select
                  id="edit-sex"
                  value={editForm.sex}
                  onChange={val => setEditForm(p => ({ ...p, sex: val }))}
                  options={[
                    { value: 'male', label: 'Male' },
                    { value: 'female', label: 'Female' },
                    { value: 'other', label: 'Other' },
                    { value: 'prefer_not_to_say', label: 'Prefer not to say' },
                  ]}
                  placeholder="Select…"
                  invalid={!!editErrors.sex}
                />
              </FormField>
            </div>

            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4 space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Specialties</p>
              <div className="grid grid-cols-2 gap-2">
                {DENTAL_SPECIALTIES.map(s => (
                  <label key={s} className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editForm.specialties.includes(s)}
                      onChange={e => setEditForm(p => ({
                        ...p,
                        specialties: e.target.checked
                          ? [...p.specialties, s]
                          : p.specialties.filter(x => x !== s),
                      }))}
                      className="h-4 w-4 rounded border-gray-300 text-teal-500 focus:ring-teal-500"
                    />
                    <span className="text-sm text-slate-700">{s}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4">
              <label className="flex items-center justify-between cursor-pointer select-none">
                <div>
                  <p className="text-sm font-medium text-slate-700">Accepting emergency cases</p>
                  <p className="text-xs text-slate-400 mt-0.5">Eligible for urgent same-day referrals</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editForm.accepting_emergency_cases}
                  onClick={() => setEditForm(p => ({ ...p, accepting_emergency_cases: !p.accepting_emergency_cases }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 ${
                    editForm.accepting_emergency_cases ? 'bg-teal-500' : 'bg-slate-200'
                  }`}
                >
                  <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow ring-0 transition-transform ${
                    editForm.accepting_emergency_cases ? 'translate-x-5' : 'translate-x-0'
                  }`} />
                </button>
              </label>
            </div>
          </form>
          )}
        </SlideOver>
      )}

      {/* ── Deactivate confirm ────────────────────────────────────────────────── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setDeleteTarget(null)} aria-hidden="true" />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-2xl p-6 space-y-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 mx-auto">
              <svg className="h-6 w-6 text-red-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
            </div>
            <div className="text-center">
              <h3 className="text-base font-semibold text-slate-800">Deactivate doctor?</h3>
              <p className="mt-1 text-sm text-slate-500">
                Dr. {deleteTarget.first_name} {deleteTarget.last_name} will no longer appear in match results or case assignments.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => void handleToggle(deleteTarget, false)}
                disabled={isToggling}
                className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition disabled:opacity-60"
              >
                {isToggling ? 'Deactivating…' : 'Deactivate'}
              </button>
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Reactivate confirm ────────────────────────────────────────────────── */}
      {reactivateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setReactivateTarget(null)} aria-hidden="true" />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-2xl p-6 space-y-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 mx-auto">
              <svg className="h-6 w-6 text-emerald-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="text-center">
              <h3 className="text-base font-semibold text-slate-800">Reactivate doctor?</h3>
              <p className="mt-1 text-sm text-slate-500">
                Dr. {reactivateTarget.first_name} {reactivateTarget.last_name} will be available for case assignments again.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => void handleToggle(reactivateTarget, true)}
                disabled={isToggling}
                className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition disabled:opacity-60"
              >
                {isToggling ? 'Reactivating…' : 'Reactivate'}
              </button>
              <button
                onClick={() => setReactivateTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
