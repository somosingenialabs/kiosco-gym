import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { formatTime } from '@/lib/format'
import type { SaleMode } from '@/lib/staff-logic'
import { Button } from '@/components/ui/Button'
import { BrandSignature } from '@/components/ui/Brand'
import { LockIcon, UserIcon } from '@/components/ui/icons'

type Props = {
  openedAt: string
  onCloseCash: () => void
  userMenu?: ReactNode
  mode: SaleMode
  onChooseStaff: () => void
  onBackToSale: () => void
}

export function KioskHeader({ openedAt, onCloseCash, userMenu, mode, onChooseStaff, onBackToSale }: Props) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b-2 border-line bg-panel pb-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="flex min-w-0 items-center gap-3">
        <BrandSignature compact section="Kiosco" />
        <p className="flex items-center gap-2 rounded-full bg-panel-2 px-3 py-1 text-xs text-muted" title="Caja abierta">
          <span className="size-2 rounded-full bg-volt" aria-hidden="true" />
          <span className="max-sm:sr-only">Caja abierta desde </span>
          <span className="sr-only sm:hidden">Caja abierta desde </span>
          <strong className="tnum text-fg">{formatTime(openedAt)}</strong>
        </p>
      </div>
      <div className="flex items-center gap-1.5 max-sm:w-full max-sm:justify-between">
        <div role="group" aria-label="Modo de venta" className="flex rounded-full bg-panel-2 p-1">
          <button
            type="button"
            aria-pressed={mode === 'regular'}
            onClick={onBackToSale}
            className={cn('min-h-11 rounded-full px-4 text-sm font-semibold uppercase tracking-[0.14em] transition max-sm:px-3 max-sm:text-xs max-sm:tracking-[0.06em]', mode === 'regular' ? 'bg-volt text-volt-ink' : 'text-muted')}
          >
            Venta
          </button>
          <button
            type="button"
            aria-pressed={mode === 'staff'}
            onClick={onChooseStaff}
            className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold uppercase tracking-[0.14em] transition max-sm:px-3 max-sm:text-xs max-sm:tracking-[0.06em]', mode === 'staff' ? 'bg-staff text-staff-ink' : 'text-muted')}
          >
            <UserIcon className="size-4 max-sm:hidden" />
            Personal
          </button>
        </div>
        <Button variant="ghost" onClick={onCloseCash} className="min-w-touch text-muted max-sm:px-0">
          <LockIcon className="size-4" />
          <span className="max-sm:sr-only">Cerrar caja</span>
        </Button>
        {userMenu}
      </div>
    </header>
  )
}
