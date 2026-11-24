'use client'

import { useEffect, useMemo, useState } from 'react'
import type { PaymentMethod } from '@/types/domain'
import { checkPaidWith, lineSubtotal, suggestBills, type CartItem } from '@/lib/cart-logic'
import { cn } from '@/lib/cn'
import { formatCurrency, PAYMENT_LABELS, parseDecimalInput } from '@/lib/format'
import type { createSaleSession, SaleOutcome } from '@/lib/sale-flow'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { CheckIcon, UserIcon } from '@/components/ui/icons'
import { Notice } from '@/components/ui/Notice'
import { PaymentMethodPicker } from './PaymentMethodPicker'

type SaleSession = ReturnType<typeof createSaleSession>

type Props = {
  open: boolean
  items: CartItem[]
  total: number
  sale: SaleSession
  /** Venta confirmada por el servidor: el padre vacía el carrito. */
  onSuccess: () => void
  /** Error que obliga a corregir el carrito o cambiar de pantalla: el diálogo se cierra. */
  onBlockingOutcome: (o: Extract<SaleOutcome, { kind: 'insufficient_stock' | 'no_cash_session' | 'cost_not_set' | 'staff_not_found' }>) => void
  onClose: () => void
  /** Venta al personal a cuenta de este empleado (items y total ya vienen a costo). null = venta común. */
  staff?: { id: string; name: string } | null
}

export function CheckoutDialog({ open, items, total, sale, onSuccess, onBlockingOutcome, onClose, staff = null }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title={staff ? 'Anotar consumo del personal' : 'Confirmar cobro'} size="md" bare>
      <CheckoutBody items={items} total={total} sale={sale} onSuccess={onSuccess} onBlockingOutcome={onBlockingOutcome} onClose={onClose} staff={staff} />
    </Dialog>
  )
}

type Done = { total: number; method: PaymentMethod | null; staffName: string | null; paidWith: number | null; change: number | null }

// Se monta al abrir el diálogo y se desmonta al cerrarlo: el estado local se reinicia solo en cada cobro.
function CheckoutBody({ items, total, sale, onSuccess, onBlockingOutcome, onClose, staff = null }: Omit<Props, 'open'>) {
  const [method, setMethod] = useState<PaymentMethod | null>(null)
  const [paidText, setPaidText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)

  useEffect(() => {
    sale.begin() // un saleGroupId por intento de cobro; se reutiliza en los reintentos
  }, [sale])

  const paidWith = useMemo(() => (paidText.trim() === '' ? null : parseDecimalInput(paidText)), [paidText])
  const paid = method === 'cash' ? checkPaidWith(total, paidWith) : ({ status: 'empty' } as const)
  const paidBlocks = method === 'cash' && (paid.status === 'short' || paid.status === 'invalid')
  const canPay = (staff !== null || method !== null) && !submitting && !paidBlocks

  async function pay() {
    if ((!staff && !method) || submitting) return
    setSubmitting(true)
    setError(null)
    const outcome = await sale.submit(
      items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      staff ? { staffMemberId: staff.id } : method!,
    )
    setSubmitting(false)
    switch (outcome.kind) {
      case 'success':
        setDone({
          total: outcome.total,
          method: staff ? null : method,
          staffName: staff?.name ?? null,
          paidWith: method === 'cash' && paid.status === 'ok' ? paidWith : null,
          change: method === 'cash' && paid.status === 'ok' ? paid.change : null,
        })
        onSuccess()
        break
      case 'insufficient_stock':
      case 'no_cash_session':
      case 'cost_not_set':
      case 'staff_not_found':
        onBlockingOutcome(outcome)
        break
      case 'retryable':
      case 'rejected':
        setError(outcome.message)
        break
      case 'busy':
        break
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
        <span className="grid size-20 animate-pop place-items-center rounded-full bg-volt text-volt-ink">
          <CheckIcon className="size-11" strokeWidth={3.5} />
        </span>
        <p className="font-display text-4xl font-bold uppercase">{done.staffName ? 'Consumo anotado' : 'Venta registrada'}</p>
        <p className="tnum font-display text-6xl font-bold leading-none text-volt">{formatCurrency(done.total)}</p>
        {done.staffName ? (
          <p className="text-lg text-muted">
            Anotado a cuenta de <strong className="text-fg">{done.staffName}</strong>. No ingresó dinero a la caja.
          </p>
        ) : done.method ? (
          <p className="text-lg text-muted">
            Pagó con <strong className="text-fg">{PAYMENT_LABELS[done.method]}</strong>
          </p>
        ) : null}
        {done.change !== null && done.change > 0 ? (
          <p className="rounded-ctl bg-panel-3 px-5 py-3 text-xl">
            Vuelto: <strong className="tnum font-display text-3xl text-volt">{formatCurrency(done.change)}</strong>
          </p>
        ) : null}
        <Button variant="primary" size="lg" className="mt-2 min-w-48" onClick={onClose} autoFocus>
          Listo
        </Button>
      </div>
    )
  }

  const bills = suggestBills(total)

  return (
    <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <section aria-label="Resumen del carrito">
          <ul className="divide-y divide-line rounded-ctl border border-line bg-panel-2">
            {items.map((it) => (
              <li key={it.productId} className="flex items-baseline justify-between gap-3 px-3.5 py-2 text-sm">
                <span className="min-w-0 truncate">
                  <span className="tnum font-bold">{it.quantity}×</span> {it.name}
                </span>
                <span className="tnum shrink-0 font-semibold">{formatCurrency(lineSubtotal(it))}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-end justify-between">
            <span className="text-sm font-semibold uppercase tracking-wider text-muted">{staff ? 'Total a costo' : 'Total a cobrar'}</span>
            <span className="tnum font-display text-5xl font-bold leading-none">{formatCurrency(total)}</span>
          </div>
          <p className="mt-1 text-right text-xs text-muted">El importe definitivo lo confirma el servidor.</p>
        </section>

        {staff ? (
          <section className="rounded-card border-2 border-dashed border-staff bg-staff/10 p-4" aria-label="Venta al personal">
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-staff"><UserIcon className="size-5" />Venta al personal</p>
            <p className="mt-1 text-lg">
              Se anota a cuenta de <strong>{staff.name}</strong>. No ingresa dinero a la caja.
            </p>
          </section>
        ) : (
          <section>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Medio de pago</h3>
            <PaymentMethodPicker value={method} onChange={setMethod} disabled={submitting} />
          </section>
        )}

        {!staff && method === 'cash' ? (
          <section className="animate-rise space-y-3 rounded-card border border-line bg-panel-2 p-4">
            <div>
              <label htmlFor="paid-with" className="mb-1.5 block text-sm font-semibold text-muted">
                Paga con <span className="font-normal">(opcional)</span>
              </label>
              <input
                id="paid-with"
                inputMode="decimal"
                autoComplete="off"
                value={paidText}
                onChange={(e) => setPaidText(e.target.value)}
                placeholder="Monto entregado"
                aria-invalid={paid.status === 'short' || paid.status === 'invalid' ? true : undefined}
                aria-describedby="paid-with-result"
                className={cn(
                  'tnum min-h-14 w-full rounded-full border-2 bg-ink px-4 font-display text-3xl font-bold',
                  paidBlocks ? 'border-danger' : 'border-line focus:border-volt',
                )}
              />
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Accesos rápidos de billetes">
              {bills.map((b, i) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setPaidText(String(b))}
                  className="tnum min-h-touch rounded-full bg-panel-3 px-4 text-base font-bold transition active:scale-95 hover:bg-line"
                >
                  {i === 0 && b === Math.ceil(total) ? 'Justo' : formatCurrency(b)}
                </button>
              ))}
            </div>
            <div id="paid-with-result" aria-live="polite" className="min-h-8">
              {paid.status === 'ok' ? (
                <p className="text-lg">
                  Vuelto: <strong className="tnum font-display text-4xl text-volt">{formatCurrency(paid.change)}</strong>
                </p>
              ) : paid.status === 'short' ? (
                <p className="font-semibold text-danger">
                  {paid.error} Faltan {formatCurrency(paid.missing)}.
                </p>
              ) : paid.status === 'invalid' ? (
                <p className="font-semibold text-danger">{paid.error}</p>
              ) : (
                <p className="text-sm text-muted">Ayuda visual para el vuelto: no se registra.</p>
              )}
            </div>
          </section>
        ) : null}

        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line bg-panel-2/60 px-5 py-3.5">
        <Button size="lg" onClick={onClose} disabled={submitting}>
          Volver
        </Button>
        <Button
          variant="primary"
          size="lg"
          className="min-w-52 flex-1 text-base! font-semibold uppercase tracking-[0.16em] sm:flex-none"
          disabled={!canPay}
          loading={submitting}
          onClick={pay}
        >
          {error ? 'Reintentar' : staff ? `Anotar ${formatCurrency(total)}` : `Cobrar ${formatCurrency(total)}`}
        </Button>
      </div>
    </>
  )
}
