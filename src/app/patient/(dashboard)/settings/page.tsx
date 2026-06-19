'use client'

import { useState, useEffect } from 'react'
import DatePicker from '@/components/ui/DatePicker'
import Select from '@/components/ui/Select'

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
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword]         = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving]   = useState(false)
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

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
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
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
      <div className="flex items-center justify-center py-24">
        <svg className="h-7 w-7 animate-spin text-teal-500" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Account Settings</h1>
        <p className="mt-1 text-sm text-gray-500">Update your profile and login credentials.</p>
      </div>

      {/* ── Profile card ──────────────────────────────────────────────────────── */}
      <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-6">Profile Information</h2>
        <form onSubmit={handleProfileSave} className="space-y-5">

          {/* Name + Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Full name" htmlFor="s-name">
              <input
                id="s-name" type="text" required maxLength={100}
                value={name} onChange={(e) => setName(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Email address" htmlFor="s-email">
              <input
                id="s-email" type="email" required maxLength={200}
                value={email} onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          {/* DOB + Age + Sex */}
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
              <input
                id="s-age" type="text" readOnly
                value={age !== null ? `${age} years` : '—'}
                className={`${inputCls} bg-gray-100 text-gray-500 cursor-default`}
              />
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

          {/* Phone */}
          <Field label="Phone number" htmlFor="s-phone">
            <input
              id="s-phone" type="tel" maxLength={30}
              placeholder="(555) 000-0000"
              value={phone} onChange={(e) => setPhone(e.target.value)}
              className={inputCls}
            />
          </Field>

          {/* Address */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">Address</p>
            <div className="space-y-3">
              <input
                type="text" placeholder="Street address" maxLength={200}
                value={addressStreet} onChange={(e) => setAddressStreet(e.target.value)}
                className={inputCls}
                aria-label="Street address"
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <input
                  type="text" placeholder="City" maxLength={100}
                  value={addressCity} onChange={(e) => setAddressCity(e.target.value)}
                  className={`${inputCls} sm:col-span-1`}
                  aria-label="City"
                />
                <Select
                  value={addressState}
                  onChange={setAddressState}
                  placeholder="State"
                  aria-label="State"
                  options={US_STATES.map((s) => ({ value: s, label: s }))}
                />
                <input
                  type="text" placeholder="ZIP" maxLength={10}
                  value={addressZip} onChange={(e) => setAddressZip(e.target.value)}
                  className={inputCls}
                  aria-label="ZIP code"
                />
              </div>
            </div>
          </div>

          {profileMsg && (
            <p className={`text-sm rounded-lg px-3 py-2 ${profileMsg.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
              {profileMsg.text}
            </p>
          )}

          <div className="flex justify-end pt-1">
            <SaveButton saving={profileSaving} label="Save changes" />
          </div>
        </form>
      </div>

      {/* ── Password card ─────────────────────────────────────────────────────── */}
      <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-6">Change Password</h2>
        <form onSubmit={handlePasswordSave} className="space-y-4">
          <Field label="Current password" htmlFor="s-cur-pw">
            <input
              id="s-cur-pw" type="password" required autoComplete="current-password"
              value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="New password" htmlFor="s-new-pw">
              <input
                id="s-new-pw" type="password" required minLength={8} autoComplete="new-password"
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Confirm new password" htmlFor="s-confirm-pw">
              <input
                id="s-confirm-pw" type="password" required minLength={8} autoComplete="new-password"
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          {passwordMsg && (
            <p className={`text-sm rounded-lg px-3 py-2 ${passwordMsg.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
              {passwordMsg.text}
            </p>
          )}

          <div className="flex justify-end pt-1">
            <SaveButton saving={passwordSaving} label="Update password" />
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Shared sub-components ──────────────────────────────────────────────────────

const inputCls = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition'

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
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
