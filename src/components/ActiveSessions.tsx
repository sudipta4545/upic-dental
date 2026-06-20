'use client'

import { useState, useEffect, useCallback } from 'react'

interface SessionEntry {
  id: string
  sessionId: string
  userAgent: string | null
  ipAddress: string | null
  createdAt: string
  lastSeenAt: string
  is_current: boolean
}

function parseUA(ua: string | null): string {
  if (!ua) return 'Unknown device'
  if (/iPhone|iPad|iOS/i.test(ua)) return 'iPhone / iPad'
  if (/Android/i.test(ua)) return 'Android'
  if (/Windows/i.test(ua)) return 'Windows'
  if (/Mac OS X/i.test(ua)) return 'Mac'
  if (/Linux/i.test(ua)) return 'Linux'
  return 'Unknown device'
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

export default function ActiveSessions({ apiBase }: { apiBase: string }) {
  const [sessions, setSessions] = useState<SessionEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [revoking, setRevoking] = useState<string | null>(null)
  const [revokingAll, setRevokingAll] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`${apiBase}/sessions`)
      if (res.ok) {
        const data = await res.json()
        setSessions(data.sessions ?? [])
      }
    } finally {
      setLoading(false)
    }
  }, [apiBase])

  useEffect(() => { void load() }, [load])

  async function revoke(id: string) {
    setRevoking(id)
    setMessage(null)
    try {
      const res = await fetch(`${apiBase}/sessions/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setSessions(prev => prev.filter(s => s.id !== id))
        setMessage('Session revoked.')
      }
    } finally {
      setRevoking(null)
    }
  }

  async function revokeAll() {
    setRevokingAll(true)
    setMessage(null)
    try {
      const res = await fetch(`${apiBase}/sessions`, { method: 'DELETE' })
      if (res.ok) {
        const data = await res.json()
        setSessions(prev => prev.filter(s => s.is_current))
        setMessage(`${data.revoked} other session${data.revoked !== 1 ? 's' : ''} revoked.`)
      }
    } finally {
      setRevokingAll(false)
    }
  }

  const others = sessions.filter(s => !s.is_current)

  return (
    <div className="space-y-3">
      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-400">Loading sessions…</p>
      ) : sessions.length === 0 ? (
        <p className="text-sm text-gray-400">No active sessions found.</p>
      ) : (
        <div className="space-y-2">
          {sessions.map(s => (
            <div key={s.id} className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 ${s.is_current ? 'border-teal-200 bg-teal-50/50' : 'border-gray-200 bg-white'}`}>
              <div className="flex items-start gap-3 min-w-0">
                <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${s.is_current ? 'bg-teal-100 text-teal-600' : 'bg-gray-100 text-gray-500'}`}>
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25m18 0A2.25 2.25 0 0018.75 3H5.25A2.25 2.25 0 003 5.25m18 0H3" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-gray-800">{parseUA(s.userAgent)}</p>
                    {s.is_current && (
                      <span className="inline-flex items-center rounded-full bg-teal-100 border border-teal-200 px-2 py-0.5 text-[10px] font-bold text-teal-700">Current</span>
                    )}
                  </div>
                  {s.ipAddress && <p className="text-xs text-gray-500 mt-0.5">IP: {s.ipAddress}</p>}
                  <p className="text-xs text-gray-400">Last active {fmtDate(s.lastSeenAt)}</p>
                  <p className="text-xs text-gray-400">Signed in {fmtDate(s.createdAt)}</p>
                </div>
              </div>
              {!s.is_current && (
                <button
                  onClick={() => revoke(s.id)}
                  disabled={revoking === s.id}
                  className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-all"
                >
                  {revoking === s.id ? 'Revoking…' : 'Revoke'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {others.length > 0 && (
        <button
          onClick={revokeAll}
          disabled={revokingAll}
          className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-all"
        >
          {revokingAll ? 'Revoking all…' : `Revoke all other sessions (${others.length})`}
        </button>
      )}
    </div>
  )
}
