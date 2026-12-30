'use client'

import type { ReactNode } from 'react'
import { formatCurrencyExact, formatDateTime } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { BrandSignature, Monogram } from '@/components/ui/Brand'
import { CheckIcon, PrintIcon } from '@/components/ui/icons'
import { CashTopBar } from './CashTopBar'
import { CashBreakdown, DifferenceValue, Row, type CloseResult } from './CashBreakdown'

/**
 * Comprobante del cierre. Tiene versión imprimible: con @media print solo se imprime `.print-area`
 * (ver globals.css), en una hoja A4.
 */
export function CashReceipt({ result, userMenu, onNextShift, onFinish }: { result: CloseResult; userMenu?: ReactNode; onNextShift: () => void; onFinish: () => void }) {
  const { session, summary } = result
  const diff = session.difference ?? (session.countedCash ?? 0) - (session.expectedCash ?? summary.expectedCash)

  return (
    <div>
    <CashTopBar userMenu={userMenu} />
    <main className="mx-auto grid w-full max-w-5xl items-start gap-5 px-5 py-6 md:grid-cols-[minmax(0,1fr)_19rem]">
      <aside className="no-print flex flex-col gap-4 md:sticky md:top-6 md:order-2">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-volt text-volt-ink">
          <CheckIcon className="size-7" strokeWidth={3.5} />
        </span>
        <div>
          <h1 className="font-display text-3xl font-bold uppercase leading-none">Caja cerrada</h1>
          <p className="text-sm text-muted">El cierre quedó registrado.</p>
        </div>
      </div>
      <p className="rounded-card border border-line bg-panel p-4">
        <span className="mb-1 block text-sm text-muted">Diferencia</span>
        <span className="font-display text-2xl"><DifferenceValue difference={diff} /></span>
      </p>
      <Button variant="primary" size="lg" onClick={onNextShift}>
        Abrir próximo turno
      </Button>
      <Button size="lg" onClick={onFinish}>
        Terminar por hoy
      </Button>
      <Button variant="ghost" onClick={() => window.print()}>
        <PrintIcon className="size-5" />
        Imprimir
      </Button>
      </aside>

      <article aria-label="Comprobante de cierre de caja" className="print-area relative isolate overflow-hidden rounded-card border border-line bg-panel p-5 text-fg">
        <Monogram className="-right-6 -top-10 text-[22rem]" />
        <header className="mb-3 border-b border-line pb-3">
          <BrandSignature className="mb-3" section="Kiosco" />
          <h2 className="font-display text-3xl font-bold uppercase">Comprobante de cierre de caja</h2>
        </header>
        <dl className="divide-y divide-line">
          <Row label="Apertura" value={formatDateTime(session.openedAt)} />
          <Row label="Abrió" value={session.openedByName ?? 'Sin registrar'} />
          <Row label="Cierre" value={session.closedAt ? formatDateTime(session.closedAt) : '—'} />
          <Row label="Cerró" value={session.closedByName ?? 'Sin registrar'} />
          <Row label="Efectivo inicial" value={formatCurrencyExact(session.openingCash)} />
        </dl>
        <div className="mt-3 border-t border-line pt-2">
          <p className="mb-1 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Ventas</p>
          <CashBreakdown summary={summary} />
        </div>
        <dl className="mt-3 divide-y divide-line border-t border-line">
          <Row label="Efectivo contado" value={formatCurrencyExact(session.countedCash ?? 0)} strong />
          <Row label="Diferencia" value={<DifferenceValue difference={diff} />} strong />
          {session.notes ? <Row label="Notas" value={<span className="font-normal">{session.notes}</span>} /> : null}
        </dl>
        <footer className="mt-6 hidden grid-cols-2 gap-10 pt-8 text-sm print:grid">
          <p className="border-t border-black pt-1">Firma responsable</p>
          <p className="border-t border-black pt-1">Aclaración</p>
        </footer>
      </article>
    </main>
    </div>
  )
}
