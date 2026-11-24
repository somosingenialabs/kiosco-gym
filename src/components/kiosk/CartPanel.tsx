'use client'

import { Monogram } from '@/components/ui/Brand'
import { useState } from 'react'
import type { CartItem } from '@/lib/cart-logic'
import { lineSubtotal } from '@/lib/cart-logic'
import { cn } from '@/lib/cn'
import { formatCurrency } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ChevronIcon, CartIcon, MinusIcon, PlusIcon, TrashIcon, XIcon } from '@/components/ui/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { ProductImage } from '@/components/ui/ProductImage'

type Props = {
  hydrated: boolean
  items: CartItem[]
  total: number
  count: number
  /** Stock conocido por producto: tope de la cantidad. */
  stockById: Record<string, number>
  /** Mensajes por línea (p. ej. por INSUFFICIENT_STOCK). */
  issues: Record<string, string>
  notices: string[]
  onDismissNotices: () => void
  onIncrement: (id: string) => void
  onDecrement: (id: string) => void
  onRemove: (id: string) => void
  onClear: () => void
  onCheckout: () => void
  /** Venta al personal: precios a costo, estilo propio y cobro a cuenta del empleado. */
  staffMode?: boolean
  /** Sin empleado elegido o con ítems sin costo: no se puede cobrar. */
  checkoutBlocked?: boolean
}

export function CartPanel({ hydrated, items, total, count, stockById, issues, notices, onDismissNotices, onIncrement, onDecrement, onRemove, onClear, onCheckout, staffMode = false, checkoutBlocked = false }: Props) {
  const [expanded, setExpanded] = useState(false)
  const empty = hydrated && items.length === 0

  return (
    <aside
      aria-label="Carrito"
      className={cn(
        'z-30 flex flex-col',
        staffMode ? 'border-dashed bg-panel-2 max-lg:border-staff lg:border-staff' : 'bg-panel max-lg:border-line',
        'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:rounded-t-card max-lg:border-t-2 max-lg:shadow-[0_-14px_40px_rgb(0_0_0/0.55)]',
        'lg:h-full lg:w-[24rem] lg:shrink-0 lg:border-l-2',
        !staffMode && 'lg:border-line',
      )}
    >
      {/* Barra para desplegar (solo pantallas angostas) */}
      <button
        type="button"
        className="flex min-h-touch items-center justify-between gap-3 px-4 py-2 lg:hidden"
        aria-expanded={expanded}
        aria-controls="cart-lines"
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em]">
          <CartIcon className={cn('size-5 shrink-0', staffMode ? 'text-staff' : 'text-volt')} />
          {staffMode ? 'Consumo personal' : 'Carrito'}
          <span className="rounded-full bg-panel-3 px-2 py-0.5 text-sm">{hydrated ? count : '…'}</span>
        </span>
        <ChevronIcon className={cn('size-6 text-muted transition-transform', expanded && 'rotate-180')} />
      </button>

      <div className="hidden items-center justify-between gap-3 px-5 pb-2 pt-4 lg:flex">
        <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase tracking-wide">
          <CartIcon className={cn('size-6 shrink-0', staffMode ? 'text-staff' : 'text-volt')} />
          {staffMode ? 'Consumo personal' : 'Carrito'}
        </h2>
        <ClearButton disabled={!hydrated || items.length === 0} onConfirm={onClear} />
      </div>

      <div
        id="cart-lines"
        className={cn('min-h-0 flex-1 flex-col overflow-y-auto px-3 lg:flex', expanded ? 'flex max-lg:max-h-[56dvh]' : 'hidden')}
      >
        {notices.length > 0 ? (
          <div role="status" className="mb-2 rounded-ctl border border-flame/60 bg-flame/10 p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-flame">Actualizamos el carrito</p>
              <button type="button" onClick={onDismissNotices} aria-label="Cerrar aviso" className="-m-2 grid size-touch place-items-center text-muted">
                <XIcon className="size-4" />
              </button>
            </div>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {notices.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {hydrated && items.length > 0 ? (
          <div className="flex justify-end lg:hidden">
            <ClearButton disabled={false} onConfirm={onClear} />
          </div>
        ) : null}

        {!hydrated ? (
          <div className="space-y-2 py-1" aria-busy="true" aria-label="Cargando carrito">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : empty ? (
          <div className="grid flex-1 place-items-center px-6 py-10 text-center text-muted">
            <div className="relative isolate">
              <Monogram className="inset-x-0 -top-10 text-center text-[11rem]" />
              <CartIcon className="mx-auto mb-3 size-10 opacity-50" />
              <p className="font-display text-2xl font-bold uppercase text-fg">Carrito vacío</p>
              <p className="text-sm">Tocá un producto para agregarlo.</p>
            </div>
          </div>
        ) : (
          <ul className="space-y-2 pb-2">
            {items.map((it) => {
              const stock = stockById[it.productId]
              const atMax = stock !== undefined && it.quantity >= stock
              const issue = issues[it.productId]
              return (
                <li
                  key={it.productId}
                  className={cn('rounded-ctl border-2 bg-panel-2 p-2.5', issue ? 'border-flame' : 'border-transparent')}
                  aria-label={it.name}
                >
                  <div className="flex gap-3">
                    <ProductImage src={it.imageUrl} alt={it.name} sizes="56px" className="size-14 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold leading-tight">{it.name}</p>
                      <p className="tnum text-xs text-muted">{staffMode ? 'Costo ' : ''}{formatCurrency(it.price)} c/u</p>
                    </div>
                    <p className="tnum self-start font-display text-2xl font-bold leading-none">{formatCurrency(lineSubtotal(it))}</p>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <QtyButton label={`Quitar una unidad de ${it.name}`} onClick={() => onDecrement(it.productId)}>
                        <MinusIcon className="size-5" />
                      </QtyButton>
                      <span className="tnum min-w-10 text-center font-display text-3xl font-bold leading-none" aria-live="polite" aria-label={`Cantidad: ${it.quantity}`}>
                        {it.quantity}
                      </span>
                      <QtyButton label={`Sumar una unidad de ${it.name}`} onClick={() => onIncrement(it.productId)} disabled={atMax}>
                        <PlusIcon className="size-5" />
                      </QtyButton>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(it.productId)}
                      aria-label={`Quitar ${it.name} del carrito`}
                      className="grid size-touch place-items-center rounded-full text-muted transition hover:bg-danger/15 hover:text-danger active:scale-90"
                    >
                      <TrashIcon className="size-5" />
                    </button>
                  </div>
                  {atMax && !issue ? <p className="mt-1 text-xs text-flame">Máximo disponible ({stock}).</p> : null}
                  {issue ? <p className="mt-1.5 text-sm font-semibold text-flame">{issue}</p> : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="border-t-2 border-line bg-panel pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:px-5 lg:pb-5">
        <div className="flex items-center gap-3 lg:block">
          <div className="flex shrink-0 flex-col lg:mb-2.5 lg:flex-row lg:items-end lg:justify-between">
            <span className={cn('text-xs font-semibold uppercase tracking-wider lg:text-sm', staffMode ? 'text-staff' : 'text-muted')}>{staffMode ? 'Total a costo' : 'Total'}</span>
            <span className="tnum font-display text-4xl font-bold leading-none text-fg lg:text-5xl" aria-live="polite">
              {formatCurrency(hydrated ? total : 0)}
            </span>
          </div>
          {staffMode ? (
            <button
              type="button"
              className="min-h-14 flex-1 rounded-full bg-staff px-6 text-base font-bold uppercase tracking-[0.16em] text-staff-ink transition active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-panel-3 disabled:text-muted max-lg:w-auto lg:w-full"
              disabled={!hydrated || items.length === 0 || checkoutBlocked}
              onClick={onCheckout}
            >
              Anotar a cuenta
            </button>
          ) : (
            <Button variant="primary" size="xl" className="min-h-14 flex-1 text-base! font-semibold uppercase tracking-[0.16em] max-lg:w-auto lg:w-full" disabled={!hydrated || items.length === 0} onClick={onCheckout}>
              Cobrar
            </Button>
          )}
        </div>
      </div>
    </aside>
  )
}

function QtyButton({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid size-12 place-items-center rounded-full bg-panel-3 text-fg transition active:scale-90 active:bg-line disabled:opacity-35"
    >
      {children}
    </button>
  )
}

function ClearButton({ onConfirm, disabled, compact }: { onConfirm: () => void; disabled?: boolean; compact?: boolean }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button variant={compact ? 'secondary' : 'ghost'} size={compact ? 'xl' : 'md'} disabled={disabled} onClick={() => setAsking(true)} aria-label="Vaciar carrito" className={compact ? 'px-5' : 'text-muted hover:text-danger'}>
        <TrashIcon className="size-5" />
        {compact ? null : 'Vaciar'}
      </Button>
      <ClearDialog open={asking} onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); onConfirm() }} />
    </>
  )
}

function ClearDialog({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <ConfirmDialog open={open} title="Vaciar carrito" confirmLabel="Sí, vaciar" danger onCancel={onCancel} onConfirm={onConfirm}>
      Se van a quitar todos los productos del carrito. Esta acción no registra ninguna venta.
    </ConfirmDialog>
  )
}
