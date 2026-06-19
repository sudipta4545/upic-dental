'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface DatePickerProps {
  id?: string
  value: string               // YYYY-MM-DD or ''
  onChange: (value: string) => void
  placeholder?: string
  max?: string                // YYYY-MM-DD
  min?: string
  disabled?: boolean
  invalid?: boolean
  'aria-describedby'?: string
}

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
]
const DOW = ['Su','Mo','Tu','We','Th','Fr','Sa']

function parseDate(str: string): { y: number; m: number; d: number } | null {
  if (!str) return null
  const [y, m, d] = str.split('-').map(Number)
  if (!y || !m || !d) return null
  return { y, m, d }
}

function toYMD(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function formatDisplay(str: string): string {
  const p = parseDate(str)
  if (!p) return ''
  return `${MONTHS[p.m - 1]} ${p.d}, ${p.y}`
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate()
}

function firstDayOfMonth(y: number, m: number): number {
  return new Date(y, m - 1, 1).getDay()
}

export default function DatePicker({
  id,
  value,
  onChange,
  placeholder = 'Select date',
  max,
  min,
  disabled = false,
  invalid = false,
  'aria-describedby': describedBy,
}: DatePickerProps) {
  const uid = useId()
  const triggerId = id ?? uid
  const dialogId = `${triggerId}-cal`

  const today = new Date()
  const todayStr = toYMD(today.getFullYear(), today.getMonth() + 1, today.getDate())

  const selected = parseDate(value)
  const [open, setOpen] = useState(false)
  const [viewY, setViewY] = useState(selected?.y ?? today.getFullYear())
  const [viewM, setViewM] = useState(selected?.m ?? today.getMonth() + 1)
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({})

  const triggerRef = useRef<HTMLButtonElement>(null)
  const calendarRef = useRef<HTMLDivElement>(null)

  // Sync view to selected value when it changes externally
  useEffect(() => {
    if (selected) { setViewY(selected.y); setViewM(selected.m) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  function computePosition() {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    // Prefer opening below; if not enough space, open above
    const calH = 340 // approx calendar height
    const spaceBelow = window.innerHeight - rect.bottom
    const top = spaceBelow >= calH || spaceBelow >= rect.top
      ? rect.bottom + 6
      : rect.top - calH - 6
    setDropdownStyle({
      position: 'fixed',
      top,
      left: rect.left,
      zIndex: 9999,
    })
  }

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !calendarRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [open])

  // Close on Escape; reposition on scroll/resize
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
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

  function prevMonth() {
    if (viewM === 1) { setViewY(y => y - 1); setViewM(12) }
    else setViewM(m => m - 1)
  }
  function nextMonth() {
    if (viewM === 12) { setViewY(y => y + 1); setViewM(1) }
    else setViewM(m => m + 1)
  }

  function selectDay(d: number) {
    const str = toYMD(viewY, viewM, d)
    if (max && str > max) return
    if (min && str < min) return
    onChange(str)
    setOpen(false)
    triggerRef.current?.focus()
  }

  function clearDate(e: React.MouseEvent) {
    e.stopPropagation()
    onChange('')
  }

  const days = daysInMonth(viewY, viewM)
  const firstDay = firstDayOfMonth(viewY, viewM)
  const cells: (number | null)[] = [
    ...Array<null>(firstDay).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const calendar = (
    <div
      ref={calendarRef}
      id={dialogId}
      role="dialog"
      aria-label="Choose date"
      style={dropdownStyle}
      className="w-72 rounded-2xl border border-gray-200 bg-white p-4 shadow-xl ring-1 ring-black/5"
    >
      {/* Month / year nav */}
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Previous month"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 transition"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </button>

        <span className="text-sm font-semibold text-gray-800 select-none">
          {MONTHS[viewM - 1]} {viewY}
        </span>

        <button
          type="button"
          onClick={nextMonth}
          aria-label="Next month"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 transition"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </button>
      </div>

      {/* Day-of-week headers */}
      <div className="mb-1 grid grid-cols-7 text-center">
        {DOW.map(d => (
          <span key={d} className="text-xs font-medium text-gray-400 py-1">{d}</span>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((day, i) => {
          if (!day) return <span key={i} />
          const str = toYMD(viewY, viewM, day)
          const isSelected = str === value
          const isToday = str === todayStr
          const isDisabled = (max && str > max) || (min && str < min)
          return (
            <button
              key={i}
              type="button"
              disabled={!!isDisabled}
              onClick={() => selectDay(day)}
              aria-label={`${MONTHS[viewM - 1]} ${day}, ${viewY}${isToday ? ' (today)' : ''}`}
              aria-pressed={isSelected}
              className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm transition focus:outline-none focus:ring-2 focus:ring-teal-400 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-30 ${
                isSelected
                  ? 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white font-semibold shadow-sm'
                  : isToday
                  ? 'border border-teal-400 text-teal-700 font-medium hover:bg-teal-50'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              {day}
            </button>
          )
        })}
      </div>

      {/* Quick-jump: year input */}
      <div className="mt-3 flex items-center justify-center gap-2 border-t border-gray-100 pt-3">
        <span className="text-xs text-gray-500">Year</span>
        <input
          type="number"
          value={viewY}
          min={1900}
          max={today.getFullYear()}
          onChange={(e) => {
            const y = parseInt(e.target.value, 10)
            if (y >= 1900 && y <= today.getFullYear()) setViewY(y)
          }}
          className="w-20 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-center text-sm focus:outline-none focus:ring-1 focus:ring-teal-400"
        />
      </div>
    </div>
  )

  return (
    <div className="relative">
      {/* Trigger */}
      <button
        ref={triggerRef}
        id={triggerId}
        data-trigger
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        disabled={disabled}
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
          {value ? formatDisplay(value) : placeholder}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              onClick={clearDate}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange('') } }}
              className="flex h-5 w-5 items-center justify-center rounded-full text-gray-400 hover:bg-gray-200 hover:text-gray-600 transition"
            >
              <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </span>
          )}
          <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
          </svg>
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(calendar, document.body)}
    </div>
  )
}
