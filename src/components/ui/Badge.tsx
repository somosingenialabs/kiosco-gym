import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'neutral' | 'volt' | 'flame' | 'danger' | 'muted' | 'staff'
const TONES: Record<Tone, string> = {
  neutral: 'bg-panel-3 text-fg',
  volt: 'bg-volt text-volt-ink',
  flame: 'bg-flame text-ink',
  danger: 'bg-danger text-ink',
  staff: 'bg-staff text-staff-ink',
  muted: 'bg-panel-2 text-muted border border-line',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-[0.12em]', TONES[tone], className)}>
      {children}
    </span>
  )
}
