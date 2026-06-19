'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface TimePickerProps {
  id?: string
  value: string           // HH:MM (24-hour) or ''
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  'aria-describedby'?: string
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1)          // 1–12
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)        // 0, 5, 10 … 55

function parse(val: string): { h24: number; m: number } | null {
  if (!val) return null
  const [h, m] = val.split(':').map(Number)
  if (isNaN(h) || isNaN(m)) return null
  return { h24: h, m }
}

function toDisplay(val: string): string {
  const p = parse(val)
  if (!p) return ''
  const ampm = p.h24 < 12 ? 'AM' : 'PM'
  const h12 = p.h24 % 12 || 12
  return `${h12}:${String(p.m).padStart(2, '0')} ${ampm}`
}

function toValue(h12: number, m: number, ampm: 'AM' | 'PM'): string {
  let h24 = h12 % 12
  if (ampm === 'PM') h24 += 12
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export default function TimePicker({
  id,
  value,
  onChange,
  placeholder = 'Select time',
  disabled = false,
  invalid = false,
  'aria-describedby': describedBy,
}: TimePickerProps) {
  const parsed = parse(value)
  const initH12 = parsed ? (parsed.h24 % 12 || 12) : 12
  const initAmPm: 'AM' | 'PM' = parsed ? (parsed.h24 < 12 ? 'AM' : 'PM') : 'AM'
  const initM = parsed ? parsed.m : 0

  const [open, setOpen] = useState(false)
  const [selH, setSelH] = useState(initH12)
  const [selM, setSelM] = useState(initM)
  const [ampm, setAmPm] = useState<'AM' | 'PM'>(initAmPm)
  const [dropStyle, setDropStyle] = useState<React.CSSProperties>({})

  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const hourListRef = useRef<HTMLUListElement>(null)
  const minListRef = useRef<HTMLUListElement>(null)

  // Sync internal state when value changes externally
  useEffect(() => {
    const p = parse(value)
    if (p) {
      setSelH(p.h24 % 12 || 12)
      setSelM(p.m)
      setAmPm(p.h24 < 12 ? 'AM' : 'PM')
    }
  }, [value])

  // Scroll selected item into view when popover opens
  useEffect(() => {
    if (!open) return
    setTimeout(() => {
      hourListRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' })
      minListRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' })
    }, 50)
  }, [open])

  function computePosition() {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const popH = 300
    const spaceBelow = window.innerHeight - rect.bottom
    const top = spaceBelow >= popH || spaceBelow >= rect.top ? rect.bottom + 6 : rect.top - popH - 6
    setDropStyle({ position: 'fixed', top, left: rect.left, width: rect.width, zIndex: 9999 })
  }

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      const t = e.target as Node
      if (!triggerRef.current?.contains(t) && !popoverRef.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  // Close on Escape; reposition on scroll/resize
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', computePosition, true)
    window.addEventListener('resize', computePosition)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', computePosition, true)
      window.removeEventListener('resize', computePosition)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  function commit(h: number, m: number, ap: 'AM' | 'PM') {
    onChange(toValue(h, m, ap))
  }

  function selectHour(h: number) {
    setSelH(h)
    commit(h, selM, ampm)
  }

  function selectMinute(m: number) {
    setSelM(m)
    commit(selH, m, ampm)
  }

  function toggleAmPm(ap: 'AM' | 'PM') {
    setAmPm(ap)
    commit(selH, selM, ap)
  }

  // Find the nearest 5-min slot for display when value has an odd minute
  const displayM = MINUTES.includes(selM) ? selM : Math.round(selM / 5) * 5 % 60

  const popover = (
    <div
      ref={popoverRef}
      style={dropStyle}
      className="rounded-2xl border border-gray-200 bg-white shadow-xl ring-1 ring-black/5 overflow-hidden"
    >
      {/* AM / PM toggle */}
      <div className="flex border-b border-gray-100 bg-gray-50 p-2 gap-2">
        {(['AM', 'PM'] as const).map(ap => (
          <button
            key={ap}
            type="button"
            onClick={() => toggleAmPm(ap)}
            className={`flex-1 rounded-xl py-1.5 text-xs font-bold transition ${
              ampm === ap
                ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-sm'
                : 'text-gray-500 hover:bg-gray-100'
            }`}
          >
            {ap}
          </button>
        ))}
      </div>

      {/* Hours + Minutes columns */}
      <div className="flex divide-x divide-gray-100">
        {/* Hours */}
        <ul
          ref={hourListRef}
          className="flex-1 overflow-y-auto"
          style={{ maxHeight: '200px' }}
          role="listbox"
          aria-label="Hour"
        >
          {HOURS.map(h => (
            <li
              key={h}
              role="option"
              aria-selected={selH === h}
              onClick={() => selectHour(h)}
              className={`cursor-pointer px-3 py-2 text-center text-sm transition ${
                selH === h
                  ? 'bg-teal-50 text-teal-700 font-bold'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {h}
            </li>
          ))}
        </ul>

        {/* Minutes */}
        <ul
          ref={minListRef}
          className="flex-1 overflow-y-auto"
          style={{ maxHeight: '200px' }}
          role="listbox"
          aria-label="Minute"
        >
          {MINUTES.map(m => (
            <li
              key={m}
              role="option"
              aria-selected={displayM === m}
              onClick={() => selectMinute(m)}
              className={`cursor-pointer px-3 py-2 text-center text-sm transition ${
                displayM === m
                  ? 'bg-teal-50 text-teal-700 font-bold'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {String(m).padStart(2, '0')}
            </li>
          ))}
        </ul>
      </div>

      {/* Done button */}
      <div className="border-t border-gray-100 bg-gray-50 p-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-90 transition"
        >
          Done
        </button>
      </div>
    </div>
  )

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return
          if (!open) computePosition()
          setOpen(p => !p)
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-gray-50 px-3 py-2 text-sm transition focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50 ${
          invalid
            ? 'border-red-300 focus:border-red-400 focus:ring-red-400'
            : open
            ? 'border-teal-400 ring-1 ring-teal-400'
            : 'border-gray-200 focus:border-teal-400 focus:ring-teal-400 hover:border-gray-300'
        }`}
      >
        <span className={value ? 'text-gray-800' : 'text-gray-400'}>
          {value ? toDisplay(value) : placeholder}
        </span>
        <svg className="h-4 w-4 shrink-0 text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </button>

      {open && typeof document !== 'undefined' && createPortal(popover, document.body)}
    </div>
  )
}
