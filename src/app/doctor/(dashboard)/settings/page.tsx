'use client'

import { useState, useEffect } from 'react'
import { Input } from '@/components/ui/Input'

export const dynamic = 'force-dynamic'

interface Profile {
  first_name: string
  last_name: string
  phone: string | null
  dob: string | null        // YYYY-MM-DD
  sex: string | null
  email: string
  practice_name: string
  practice_phone: string | null
  practice_email: string | null
  practice_address_street: string | null
  practice_address_city: string | null
  practice_address_state: string | null
  practice_address_zip: string | null
  practice_service_radius_miles: number | null
  practice_accepts_new_patients: boolean
  practice_available: boolean
}

function computeAge(dob: string | null): number | null {
  if (!dob) return null
  const birth = new Date(dob)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--
  return age
}

function fmtDate(dob: string | null): string {
  if (!dob) return '—'
  const [y, m, d] = dob.split('-')
  return `${m}/${d}/${y}`
}

const SEX_OPTIONS = [
  { value: '', label: 'Prefer not to say' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'nonbinary', label: 'Non-binary' },
  { value: 'other', label: 'Other' },
]

export default function DoctorSettingsPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  // profile edit
  const [profileSection, setProfileSection] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [dob, setDob] = useState('')
  const [sex, setSex] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null)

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
    fetch('/api/doctor/profile')
      .then(r => r.json())
      .then((data: Profile) => setProfile(data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  function openProfileEdit() {
    if (!profile) return
    setFirstName(profile.first_name)
    setLastName(profile.last_name)
    setPhone(profile.phone ?? '')
    setDob(profile.dob ?? '')
    setSex(profile.sex ?? '')
    setProfileError(null)
    setProfileSuccess(null)
    setProfileSection(true)
  }

  async function handleProfileSave() {
    setProfileError(null)
    if (!firstName.trim() || !lastName.trim()) {
      setProfileError('First and last name are required')
      return
    }
    setProfileSaving(true)
    try {
      const res = await fetch('/api/doctor/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'profile',
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          phone: phone.trim() || null,
          dob: dob || null,
          sex: sex || null,
        }),
      })
      if (!res.ok) throw new Error('Update failed')
      setProfile(p => p ? {
        ...p,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim() || null,
        dob: dob || null,
        sex: sex || null,
      } : p)
      setProfileSuccess('Profile updated successfully.')
      setProfileSection(false)
    } catch {
      setProfileError('Something went wrong. Please try again.')
    } finally {
      setProfileSaving(false)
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
      const res = await fetch('/api/doctor/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        const msg = data.error === 'wrong_password' ? 'Current password is incorrect'
          : data.error === 'email_taken' ? 'That email is already in use'
          : (data.message ?? 'Update failed')
        throw new Error(msg)
      }
      if (credSection === 'email') {
        setProfile(p => p ? { ...p, email: newEmail } : p)
        setCredSuccess(`Login email changed to ${newEmail}.`)
      } else {
        setCredSuccess('Password updated successfully.')
      }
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
        <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-2xl flex items-center justify-center shadow-lg">
          <svg className="h-7 w-7 animate-spin text-white" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      </div>
    )
  }

  const age = computeAge(profile?.dob ?? null)
  const sexLabel = SEX_OPTIONS.find(o => o.value === (profile?.sex ?? ''))?.label ?? '—'
  const practiceAddress = [
    profile?.practice_address_street,
    profile?.practice_address_city,
    profile?.practice_address_state,
    profile?.practice_address_zip,
  ].filter(Boolean).join(', ')

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/4 h-28 w-28 rounded-full bg-indigo-500/10 blur-xl" aria-hidden="true" />
        <div className="relative">
          <p className="text-slate-300 text-xs font-semibold uppercase tracking-widest mb-1">Doctor Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Settings</h1>
          <p className="mt-1 text-slate-300 text-sm">Manage your profile and login</p>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

        {/* ── Personal Information ─────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-sm">
                <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                </svg>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Personal Information</h2>
                <p className="text-xs text-gray-500">Your name, contact, and personal details</p>
              </div>
            </div>
            {!profileSection && (
              <button
                onClick={openProfileEdit}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
              >
                Edit
              </button>
            )}
          </div>

          <div className="p-5">
            {profileSuccess && (
              <div role="status" className="mb-4 rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-3 text-sm font-medium text-teal-800">
                {profileSuccess}
              </div>
            )}

            {!profileSection ? (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">First Name</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">{profile?.first_name ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Last Name</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">{profile?.last_name ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Login Email</dt>
                  <dd className="mt-1 text-sm text-gray-900 truncate">{profile?.email ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Contact No.</dt>
                  <dd className="mt-1 text-sm text-gray-900">{profile?.phone ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Date of Birth</dt>
                  <dd className="mt-1 text-sm text-gray-900">{fmtDate(profile?.dob ?? null)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Age</dt>
                  <dd className="mt-1 text-sm text-gray-900">{age != null ? `${age} yrs` : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Sex</dt>
                  <dd className="mt-1 text-sm text-gray-900">{profile?.sex ? sexLabel : '—'}</dd>
                </div>
              </dl>
            ) : (
              <div className="space-y-4">
                {profileError && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {profileError}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">First Name <span className="text-red-500">*</span></label>
                    <Input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="First name" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Last Name <span className="text-red-500">*</span></label>
                    <Input value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Last name" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Contact No.</label>
                    <Input
                      type="tel"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      placeholder="e.g. (555) 000-0000"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={dob}
                      onChange={e => setDob(e.target.value)}
                      max={new Date().toISOString().split('T')[0]}
                      className="block w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/20"
                    />
                    {dob && (
                      <p className="mt-1 text-xs text-gray-500">
                        Age: {computeAge(dob) ?? '—'} years
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Sex</label>
                    <select
                      value={sex}
                      onChange={e => setSex(e.target.value)}
                      className="block w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/20"
                    >
                      {SEX_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex gap-3 pt-1">
                  <button
                    onClick={handleProfileSave}
                    disabled={profileSaving}
                    className="flex-1 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {profileSaving ? 'Saving…' : 'Save changes'}
                  </button>
                  <button
                    onClick={() => { setProfileSection(false); setProfileError(null) }}
                    disabled={profileSaving}
                    className="rounded-xl border border-slate-200 bg-white/80 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white transition-all duration-200 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Practice Details ──────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Practice Details</h2>
              <p className="text-xs text-gray-500">Your affiliated practice information</p>
            </div>
          </div>

          <div className="p-5">
            {profile ? (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Practice Name</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">{profile.practice_name}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Phone</dt>
                  <dd className="mt-1 text-sm text-gray-900">{profile.practice_phone ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Email</dt>
                  <dd className="mt-1 text-sm text-gray-900 truncate">{profile.practice_email ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Service Radius</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {profile.practice_service_radius_miles != null ? `${profile.practice_service_radius_miles} mi` : '—'}
                  </dd>
                </div>
                {practiceAddress && (
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Address</dt>
                    <dd className="mt-1 text-sm text-gray-900">{practiceAddress}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">New Patients</dt>
                  <dd className="mt-1">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${profile.practice_accepts_new_patients ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                      {profile.practice_accepts_new_patients ? 'Accepting' : 'Not accepting'}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Availability</dt>
                  <dd className="mt-1">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${profile.practice_available ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {profile.practice_available ? 'Available' : 'Unavailable'}
                    </span>
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-gray-400 italic">Practice information unavailable.</p>
            )}
          </div>
        </div>

        {/* ── Login & Security ──────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-600 to-slate-700 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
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
                  <div>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">New login email</label>
                    <Input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} />
                  </div>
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

      </div>
    </div>
  )
}

function PasswordField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(false)
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</label>
      <div className="relative">
        <Input type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} />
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
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  )
}
