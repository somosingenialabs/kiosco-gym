'use client'

import type { ComponentType, SVGProps } from 'react'
import type { PaymentMethod } from '@/types/domain'
import { CHECKOUT_METHODS } from '@/lib/validation'
import { PAYMENT_LABELS } from '@/lib/format'
import { cn } from '@/lib/cn'
import { CashIcon, TransferIcon } from '@/components/ui/icons'

const ICONS: Record<(typeof CHECKOUT_METHODS)[number], ComponentType<SVGProps<SVGSVGElement>>> = {
  cash: CashIcon,
  transfer: TransferIcon,
}

export function PaymentMethodPicker({ value, onChange, disabled }: { value: PaymentMethod | null; onChange: (m: PaymentMethod) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Medio de pago" className="grid grid-cols-2 gap-3">
      {CHECKOUT_METHODS.map((m) => {
        const Icon = ICONS[m]
        const active = value === m
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(m)}
            className={cn(
              'flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-card border px-2 py-3 text-base font-semibold uppercase tracking-[0.14em] transition max-sm:text-sm max-sm:tracking-[0.06em] active:scale-95 disabled:opacity-50',
              active ? 'border-volt bg-volt text-volt-ink' : 'border-line bg-panel-2 text-fg hover:border-volt/60',
            )}
          >
            <Icon className="size-7" />
            {PAYMENT_LABELS[m]}
          </button>
        )
      })}
    </div>
  )
}
