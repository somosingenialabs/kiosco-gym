'use client'

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

const CONTROL =
  'w-full min-h-touch border-2 bg-ink px-4 py-2 text-fg placeholder:text-muted/70 transition-colors disabled:opacity-50 read-only:bg-panel-2'

type Common = { label: string; error?: string | null; hint?: string; className?: string; suffix?: ReactNode }

export function TextField({ label, error, hint, className, suffix, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          className={cn(CONTROL, 'rounded-full', error ? 'border-danger' : 'border-edge focus:border-volt', suffix ? 'pr-12' : '')}
          {...rest}
        />
        {suffix ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">{suffix}</span> : null}
      </div>
      {error ? (
        <p id={`${id}-err`} className="mt-1 text-sm font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function TextAreaField({ label, error, hint, className, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-muted">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className={cn(CONTROL, 'min-h-24 rounded-ctl', error ? 'border-danger' : 'border-edge focus:border-volt')}
        {...rest}
      />
      {error ? (
        <p id={`${id}-err`} className="mt-1 text-sm font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

export function SelectField({
  label,
  error,
  className,
  children,
  ...rest
}: Omit<Common, 'hint' | 'suffix'> & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-muted">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        className={cn(CONTROL, 'rounded-full', error ? 'border-danger' : 'border-edge focus:border-volt')}
        {...rest}
      >
        {children}
      </select>
      {error ? <p className="mt-1 text-sm font-medium text-danger">{error}</p> : null}
    </div>
  )
}
