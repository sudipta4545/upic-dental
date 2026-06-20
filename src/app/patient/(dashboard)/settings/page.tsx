'use client'

import { useState, useEffect } from 'react'
import DatePicker from '@/components/ui/DatePicker'
import Select from '@/components/ui/Select'
import { Input } from '@/components/ui/Input'
import ActiveSessions from '@/components/ActiveSessions'

export const dynamic = 'force-dynamic'

interface Profile {
  id: string
  name: string
  email: string
  dob: string | null
  sex: string | null
  phone: string | null
  addressStreet: string | null
  addressCity: string | null
  addressState: string | null
  addressZip: string | null
}

function computeAge(dob: string): number | null {
  if (!dob) return null
  const birth = new Date(dob)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--
  return age >= 0 ? age : null
}

const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC',
]

export default function PatientSettingsPage() {
  const [loading, setLoading] = useState(true)

  // Profile form state
  const [name, setName]                 = useState('')
  const [email, setEmail]               = useState('')
  const [dob, setDob]                   = useState('')
  const [sex, setSex]                   = useState('')
  const [phone, setPhone]               = useState('')
  const [addressStreet, setAddressStreet] = useState('')
  const [addressCity, setAddressCity]   = useState('')
  const [addressState, setAddressState] = useState('')
  const [addressZip, setAddressZip]     = useState('')

  const [profileSaving, setProfileSaving] = useState(false)
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Password form state
  const [pwOpen, setPwOpen]                   = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword]         = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving]   = useState(false)
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  function openPasswordForm() {
    setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
    setPasswordMsg(null); setPwOpen(true)
  }

  useEffect(() => {
    fetch('/api/patient/me')
      .then((r) => r.json() as Promise<Profile>)
      .then((d) => {
        setName(d.name ?? '')
        setEmail(d.email ?? '')
        setDob(d.dob ?? '')
        setSex(d.sex ?? '')
        setPhone(d.phone ?? '')
        setAddressStreet(d.addressStreet ?? '')
        setAddressCity(d.addressCity ?? '')
        setAddressState(d.addressState ?? '')
        setAddressZip(d.addressZip ?? '')
      })
      .finally(() => setLoading(false))
  }, [])

  const age = computeAge(dob)

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault()
    setProfileSaving(true)
    setProfileMsg(null)
    try {
      const res = await fetch('/api/patient/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          dob: dob || null,
          sex: sex || null,
          phone: phone.trim() || null,
          addressStreet: addressStreet.trim() || null,
          addressCity: addressCity.trim() || null,
          addressState: addressState || null,
          addressZip: addressZip.trim() || null,
        }),
      })
      const data = await res.json() as { error?: string }
      if (!res.ok) {
        setProfileMsg({
          type: 'error',
          text: data.error === 'email_taken' ? 'That email is already in use.' : 'Could not save changes. Please try again.',
        })
      } else {
        setProfileMsg({ type: 'success', text: 'Profile updated successfully.' })
      }
    } catch {
      setProfileMsg({ type: 'error', text: 'Network error. Please try again.' })
    } finally {
      setProfileSaving(false)
    }
  }

  async function handlePasswordSave(e: React.FormEvent) {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'New passwords do not match.' })
      return
    }
    if (newPassword.length < 8) {
      setPasswordMsg({ type: 'error', text: 'New password must be at least 8 characters.' })
      return
    }
    setPasswordSaving(true)
    setPasswordMsg(null)
    try {
      const res = await fetch('/api/patient/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await res.json() as { error?: string }
      if (!res.ok) {
        setPasswordMsg({
          type: 'error',
          text: data.error === 'wrong_password' ? 'Current password is incorrect.' : 'Could not update password. Please try again.',
        })
      } else {
        setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
        setPwOpen(false)
        setPasswordMsg({ type: 'success', text: 'Password updated successfully.' })
      }
    } catch {
      setPasswordMsg({ type: 'error', text: 'Network error. Please try again.' })
    } finally {
      setPasswordSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center">
        <div className="w-14 h-14 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg">
          <svg className="h-7 w-7 animate-spin text-white" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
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
          <p className="text-slate-300 text-xs font-semibold uppercase tracking-widest mb-1">Patient Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Account Settings</h1>
          <p className="mt-1 text-slate-300 text-sm">Update your profile and login credentials</p>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

        {/* ── Profile card ──────────────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Profile Information</h2>
              <p className="text-xs text-gray-500">Update your personal details and contact information</p>
            </div>
          </div>

          <div className="p-5">
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Full name" htmlFor="s-name">
                  <Input id="s-name" type="text" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Email address" htmlFor="s-email">
                  <Input id="s-email" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="Date of birth" htmlFor="s-dob">
                  <DatePicker
                    id="s-dob"
                    value={dob}
                    onChange={setDob}
                    max={new Date().toISOString().slice(0, 10)}
                    placeholder="Select date"
                  />
                </Field>
                <Field label="Age" htmlFor="s-age">
                  <Input id="s-age" type="text" readOnly value={age !== null ? `${age} years` : '—'} className="bg-gray-100 text-gray-500 cursor-default" />
                </Field>
                <Field label="Sex" htmlFor="s-sex">
                  <Select
                    id="s-sex"
                    value={sex}
                    onChange={setSex}
                    placeholder="Select"
                    options={[
                      { value: 'male',              label: 'Male' },
                      { value: 'female',            label: 'Female' },
                      { value: 'other',             label: 'Other' },
                      { value: 'prefer_not_to_say', label: 'Prefer not to say' },
                    ]}
                  />
                </Field>
              </div>

              <Field label="Phone number" htmlFor="s-phone">
                <Input id="s-phone" type="tel" maxLength={30} placeholder="(555) 000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>

              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Address</p>
                <div className="space-y-3">
                  <Input type="text" placeholder="Street address" maxLength={200} value={addressStreet} onChange={(e) => setAddressStreet(e.target.value)} aria-label="Street address" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Input type="text" placeholder="City" maxLength={100} value={addressCity} onChange={(e) => setAddressCity(e.target.value)} aria-label="City" />
                    <Select
                      value={addressState}
                      onChange={setAddressState}
                      placeholder="State"
                      aria-label="State"
                      options={US_STATES.map((s) => ({ value: s, label: s }))}
                    />
                    <Input type="text" placeholder="ZIP" maxLength={10} value={addressZip} onChange={(e) => setAddressZip(e.target.value)} aria-label="ZIP code" />
                  </div>
                </div>
              </div>

              {profileMsg && (
                <div role={profileMsg.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm font-medium ${profileMsg.type === 'success' ? 'border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 text-teal-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {profileMsg.text}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <SaveButton saving={profileSaving} label="Save changes" />
              </div>
            </form>
          </div>
        </div>

        {/* ── Login & Security card ─────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-600 to-slate-700 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Login &amp; Security</h2>
              <p className="text-xs text-gray-500">Change your login password</p>
            </div>
          </div>

          <div className="p-5 space-y-3">
            {passwordMsg && (
              <div role={passwordMsg.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm font-medium ${passwordMsg.type === 'success' ? 'border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 text-teal-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
                {passwordMsg.text}
              </div>
            )}

            {!pwOpen && (
              <button
                onClick={openPasswordForm}
                className="w-full rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-left hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
              >
                <p className="text-sm font-semibold text-gray-800">Change password</p>
                <p className="text-xs text-gray-500 mt-0.5">Update your login password</p>
              </button>
            )}

            {pwOpen && (
              <form onSubmit={handlePasswordSave} className="space-y-4">
                <Field label="Current password" htmlFor="s-cur-pw">
                  <Input id="s-cur-pw" type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="New password" htmlFor="s-new-pw">
                    <Input id="s-new-pw" type="password" required autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  </Field>
                  <Field label="Confirm new password" htmlFor="s-confirm-pw">
                    <Input id="s-confirm-pw" type="password" required autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                  </Field>
                </div>
                <div className="flex gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={passwordSaving}
                    className="flex-1 rounded-xl bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-700 hover:to-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {passwordSaving ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPwOpen(false)}
                    disabled={passwordSaving}
                    className="rounded-xl border border-slate-200 bg-white/80 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white transition-all duration-200 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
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
            <ActiveSessions apiBase="/api/patient" />
          </div>
        </div>

      </div>
    </div>
  )
}

// ── Shared sub-components ──────────────────────────────────────────────────────


function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</label>
      {children}
    </div>
  )
}

function SaveButton({ saving, label }: { saving: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={saving}
      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-teal-600 hover:to-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
    >
      {saving && (
        <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
      )}
      {label}
    </button>
  )
}
