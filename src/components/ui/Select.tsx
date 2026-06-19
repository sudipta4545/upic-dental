'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps {
  id?: string
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  'aria-describedby'?: string
  'aria-label'?: string
}

export default function Select({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select…',
  disabled = false,
  invalid = false,
  'aria-describedby': describedBy,
  'aria-label': ariaLabel,
}: SelectProps) {
  const uid = useId()
  const triggerId = id ?? uid
  const listboxId = `${triggerId}-listbox`

  const [open, setOpen] = useState(false)
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({})
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listboxRef = useRef<HTMLUListElement>(null)

  const selected = options.find(o => o.value === value) ?? null

  function computePosition() {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    setDropdownStyle({
      position: 'fixed',
      top: rect.bottom + 6,
      left: rect.left,
      width: rect.width,
      zIndex: 9999,
    })
  }

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function handleClick(e: MouseEvent) {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !listboxRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  // Close on Escape; reposition on scroll/resize
  useEffect(() => {
    if (!open) return
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', handleKey)
    window.addEventListener('scroll', computePosition, true)
    window.addEventListener('resize', computePosition)
    return () => {
      document.removeEventListener('keydown', handleKey)
      window.removeEventListener('scroll', computePosition, true)
      window.removeEventListener('resize', computePosition)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Keyboard navigation inside listbox
  function handleKeyDown(e: React.KeyboardEvent) {
    if (disabled) return

    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        computePosition()
        setOpen(true)
      }
      return
    }

    const idx = options.findIndex(o => o.value === value)

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const next = options[(idx + 1) % options.length]
      if (next) onChange(next.value)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = options[(idx - 1 + options.length) % options.length]
      if (prev) onChange(prev.value)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setOpen(false)
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  function select(val: string) {
    onChange(val)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const dropdown = (
    <ul
      ref={listboxRef}
      id={listboxId}
      role="listbox"
      aria-label={ariaLabel ?? placeholder}
      style={{ ...dropdownStyle, maxHeight: '14rem', overflowY: 'auto' }}
      className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg ring-1 ring-black/5 focus:outline-none"
    >
      {options.length === 0 ? (
        <li className="px-3 py-2.5 text-sm text-gray-400">No options available</li>
      ) : (
        options.map(opt => {
          const isSelected = opt.value === value
          return (
            <li
              key={opt.value}
              role="option"
              aria-selected={isSelected}
              onClick={() => select(opt.value)}
              className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-sm transition-colors ${
                isSelected
                  ? 'bg-teal-50 text-teal-800 font-medium'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              <span className="min-w-0 truncate">{opt.label}</span>
              {isSelected && (
                <svg className="h-4 w-4 shrink-0 text-teal-500" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              )}
            </li>
          )
        })
      )}
    </ul>
  )

  return (
    <div className="relative">
      {/* Trigger */}
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        disabled={disabled}
        onClick={() => {
          if (disabled) return
          if (!open) computePosition()
          setOpen(prev => !prev)
        }}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-gray-50 px-3 py-2 text-sm transition focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50 ${
          invalid
            ? 'border-red-300 focus:border-red-400 focus:ring-red-400'
            : open
            ? 'border-teal-400 ring-1 ring-teal-400'
            : 'border-gray-200 focus:border-teal-400 focus:ring-teal-400 hover:border-gray-300'
        }`}
      >
        <span className={selected ? 'text-gray-800' : 'text-gray-400'}>
          {selected ? selected.label : placeholder}
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-gray-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {open && typeof document !== 'undefined' && createPortal(dropdown, document.body)}
    </div>
  )
}
