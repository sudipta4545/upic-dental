'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'

interface NoteReply {
  id: string
  author_id?: string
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
      if (!res.ok) { setError('Failed to send reply. Please try again.'); return }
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

function EditReplyForm({
  caseId, noteId, initial, onSaved, onCancel,
}: { caseId: string; noteId: string; initial: string; onSaved: (body: string) => void; onCancel: () => void }) {
  const [body, setBody]           = useState(initial)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError]         = useState<string | null>(null)

  async function submit() {
    if (!body.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`/api/patient/cases/${caseId}/notes/${noteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: body.trim() }),
      })
      if (!res.ok) { setError('Failed to save.'); return }
      onSaved(body.trim())
    } catch {
      setError('Network error.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400 resize-none"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button
          onClick={submit}
          disabled={submitting || !body.trim()}
          className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all disabled:opacity-60"
        >
          {submitting ? 'Saving…' : 'Save'}
        </button>
        <button
          onClick={onCancel}
          className="rounded-xl border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

export default function PatientCaseNotes({ caseId, initialNotes }: { caseId: string; initialNotes: Note[] }) {
  const { data: session } = useSession()
  const userId = session?.user?.id

  const [notes, setNotes]         = useState(initialNotes)
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null)

  if (notes.length === 0) return null

  function addReply(noteId: string, reply: NoteReply) {
    setNotes((prev) => prev.map((n) => n.id === noteId ? { ...n, replies: [...n.replies, reply] } : n))
    setReplyingTo(null)
  }

  function updateReply(noteId: string, replyId: string, newBody: string) {
    setNotes((prev) => prev.map((n) =>
      n.id === noteId
        ? { ...n, replies: n.replies.map((r) => r.id === replyId ? { ...r, body: newBody } : r) }
        : n
    ))
    setEditingReplyId(null)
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
                    {editingReplyId === r.id ? (
                      <EditReplyForm
                        caseId={caseId}
                        noteId={r.id}
                        initial={r.body}
                        onSaved={(newBody) => updateReply(n.id, r.id, newBody)}
                        onCancel={() => setEditingReplyId(null)}
                      />
                    ) : (
                      <>
                        <div className="flex items-start gap-2">
                          <p className="text-sm text-gray-800 whitespace-pre-wrap flex-1">{r.body}</p>
                          {r.author_id === userId && (
                            <button
                              onClick={() => setEditingReplyId(r.id)}
                              className="shrink-0 rounded p-0.5 text-gray-400 hover:text-teal-600 transition"
                              title="Edit reply"
                            >
                              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                              </svg>
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-gray-400">
                          {r.author} · {fmtDateTime(r.created_at)}
                        </p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            {n.followUp && (
              replyingTo === n.id ? (
                <ReplyForm caseId={caseId} parentId={n.id} onSaved={(r) => addReply(n.id, r)} />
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
