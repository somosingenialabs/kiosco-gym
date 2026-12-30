import type { CashSession, CashSummary } from '@/types/domain'
import { CHECKOUT_METHODS, PAYMENT_METHODS } from '@/lib/validation'
import { cn } from '@/lib/cn'
import { formatCurrencyExact, formatInt, PAYMENT_LABELS } from '@/lib/format'

/** Etiqueta y tono de una diferencia de caja (siempre con texto: no depende solo del color). */
export function differenceInfo(diff: number): { label: string; tone: 'ok' | 'over' | 'short' } {
  const d = Math.round(diff * 100) / 100
  if (d === 0) return { label: 'Sin diferencia', tone: 'ok' }
  return d > 0 ? { label: 'Sobrante', tone: 'over' } : { label: 'Faltante', tone: 'short' }
}

export const DIFF_TONE_CLASS = { ok: 'text-fg', over: 'text-volt', short: 'text-danger' } as const

export function Row({ label, value, strong, className }: { label: string; value: React.ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-1.5', className)}>
      <dt className={cn('text-muted', strong && 'font-semibold text-fg')}>{label}</dt>
      <dd className={cn('tnum text-right', strong ? 'font-display text-2xl font-bold' : 'font-semibold')}>{value}</dd>
    </div>
  )
}

/** Desglose de ventas por medio de pago + totales (cierre, comprobante y detalle de admin). */
export function CashBreakdown({ summary, openingCash }: { summary: CashSummary; openingCash?: number }) {
  // Los medios que ya no se cobran aparecen solo si esa caja los tuvo: el desglose siempre suma el total.
  const methods = PAYMENT_METHODS.filter((m) => (CHECKOUT_METHODS as readonly string[]).includes(m) || (summary.totalsByMethod[m] ?? 0) !== 0)
  return (
    <div>
    <dl className="divide-y divide-line">
      <Row label="Cantidad de ventas" value={summary.salesCount} />
      {methods.map((m) => (
        <Row key={m} label={PAYMENT_LABELS[m]} value={formatCurrencyExact(summary.totalsByMethod[m] ?? 0)} />
      ))}
      <Row label="Total vendido" value={formatCurrencyExact(summary.total)} strong />
      {openingCash !== undefined ? <Row label="Efectivo inicial" value={formatCurrencyExact(openingCash)} /> : null}
      <Row label="Efectivo esperado" value={formatCurrencyExact(summary.expectedCash)} strong />
    </dl>
    <dl className="mt-3 border-t-2 border-dashed border-staff/50 pt-1" data-testid="staff-consumption">
      <Row
        label="Consumo del personal (a cuenta, no ingresa a caja)"
        value={`${formatInt(summary.staffSalesCount)} ${summary.staffSalesCount === 1 ? 'cobro' : 'cobros'} · ${formatCurrencyExact(summary.staffTotal)}`}
      />
    </dl>
    </div>
  )
}

export function DifferenceValue({ difference }: { difference: number }) {
  const info = differenceInfo(difference)
  return (
    <span className={cn('font-semibold', DIFF_TONE_CLASS[info.tone])}>
      {info.tone === 'ok' ? info.label : `${info.label} ${formatCurrencyExact(Math.abs(difference))}`}
    </span>
  )
}

export type CloseResult = { session: CashSession; summary: CashSummary }
