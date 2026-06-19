'use client'

import { useState } from 'react'

interface NoteReply {
  id: string
  author: string
  body: string
  created_at: string
}

interface Note {
  id: string
  author: string
  body: string
  followUp: boolean
  createdAt: Date
  replies: NoteReply[]
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

function ReplyForm({ caseId, parentId, onSaved }: { caseId: string; parentId: string; onSaved: (r: NoteReply) => void }) {
  const [body, setBody]           = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError]         = useState<string | null>(null)

  async function submit() {
    if (!body.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`/api/patient/cases/${caseId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: body.trim(), parentId }),
      })
      if (!res.ok) {
        setError('Failed to send reply. Please try again.')
        return
      }
      const data = (await res.json()) as NoteReply
      onSaved(data)
      setBody('')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        placeholder="Write your reply…"
        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 placeholder-gray-400 focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400 resize-none"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        onClick={submit}
        disabled={submitting || !body.trim()}
        className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {submitting ? 'Sending…' : 'Send reply'}
      </button>
    </div>
  )
}

export default function PatientCaseNotes({ caseId, initialNotes }: { caseId: string; initialNotes: Note[] }) {
  const [notes, setNotes] = useState(initialNotes)
  const [replyingTo, setReplyingTo] = useState<string | null>(null)

  if (notes.length === 0) return null

  function addReply(noteId: string, reply: NoteReply) {
    setNotes((prev) =>
      prev.map((n) => n.id === noteId ? { ...n, replies: [...n.replies, reply] } : n)
    )
    setReplyingTo(null)
  }

  return (
    <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md p-5">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Messages</p>
      <div className="space-y-4">
        {notes.map((n) => (
          <div key={n.id} className={`rounded-xl border px-4 py-3 ${n.followUp ? 'bg-teal-50 border-teal-100' : 'bg-gray-50 border-gray-100'}`}>
            <div className="flex items-start gap-2 justify-between">
              <p className="text-sm text-gray-800 whitespace-pre-wrap flex-1">{n.body}</p>
              {n.followUp && (
                <span className="shrink-0 inline-flex items-center rounded-full bg-teal-100 border border-teal-200 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                  Follow-up
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-gray-400">
              {n.author} · {fmtDateTime(n.createdAt.toISOString())}
            </p>

            {/* Replies */}
            {n.replies.length > 0 && (
              <div className="mt-3 space-y-2 pl-3 border-l-2 border-teal-200">
                {n.replies.map((r) => (
                  <div key={r.id} className="rounded-lg bg-white border border-gray-100 px-3 py-2">
                    <p className="text-sm text-gray-800 whitespace-pre-wrap">{r.body}</p>
                    <p className="mt-1 text-xs text-gray-400">
                      {r.author} · {fmtDateTime(r.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {n.followUp && (
              replyingTo === n.id ? (
                <ReplyForm
                  caseId={caseId}
                  parentId={n.id}
                  onSaved={(r) => addReply(n.id, r)}
                />
              ) : (
                <button
                  onClick={() => setReplyingTo(n.id)}
                  className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-teal-600 hover:text-teal-700 transition"
                >
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
                  </svg>
                  Reply
                </button>
              )
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
