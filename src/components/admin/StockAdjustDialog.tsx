'use client'

import { useState } from 'react'
import type { Product } from '@/types/domain'
import { parseIntegerInput, formatInt, formatSignedInt } from '@/lib/format'
import { cn } from '@/lib/cn'
import { ADJUST_KIND_LABELS, checkAdjust, toSignedDelta, type AdjustDirection, type AdjustKind } from '@/lib/stock-logic'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { TextAreaField, TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/Notice'
import type { InventoryActions } from './actions'

const KINDS: AdjustKind[] = ['restock', 'loss', 'adjustment']
const HINTS: Record<AdjustKind, string> = {
  restock: 'Suma unidades al stock.',
  loss: 'Resta unidades por rotura, vencimiento o merma.',
  adjustment: 'Corrige el stock tras un conteo: puede sumar o restar.',
}

export function StockAdjustDialog({
  product,
  actions,
  onClose,
}: {
  product: Product | null
  actions: Pick<InventoryActions, 'adjustStock'>
  onClose: () => void
}) {
  return (
    <Dialog open={product !== null} onClose={onClose} title="Ajustar stock" size="md" bare>
      {product ? <Body key={product.id} product={product} actions={actions} onClose={onClose} /> : null}
    </Dialog>
  )
}

function Body({ product, actions, onClose }: { product: Product; actions: Pick<InventoryActions, 'adjustStock'>; onClose: () => void }) {
  const [kind, setKind] = useState<AdjustKind>('restock')
  const [direction, setDirection] = useState<AdjustDirection>('add')
  const [qtyText, setQtyText] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const qty = parseIntegerInput(qtyText)
  const check = checkAdjust({ kind, direction, quantity: qty, currentStock: product.stockQuantity })

  async function submit() {
    if (!check.ok || busy) return
    setBusy(true)
    setError(null)
    // La UI pide cantidad + tipo; el backend exige delta con signo coherente con el motivo.
    const res = await actions.adjustStock(product.id, {
      delta: toSignedDelta(kind, qty ?? 0, direction),
      reason: kind,
      ...(note.trim() ? { note: note.trim() } : {}),
    })
    setBusy(false)
    if (res.ok) onClose()
    else setError(res.error.message)
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <p className="text-lg">
          <strong>{product.name}</strong> · stock actual <strong className="tnum">{formatInt(product.stockQuantity)}</strong>
        </p>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-muted">Tipo de ajuste</legend>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  'min-h-touch rounded-full border-2 px-3 py-2 text-sm font-bold transition active:scale-95',
                  kind === k ? 'border-volt bg-volt text-volt-ink' : 'border-line bg-panel-2 hover:border-volt/60',
                )}
              >
                {ADJUST_KIND_LABELS[k]}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-muted">{HINTS[kind]}</p>
        </fieldset>

        {kind === 'adjustment' ? (
          <div role="radiogroup" aria-label="Dirección del ajuste" className="grid grid-cols-2 gap-2">
            {(['add', 'remove'] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={direction === d}
                onClick={() => setDirection(d)}
                className={cn(
                  'min-h-touch rounded-full border-2 px-3 font-bold transition active:scale-95',
                  direction === d ? 'border-volt bg-panel-3' : 'border-line bg-panel-2',
                )}
              >
                {d === 'add' ? '+ Sumar' : '− Restar'}
              </button>
            ))}
          </div>
        ) : null}

        <TextField
          label="Cantidad de unidades"
          inputMode="numeric"
          autoComplete="off"
          value={qtyText}
          onChange={(e) => setQtyText(e.target.value)}
          placeholder="0"
          error={!check.ok ? check.error : null}
          autoFocus
        />

        <div
          aria-live="polite"
          data-testid="stock-preview"
          className="flex items-center justify-between rounded-ctl border-2 border-line bg-panel-2 px-4 py-3"
        >
          <span className="text-sm font-semibold uppercase tracking-wider text-muted">Stock resultante</span>
          <span className="tnum font-display text-3xl font-bold">
            {formatInt(product.stockQuantity)}
            {check.delta !== null ? (
              <>
                {' '}
                <span className={cn('text-xl', check.delta >= 0 ? 'text-volt' : 'text-danger')}>{formatSignedInt(check.delta)}</span>
                {' → '}
                <span className={check.ok ? '' : 'text-danger'}>{formatInt(check.resulting ?? 0)}</span>
              </>
            ) : null}
          </span>
        </div>

        <TextAreaField label="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Ej.: llegó pedido del proveedor" className="[&_textarea]:min-h-20" />

        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>
      <div className="flex justify-end gap-3 border-t border-line bg-panel-2/60 px-5 py-3.5">
        <Button onClick={onClose} disabled={busy}>
          Cancelar
        </Button>
        <Button variant="primary" onClick={submit} disabled={!check.ok} loading={busy}>
          Aplicar ajuste
        </Button>
      </div>
    </>
  )
}
