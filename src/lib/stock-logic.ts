/** Lógica pura de ajuste de stock: convierte "tipo + cantidad" al delta con signo que exige el backend. */
import { MAX_ADJUST } from '@/lib/validation'

export type AdjustKind = 'restock' | 'loss' | 'adjustment'
export type AdjustDirection = 'add' | 'remove'

export const ADJUST_KIND_LABELS: Record<AdjustKind, string> = {
  restock: 'Reposición',
  loss: 'Pérdida o vencimiento',
  adjustment: 'Ajuste',
}

/** Reposición suma; Pérdida resta; Ajuste suma o resta según `direction`. */
export function toSignedDelta(kind: AdjustKind, quantity: number, direction: AdjustDirection = 'add'): number {
  const q = Math.abs(quantity)
  if (kind === 'restock') return q
  if (kind === 'loss') return -q
  return direction === 'remove' ? -q : q
}

export type AdjustCheck =
  | { ok: true; delta: number; resulting: number }
  | { ok: false; error: string | null; delta: number | null; resulting: number | null }

/** `quantity` es el número tal cual lo tipeó la persona (siempre positivo). */
export function checkAdjust(input: {
  kind: AdjustKind
  direction: AdjustDirection
  quantity: number | null
  currentStock: number
}): AdjustCheck {
  const { kind, direction, quantity, currentStock } = input
  if (quantity === null) return { ok: false, error: null, delta: null, resulting: null }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { ok: false, error: 'Ingresá una cantidad entera mayor a cero.', delta: null, resulting: null }
  }
  if (quantity > MAX_ADJUST) {
    return { ok: false, error: 'La cantidad es demasiado grande.', delta: null, resulting: null }
  }
  const delta = toSignedDelta(kind, quantity, direction)
  const resulting = currentStock + delta
  if (resulting < 0) {
    return {
      ok: false,
      error: `No puede quedar stock negativo: hay ${currentStock} y restarías ${quantity}.`,
      delta,
      resulting,
    }
  }
  return { ok: true, delta, resulting }
}
