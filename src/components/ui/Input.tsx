'use client'

import { forwardRef } from 'react'

interface BaseProps {
  id?: string
  name?: string
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  required?: boolean
  'aria-describedby'?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-required'?: boolean | 'true' | 'false'
  readOnly?: boolean
  autoComplete?: string
  maxLength?: number
  minLength?: number
  className?: string
}

interface InputProps extends BaseProps {
  type?: 'text' | 'email' | 'tel' | 'password' | 'number' | 'url' | 'datetime-local' | 'time'
  value?: string
  defaultValue?: string
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void
  min?: string | number
  max?: string | number
  step?: string | number
}

interface TextareaProps extends BaseProps {
  value?: string
  defaultValue?: string
  onChange?: (e: React.ChangeEvent<HTMLTextAreaElement>) => void
  onBlur?: (e: React.FocusEvent<HTMLTextAreaElement>) => void
  rows?: number
}

function baseClass(invalid: boolean, extra = '') {
  return [
    'w-full rounded-xl border bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 transition',
    'focus:outline-none focus:ring-1',
    invalid
      ? 'border-red-300 focus:border-red-400 focus:ring-red-400'
      : 'border-gray-200 focus:border-teal-400 focus:ring-teal-400 hover:border-gray-300',
    'disabled:cursor-not-allowed disabled:opacity-50',
    extra,
  ]
    .filter(Boolean)
    .join(' ')
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { type = 'text', invalid = false, className, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={invalid || props['aria-invalid']}
      className={baseClass(invalid, className)}
      {...props}
    />
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid = false, className, rows = 3, ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || props['aria-invalid']}
      className={baseClass(invalid, `resize-none ${className ?? ''}`)}
      {...props}
    />
  )
})
