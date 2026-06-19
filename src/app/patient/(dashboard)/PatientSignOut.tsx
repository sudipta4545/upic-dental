'use client'

import { signOut } from 'next-auth/react'

export default function PatientSignOut() {
  return (
    <button
      onClick={() => signOut({ callbackUrl: '/patient/login' })}
      className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors"
    >
      Sign out
    </button>
  )
}
