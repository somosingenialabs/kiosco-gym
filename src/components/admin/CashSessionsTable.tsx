'use client'

import { Fragment, useState } from 'react'
import type { CashSession, CashSummary } from '@/types/domain'
import { getCashSummary } from '@/actions/cash'
import { cn } from '@/lib/cn'
import { formatCurrencyExact, formatDateTime } from '@/lib/format'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ChevronIcon } from '@/components/ui/icons'
import { Notice } from '@/components/ui/Notice'
import { Skeleton } from '@/components/ui/Skeleton'
import { CashBreakdown, DifferenceValue, differenceInfo } from '@/components/kiosk/CashBreakdown'

type SummaryFn = (id: string) => ReturnType<typeof getCashSummary>

export function CashSessionsTable({
  sessions,
  summaries,
  loadSummary = getCashSummary,
}: {
  sessions: CashSession[]
  /** Resúmenes ya cargados por el servidor (id -> resumen). El resto se pide al abrir el detalle. */
  summaries: Record<string, CashSummary>
  loadSummary?: SummaryFn
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [extra, setExtra] = useState<Record<string, CashSummary | 'error' | 'loading'>>({})

  const summaryOf = (id: string): CashSummary | 'error' | 'loading' | undefined => summaries[id] ?? extra[id]

  async function toggle(id: string) {
    if (openId === id) return setOpenId(null)
    setOpenId(id)
    if (!summaries[id] && (extra[id] === undefined || extra[id] === 'error')) {
      setExtra((p) => ({ ...p, [id]: 'loading' }))
      const res = await loadSummary(id)
      setExtra((p) => ({ ...p, [id]: res.ok ? res.data : 'error' }))
    }
  }

  return (
    <div className="relative overflow-x-auto rounded-card border border-line">
      <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
        <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
          <tr>
            <th scope="col" className="px-4 py-3">Apertura</th>
            <th scope="col" className="px-4 py-3">Cierre</th>
            <th scope="col" className="px-4 py-3 text-right">Total vendido</th>
            <th scope="col" className="px-4 py-3 text-right">Efectivo esperado</th>
            <th scope="col" className="px-4 py-3 text-right">Contado</th>
            <th scope="col" className="px-4 py-3 text-right">Diferencia</th>
            <th scope="col" className="px-4 py-3"><span className="sr-only">Detalle</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sessions.map((s) => {
            const sum = summaryOf(s.id)
            const summary = typeof sum === 'object' ? sum : null
            const open = openId === s.id
            const expected = s.expectedCash ?? summary?.expectedCash ?? null
            const diff = s.difference
            const nonZero = diff !== null && differenceInfo(diff).tone !== 'ok'
            return (
              <Fragment key={s.id}>
                <tr className={cn(nonZero && 'bg-danger/5', open && 'bg-panel-2')}>
                  <td className="tnum whitespace-nowrap px-4 py-3">
                    {formatDateTime(s.openedAt)}
                    <span className="block text-xs text-muted">{s.openedByName ?? 'Sin registrar'}</span>
                  </td>
                  <td className="tnum whitespace-nowrap px-4 py-3">
                    {s.closedAt ? formatDateTime(s.closedAt) : <Badge tone="volt">Abierta</Badge>}
                    {s.closedAt ? <span className="block text-xs text-muted">{s.closedByName ?? 'Sin registrar'}</span> : null}
                  </td>
                  <td className="tnum px-4 py-3 text-right font-semibold">{summary ? formatCurrencyExact(summary.total) : '—'}</td>
                  <td className="tnum px-4 py-3 text-right">{expected !== null ? formatCurrencyExact(expected) : '—'}</td>
                  <td className="tnum px-4 py-3 text-right">{s.countedCash !== null ? formatCurrencyExact(s.countedCash) : '—'}</td>
                  <td className="tnum px-4 py-3 text-right">
                    {diff === null ? '—' : nonZero ? (
                      <span className="whitespace-nowrap rounded-ctl border border-current/40 px-2 py-1 font-bold">
                        <DifferenceValue difference={diff} />
                      </span>
                    ) : (
                      <span className="text-muted">Sin diferencia</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Button variant="ghost" onClick={() => toggle(s.id)} aria-expanded={open} aria-label={`${open ? 'Ocultar' : 'Ver'} detalle de la caja del ${formatDateTime(s.openedAt)}`}>
                      Detalle
                      <ChevronIcon className={cn('size-5 transition-transform', open && 'rotate-180')} />
                    </Button>
                  </td>
                </tr>
                {open ? (
                  <tr className="bg-panel-2/60">
                    <td colSpan={7} className="px-4 py-4">
                      <div className="grid gap-6 md:grid-cols-2">
                        <div>
                          <p className="mb-1 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Desglose por medio de pago</p>
                          {summary ? (
                            <CashBreakdown summary={summary} openingCash={s.openingCash} />
                          ) : sum === 'error' ? (
                            <Notice tone="error">No pudimos cargar el resumen de esta caja.</Notice>
                          ) : (
                            <div className="space-y-2" aria-busy="true">
                              {Array.from({ length: 5 }, (_, i) => (
                                <Skeleton key={i} className="h-7" />
                              ))}
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="mb-1 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Cierre</p>
                          <p className="text-sm text-muted">
                            Efectivo inicial {formatCurrencyExact(s.openingCash)}
                            {s.notes ? <> · Notas: <span className="text-fg">{s.notes}</span></> : null}
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
