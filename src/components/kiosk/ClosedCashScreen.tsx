import type { ReactNode } from 'react'
import { formatCurrency, formatTime } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Monogram } from '@/components/ui/Brand'
import { LockIcon } from '@/components/ui/icons'
import { CashTopBar } from './CashTopBar'
import type { CloseResult } from './CashBreakdown'

/** Fin de la jornada: la caja queda cerrada y no se pide abrir otra hasta que alguien lo decida. */
export function ClosedCashScreen({ result, userMenu, onOpen }: { result: CloseResult; userMenu?: ReactNode; onOpen: () => void }) {
  const { closedAt, countedCash } = result.session
  return (
    <div className="flex min-h-[calc(100dvh-var(--demo-bar,0px))] flex-col">
      <CashTopBar userMenu={userMenu} />
      <main className="relative isolate flex flex-1 flex-col items-center justify-center gap-5 overflow-hidden px-5 py-8 text-center">
        <Monogram className="left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[28rem]" />
        <span className="grid size-14 place-items-center rounded-full bg-panel-3 text-volt">
          <LockIcon className="size-7" />
        </span>
        <div>
          <h1 className="font-display text-4xl font-bold uppercase leading-none">Kiosco cerrado</h1>
          <p className="mt-2 text-muted">
            {closedAt ? `La caja se cerró a las ${formatTime(closedAt)}` : 'La caja está cerrada'}
            {countedCash !== null ? ` con ${formatCurrency(countedCash)} en efectivo` : ''}.
          </p>
        </div>
        <Button variant="primary" size="lg" onClick={onOpen}>
          Abrir caja
        </Button>
      </main>
    </div>
  )
}
