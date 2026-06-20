'use client'

import { useState, useEffect } from 'react'
import type { ProviderProfile, Doctor } from '@/types'
import { useLabels } from '@/lib/labelsContext'
import { Input } from '@/components/ui/Input'
import ActiveSessions from '@/components/ActiveSessions'

export default function ProviderSettingsPage() {
  const { serviceLabels } = useLabels()
  const allServices = Object.entries(serviceLabels).map(([value, label]) => ({ value, label }))
  const [profile, setProfile] = useState<ProviderProfile | null>(null)
  const [loading, setLoading] = useState(true)

  // profile edit
  const [editForm, setEditForm] = useState<Partial<ProviderProfile>>({})
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null)

  // doctors
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [doctorError, setDoctorError] = useState<string | null>(null)
  const [addFirst, setAddFirst] = useState('')
  const [addLast, setAddLast] = useState('')
  const [addSaving, setAddSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editFirst, setEditFirst] = useState('')
  const [editLast, setEditLast] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)

  // credentials
  const [credSection, setCredSection] = useState<'none' | 'password' | 'email'>('none')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [credSaving, setCredSaving] = useState(false)
  const [credError, setCredError] = useState<string | null>(null)
  const [credSuccess, setCredSuccess] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      fetch('/api/provider/me').then(r => r.json()),
      fetch('/api/provider/doctors').then(r => r.json()),
    ]).then(([data, docs]: [ProviderProfile, Doctor[]]) => {
      setProfile(data)
      setDoctors(docs)
      setEditForm({
        practice_name: data.practice_name,
        phone: data.phone,
        email: data.email,
        address_street: data.address_street,
        address_city: data.address_city,
        address_state: data.address_state,
        address_zip: data.address_zip,
        service_radius_miles: data.service_radius_miles,
        emergency_services: data.emergency_services,
        accepts_new_patients: data.accepts_new_patients,
      })
    }).finally(() => setLoading(false))
  }, [])

  async function handleProfileSave() {
    setProfileSaving(true)
    setProfileError(null)
    setProfileSuccess(null)
    try {
      const res = await fetch('/api/provider/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editForm,
          service_radius_miles: editForm.service_radius_miles ? Number(editForm.service_radius_miles) : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.issues?.[0]?.message ?? data?.error ?? 'Save failed')
      const refreshed = await fetch('/api/provider/me')
      if (refreshed.ok) setProfile(await refreshed.json())
      setProfileSuccess('Profile updated.')
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setProfileSaving(false)
    }
  }

  async function handleAddDoctor() {
    if (!addFirst.trim() || !addLast.trim()) return
    setAddSaving(true)
    setDoctorError(null)
    try {
      const res = await fetch('/api/provider/doctors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_name: addFirst.trim(), last_name: addLast.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed to add doctor')
      setDoctors(d => [...d, data as Doctor])
      setAddFirst('')
      setAddLast('')
    } catch (err) {
      setDoctorError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setAddSaving(false)
    }
  }

  function startEditDoctor(doc: Doctor) {
    setEditingId(doc.id)
    setEditFirst(doc.first_name)
    setEditLast(doc.last_name)
  }

  async function handleSaveDoctor(id: string) {
    if (!editFirst.trim() || !editLast.trim()) return
    setEditSaving(true)
    setDoctorError(null)
    try {
      const res = await fetch(`/api/provider/doctors/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_name: editFirst.trim(), last_name: editLast.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed to update doctor')
      setDoctors(d => d.map(x => x.id === id ? data as Doctor : x))
      setEditingId(null)
    } catch (err) {
      setDoctorError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setEditSaving(false)
    }
  }

  async function handleRemoveDoctor(id: string) {
    setRemovingId(id)
    setDoctorError(null)
    try {
      const res = await fetch(`/api/provider/doctors/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error === 'cannot_remove_last_doctor' ? 'At least one doctor is required.' : (data?.error ?? 'Failed to remove'))
      }
      setDoctors(d => d.filter(x => x.id !== id))
    } catch (err) {
      setDoctorError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setRemovingId(null)
    }
  }

  function openCredSection(section: 'password' | 'email') {
    setCredSection(section)
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setNewEmail(profile?.email ?? '')
    setCredError(null)
    setCredSuccess(null)
  }

  async function handleCredSave() {
    setCredError(null)
    if (credSection === 'password') {
      if (newPassword !== confirmPassword) { setCredError('New passwords do not match'); return }
      if (newPassword.length < 8) { setCredError('New password must be at least 8 characters'); return }
    }
    setCredSaving(true)
    try {
      const body = credSection === 'password'
        ? { type: 'password', current_password: currentPassword, new_password: newPassword }
        : { type: 'email', current_password: currentPassword, new_email: newEmail }
      const res = await fetch('/api/provider/me/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.message ?? data?.issues?.[0]?.message ?? 'Update failed')
      setCredSuccess(credSection === 'password' ? 'Password updated.' : `Login email changed to ${newEmail}.`)
      setCredSection('none')
    } catch (err) {
      setCredError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setCredSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center">
        <div className="w-14 h-14 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg">
          <svg className="h-7 w-7 animate-spin text-white" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="relative">
          <p className="text-slate-300 text-xs font-semibold uppercase tracking-widest mb-1">Provider Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Settings</h1>
          <p className="mt-1 text-slate-300 text-sm">Manage your practice info and login</p>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

        {/* ── Practice info ─────────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Practice Info</h2>
              <p className="text-xs text-gray-500">Update your practice details</p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {profileSuccess && (
              <div role="status" className="rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-3 text-sm font-medium text-teal-800">
                {profileSuccess}
              </div>
            )}
            {profileError && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {profileError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Practice name" value={editForm.practice_name ?? ''} onChange={v => setEditForm(f => ({ ...f, practice_name: v }))} className="sm:col-span-2" />
              <Field label="Phone (+1XXXXXXXXXX)" value={editForm.phone ?? ''} onChange={v => setEditForm(f => ({ ...f, phone: v }))} type="tel" />
              <Field label="Email" value={editForm.email ?? ''} onChange={v => setEditForm(f => ({ ...f, email: v }))} type="email" />
              <Field label="Street address" value={editForm.address_street ?? ''} onChange={v => setEditForm(f => ({ ...f, address_street: v }))} className="sm:col-span-2" />
              <Field label="City" value={editForm.address_city ?? ''} onChange={v => setEditForm(f => ({ ...f, address_city: v }))} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="State" value={editForm.address_state ?? ''} onChange={v => setEditForm(f => ({ ...f, address_state: v.toUpperCase().slice(0, 2) }))} maxLength={2} />
                <Field label="ZIP" value={editForm.address_zip ?? ''} onChange={v => setEditForm(f => ({ ...f, address_zip: v }))} maxLength={5} />
              </div>
              <Field label="Service radius (miles)" value={String(editForm.service_radius_miles ?? '')} onChange={v => setEditForm(f => ({ ...f, service_radius_miles: parseInt(v) || undefined }))} type="number" />
              <div className="flex items-center gap-3 pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editForm.accepts_new_patients ?? false}
                    onChange={e => setEditForm(f => ({ ...f, accepts_new_patients: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span className="text-sm font-medium text-gray-700">Accepting new patients</span>
                </label>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Emergency services</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {allServices.map(({ value, label }) => {
                  const checked = (editForm.emergency_services ?? []).includes(value)
                  return (
                    <label key={value} className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={e => {
                          const current = editForm.emergency_services ?? []
                          setEditForm(f => ({
                            ...f,
                            emergency_services: e.target.checked ? [...current, value] : current.filter(s => s !== value),
                          }))
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span className="text-sm text-gray-700">{label}</span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={handleProfileSave}
                disabled={profileSaving}
                className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {profileSaving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>

        {/* ── Doctors ───────────────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 4v6m3-3h-6" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Doctors</h2>
              <p className="text-xs text-gray-500">Manage doctors at this practice</p>
            </div>
          </div>

          <div className="p-5 space-y-3">
            {doctorError && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {doctorError}
              </div>
            )}

            {doctors.map((doc) => (
              <div key={doc.id} className="rounded-xl border border-gray-100 bg-white/60 px-4 py-3">
                {editingId === doc.id ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <Input value={editFirst} onChange={e => setEditFirst(e.target.value)} placeholder="First" className="w-32 flex-shrink-0" />
                    <Input value={editLast} onChange={e => setEditLast(e.target.value)} placeholder="Last" className="w-32 flex-shrink-0" />
                    <button
                      onClick={() => handleSaveDoctor(doc.id)}
                      disabled={editSaving}
                      className="rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {editSaving ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      disabled={editSaving}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-gray-800">Dr. {doc.first_name} {doc.last_name}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => startEditDoctor(doc)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        aria-label={`Edit Dr. ${doc.last_name}`}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleRemoveDoctor(doc.id)}
                        disabled={removingId === doc.id || doctors.length <= 1}
                        title={doctors.length <= 1 ? 'At least one doctor required' : undefined}
                        className="rounded-lg border border-red-100 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
                        aria-label={`Remove Dr. ${doc.last_name}`}
                      >
                        {removingId === doc.id ? '…' : 'Remove'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            <div className="rounded-xl border border-dashed border-gray-200 bg-white/40 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Add doctor</p>
              <div className="flex items-center gap-2 flex-wrap">
                <Input value={addFirst} onChange={e => setAddFirst(e.target.value)} placeholder="First name" className="w-36 flex-shrink-0" />
                <Input value={addLast} onChange={e => setAddLast(e.target.value)} placeholder="Last name" className="w-36 flex-shrink-0" />
                <button
                  onClick={handleAddDoctor}
                  disabled={addSaving || !addFirst.trim() || !addLast.trim()}
                  className="rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {addSaving ? 'Adding…' : 'Add'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Login & Security ──────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-600 to-slate-700 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Login &amp; Security</h2>
              <p className="text-xs text-gray-500">Change your login email or password</p>
            </div>
          </div>

          <div className="p-5 space-y-3">
            {credSuccess && (
              <div role="status" className="rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-3 text-sm font-medium text-teal-800">
                {credSuccess}
              </div>
            )}

            {credSection === 'none' && (
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => openCredSection('password')}
                  className="flex-1 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-left hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
                >
                  <p className="text-sm font-semibold text-gray-800">Change password</p>
                  <p className="text-xs text-gray-500 mt-0.5">Update your login password</p>
                </button>
                <button
                  onClick={() => openCredSection('email')}
                  className="flex-1 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-left hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
                >
                  <p className="text-sm font-semibold text-gray-800">Change login email</p>
                  <p className="text-xs text-gray-500 mt-0.5">Currently: {profile?.email}</p>
                </button>
              </div>
            )}

            {credSection !== 'none' && (
              <div className="space-y-4">
                <p className="text-sm font-semibold text-gray-800">
                  {credSection === 'password' ? 'Change password' : 'Change login email'}
                </p>

                {credError && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {credError}
                  </div>
                )}

                <PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} />

                {credSection === 'password' ? (
                  <>
                    <PasswordField label="New password (min 8 characters)" value={newPassword} onChange={setNewPassword} />
                    <PasswordField label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} />
                  </>
                ) : (
                  <Field label="New login email" value={newEmail} onChange={setNewEmail} type="email" />
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={handleCredSave}
                    disabled={credSaving}
                    className="flex-1 rounded-xl bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-700 hover:to-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {credSaving ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    onClick={() => setCredSection('none')}
                    disabled={credSaving}
                    className="rounded-xl border border-slate-200 bg-white/80 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white transition-all duration-200 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Active sessions */}
        <div className="rounded-2xl overflow-hidden bg-white/80 backdrop-blur-sm border border-white/50 shadow-md">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25m18 0A2.25 2.25 0 0018.75 3H5.25A2.25 2.25 0 003 5.25m18 0H3" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Active Sessions</h2>
              <p className="text-xs text-gray-500">Devices currently signed in to your account</p>
            </div>
          </div>
          <div className="px-5 py-4">
            <ActiveSessions apiBase="/api/provider" />
          </div>
        </div>

      </div>
    </div>
  )
}

function Field({
  label, value, onChange, type = 'text', maxLength, className,
}: {
  label: string; value: string; onChange: (v: string) => void
  type?: string; maxLength?: number; className?: string
}) {
  return (
    <div className={className}>
      <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</label>
      <Input type={type as 'text' | 'email' | 'tel' | 'number'} value={value} onChange={e => onChange(e.target.value)} maxLength={maxLength} />
    </div>
  )
}

function PasswordField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(false)
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</label>
      <div className="relative">
        <Input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={e => onChange(e.target.value)}
          className="pr-10"
        />
        <button
          type="button"
          onClick={() => setShow(s => !s)}
          tabIndex={-1}
          aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
        >
          {show ? (
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
            </svg>
          ) : (
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  )
}
