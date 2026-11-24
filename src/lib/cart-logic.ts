/**
 * Lógica pura del carrito (sin React ni Zustand): fácil de probar.
 * El total es informativo: el servidor calcula el definitivo.
 */
import type { Product } from '@/types/domain'

export type CartItem = {
  productId: string
  quantity: number
  // Copias solo para mostrar; la fuente de verdad es el servidor.
  name: string
  price: number
  imageUrl: string | null
}

export type CartProductRef = Pick<Product, 'id' | 'name' | 'price' | 'imageUrl'>
export type KnownProduct = Pick<Product, 'id' | 'name' | 'price' | 'imageUrl' | 'stockQuantity' | 'isActive'>

export const LOW_STOCK_THRESHOLD = 5

const cents = (n: number) => Math.round(n * 100)

export function lineSubtotal(item: Pick<CartItem, 'price' | 'quantity'>): number {
  return (cents(item.price) * item.quantity) / 100
}

export function cartTotal(items: readonly CartItem[]): number {
  return items.reduce((acc, i) => acc + cents(i.price) * i.quantity, 0) / 100
}

export function cartCount(items: readonly CartItem[]): number {
  return items.reduce((acc, i) => acc + i.quantity, 0)
}

/** Limita una cantidad a [0, max]; sin max (stock desconocido) solo exige entero >= 0. */
export function clampQuantity(quantity: number, max?: number): number {
  if (!Number.isFinite(quantity)) return 0
  const q = Math.max(0, Math.floor(quantity))
  return max === undefined ? q : Math.min(q, Math.max(0, Math.floor(max)))
}

/** Agrega una unidad (o crea la línea). No supera `max`. */
export function addToItems(items: readonly CartItem[], product: CartProductRef, max?: number): CartItem[] {
  const idx = items.findIndex((i) => i.productId === product.id)
  if (idx === -1) {
    if (clampQuantity(1, max) < 1) return [...items]
    return [
      ...items,
      { productId: product.id, quantity: 1, name: product.name, price: product.price, imageUrl: product.imageUrl },
    ]
  }
  const next = clampQuantity(items[idx].quantity + 1, max)
  return items.map((i, n) => (n === idx ? { ...i, quantity: next } : i))
}

export function setItemQuantity(items: readonly CartItem[], productId: string, quantity: number, max?: number): CartItem[] {
  const q = clampQuantity(quantity, max)
  if (q <= 0) return items.filter((i) => i.productId !== productId)
  return items.map((i) => (i.productId === productId ? { ...i, quantity: q } : i))
}

export type ReconcileChange = {
  productId: string
  name: string
  kind: 'removed' | 'reduced' | 'price'
  from: number
  to: number
}

/**
 * Compara el carrito persistido con los productos actuales del servidor:
 * quita inactivos/inexistentes/sin stock, recorta cantidades al stock y actualiza el precio mostrado.
 */
export function reconcileItems(
  items: readonly CartItem[],
  products: readonly KnownProduct[],
): { items: CartItem[]; changes: ReconcileChange[] } {
  const byId = new Map(products.map((p) => [p.id, p]))
  const out: CartItem[] = []
  const changes: ReconcileChange[] = []
  for (const item of items) {
    const p = byId.get(item.productId)
    if (!p || !p.isActive || p.stockQuantity <= 0) {
      changes.push({ productId: item.productId, name: item.name, kind: 'removed', from: item.quantity, to: 0 })
      continue
    }
    let next: CartItem = { ...item, name: p.name, imageUrl: p.imageUrl }
    if (item.quantity > p.stockQuantity) {
      changes.push({ productId: item.productId, name: p.name, kind: 'reduced', from: item.quantity, to: p.stockQuantity })
      next = { ...next, quantity: p.stockQuantity }
    }
    if (cents(item.price) !== cents(p.price)) {
      changes.push({ productId: item.productId, name: p.name, kind: 'price', from: item.price, to: p.price })
      next = { ...next, price: p.price }
    }
    out.push(next)
  }
  return { items: out, changes }
}

/** Frase en español para un cambio de reconciliación. */
export function describeChange(c: ReconcileChange, money: (n: number) => string): string {
  if (c.kind === 'removed') return `“${c.name}” ya no está disponible y se quitó del carrito.`
  if (c.kind === 'reduced') return `“${c.name}”: quedan ${c.to}, ajustamos la cantidad (tenías ${c.from}).`
  return `“${c.name}” cambió de precio: ahora ${money(c.to)}.`
}

export type StockFix = { items: CartItem[]; kind: 'removed' | 'reduced' | 'unchanged'; name: string | null; to: number }

/** Respuesta a INSUFFICIENT_STOCK: deja la línea en `available` (o la quita si es 0). El resto no se toca. */
export function applyInsufficientStock(items: readonly CartItem[], productId: string, available: number): StockFix {
  const item = items.find((i) => i.productId === productId)
  if (!item) return { items: [...items], kind: 'unchanged', name: null, to: 0 }
  const to = clampQuantity(available)
  if (to <= 0) return { items: items.filter((i) => i.productId !== productId), kind: 'removed', name: item.name, to: 0 }
  if (item.quantity <= to) return { items: [...items], kind: 'unchanged', name: item.name, to: item.quantity }
  return {
    items: items.map((i) => (i.productId === productId ? { ...i, quantity: to } : i)),
    kind: 'reduced',
    name: item.name,
    to,
  }
}

/** Billetes habituales para "Paga con". */
export const QUICK_BILLS = [1000, 2000, 5000, 10000, 20000] as const

/** Accesos rápidos: "Justo" + billetes que alcanzan (los dos más cercanos hacia arriba, sin repetir). */
export function suggestBills(total: number): number[] {
  const exact = Math.ceil(total)
  const bigger: number[] = QUICK_BILLS.filter((b) => b >= total)
  const picks: number[] = bigger.slice(0, 3)
  if (picks.length === 0) {
    // Total mayor que cualquier billete: redondeo a múltiplos de 1.000 / 5.000 / 10.000
    const step = total > 50000 ? 10000 : total > 20000 ? 5000 : 1000
    picks.push(Math.ceil(total / step) * step, Math.ceil(total / step) * step + step)
  }
  return Array.from(new Set([exact, ...picks]))
}

export type PaidWithCheck =
  | { status: 'empty' }
  | { status: 'invalid'; error: string }
  | { status: 'short'; error: string; missing: number }
  | { status: 'ok'; change: number }

/** "Paga con" es opcional y solo una ayuda visual: no se envía al servidor. */
export function checkPaidWith(total: number, paidWith: number | null): PaidWithCheck {
  if (paidWith === null) return { status: 'empty' }
  if (!Number.isFinite(paidWith) || paidWith < 0) return { status: 'invalid', error: 'Ingresá un monto válido.' }
  const diff = cents(paidWith) - cents(total)
  if (diff < 0) {
    return { status: 'short', error: 'El monto es menor al total.', missing: -diff / 100 }
  }
  return { status: 'ok', change: diff / 100 }
}

/** Sanea lo leído de localStorage: descarta cualquier cosa con forma inesperada. */
export function sanitizeItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: CartItem[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    if (typeof o.productId !== 'string' || seen.has(o.productId)) continue
    if (typeof o.name !== 'string' || typeof o.price !== 'number' || !Number.isFinite(o.price) || o.price < 0) continue
    const q = typeof o.quantity === 'number' ? Math.floor(o.quantity) : 0
    if (!(q >= 1)) continue
    seen.add(o.productId)
    out.push({
      productId: o.productId,
      quantity: q,
      name: o.name,
      price: o.price,
      imageUrl: typeof o.imageUrl === 'string' ? o.imageUrl : null,
    })
  }
  return out
}
