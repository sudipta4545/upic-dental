'use client'

import { useState, useTransition } from 'react'

interface Message {
  id: string
  name: string
  email: string
  phone?: string | null
  subject: string
  message: string
  read: boolean
  createdAt: string
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins  = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days  = Math.floor(diff / 86400000)
  if (mins  < 1)   return 'just now'
  if (mins  < 60)  return `${mins}m ago`
  if (hours < 24)  return `${hours}h ago`
  if (days  < 30)  return `${days}d ago`
  return new Date(iso).toLocaleDateString()
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

export default function ContactPanel({ initialMessages }: { initialMessages: Message[] }) {
  const [messages, setMessages]   = useState<Message[]>(initialMessages)
  const [filter, setFilter]       = useState<'all' | 'unread'>('all')
  const [expanded, setExpanded]   = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const shown = filter === 'unread' ? messages.filter((m) => !m.read) : messages
  const unreadCount = messages.filter((m) => !m.read).length

  async function markRead(id: string, read: boolean) {
    await fetch(`/api/dashboard/contact/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ read }),
    })
    setMessages((prev) => prev.map((m) => m.id === id ? { ...m, read } : m))
  }

  async function deleteMsg(id: string) {
    await fetch(`/api/dashboard/contact/${id}`, { method: 'DELETE' })
    setMessages((prev) => prev.filter((m) => m.id !== id))
    if (expanded === id) setExpanded(null)
  }

  function handleExpand(id: string) {
    const msg = messages.find((m) => m.id === id)
    if (msg && !msg.read) {
      startTransition(() => { void markRead(id, true) })
    }
    setExpanded((prev) => prev === id ? null : id)
  }

  return (
    <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
              filter === 'all'
                ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-teal-300 hover:text-teal-700'
            }`}
          >
            All ({messages.length})
          </button>
          <button
            onClick={() => setFilter('unread')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
              filter === 'unread'
                ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-teal-300 hover:text-teal-700'
            }`}
          >
            Unread {unreadCount > 0 && `(${unreadCount})`}
          </button>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={() => {
              startTransition(async () => {
                await Promise.all(
                  messages.filter((m) => !m.read).map((m) => markRead(m.id, true))
                )
              })
            }}
            className="text-xs font-medium text-teal-600 hover:text-teal-700 transition-colors"
          >
            Mark all as read
          </button>
        )}
      </div>

      {/* Message list */}
      {shown.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-100 mb-4">
            <svg className="h-7 w-7 stroke-teal-400" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
              <polyline points="22,6 12,13 2,6"/>
            </svg>
          </div>
          <p className="text-sm font-semibold text-gray-900">
            {filter === 'unread' ? 'No unread messages' : 'No messages yet'}
          </p>
          <p className="text-sm text-gray-500 mt-1">
            {filter === 'unread' ? 'All caught up!' : 'Messages submitted via the landing page will appear here.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {shown.map((msg) => {
            const isOpen = expanded === msg.id
            return (
              <li key={msg.id} className={`transition-colors ${!msg.read ? 'bg-teal-50/40' : ''}`}>
                {/* Row */}
                <button
                  onClick={() => handleExpand(msg.id)}
                  className="w-full text-left px-5 py-4 hover:bg-gray-50/80 transition-colors flex items-start gap-4 group"
                  aria-expanded={isOpen}
                >
                  {/* Unread dot */}
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${!msg.read ? 'bg-teal-500' : 'bg-transparent'}`} aria-label={!msg.read ? 'Unread' : undefined} />

                  {/* Avatar */}
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 text-xs font-bold text-slate-600">
                    {msg.name.charAt(0).toUpperCase()}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-sm truncate ${!msg.read ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>
                        {msg.name}
                        <span className="ml-2 text-xs font-normal text-gray-400">{msg.email}</span>
                      </p>
                      <span className="shrink-0 text-xs text-gray-400">{timeAgo(msg.createdAt)}</span>
                    </div>
                    <p className={`text-sm truncate mt-0.5 ${!msg.read ? 'text-gray-700' : 'text-gray-500'}`}>
                      <span className="font-medium">{msg.subject}</span>
                      {!isOpen && <span className="text-gray-400"> — {msg.message}</span>}
                    </p>
                  </div>

                  {/* Chevron */}
                  <svg
                    className={`h-4 w-4 shrink-0 text-gray-400 mt-1 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {/* Expanded body */}
                {isOpen && (
                  <div className="px-5 pb-5 pt-1 ml-[3.75rem]">
                    <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                      {/* Message meta */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 bg-gray-50 border-b border-gray-100 text-xs text-gray-500">
                        <span><span className="font-medium text-gray-700">From:</span> {msg.name} &lt;{msg.email}&gt;</span>
                        {msg.phone && <span><span className="font-medium text-gray-700">Mobile:</span> {msg.phone}</span>}
                        <span><span className="font-medium text-gray-700">Subject:</span> {msg.subject}</span>
                        <span><span className="font-medium text-gray-700">Received:</span> {formatDate(msg.createdAt)}</span>
                      </div>
                      {/* Message body */}
                      <div className="px-4 py-4">
                        <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{msg.message}</p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-3 mt-3">
                      <a
                        href={`mailto:${msg.email}?subject=Re: ${encodeURIComponent(msg.subject)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M3 10l9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                        Reply
                      </a>
                      <button
                        onClick={() => startTransition(() => { void markRead(msg.id, !msg.read) })}
                        disabled={isPending}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-600 shadow-sm transition-all disabled:opacity-50"
                      >
                        {msg.read ? 'Mark unread' : 'Mark read'}
                      </button>
                      <button
                        onClick={() => startTransition(() => { void deleteMsg(msg.id) })}
                        disabled={isPending}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-600 shadow-sm transition-all disabled:opacity-50"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
