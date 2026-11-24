import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { AlertIcon, CheckIcon } from './icons'

type Tone = 'info' | 'warn' | 'error' | 'success'

const TONES: Record<Tone, string> = {
  info: 'border-line bg-panel-2 text-fg',
  warn: 'border-flame/60 bg-flame/10 text-fg',
  error: 'border-danger/60 bg-danger/10 text-fg',
  success: 'border-volt/60 bg-volt/10 text-fg',
}

export function Notice({ tone = 'info', children, className, action }: { tone?: Tone; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-ctl border px-4 py-3 text-sm leading-snug', TONES[tone], className)}
    >
      {tone === 'error' || tone === 'warn' ? (
        <AlertIcon className={cn('mt-0.5 size-5 shrink-0', tone === 'error' ? 'text-danger' : 'text-flame')} />
      ) : tone === 'success' ? (
        <CheckIcon className="mt-0.5 size-5 shrink-0 text-volt" />
      ) : null}
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}
