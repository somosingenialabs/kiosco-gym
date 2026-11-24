/**
 * Lógica pura de la venta al personal (sin React): precios a costo, ítems sin costo,
 * margen de un producto y saldo resultante de una liquidación.
 */
import type { Product, SaleType, StaffMember } from '@/types/domain'
import type { CartItem } from '@/lib/cart-logic'

export type SaleMode = 'regular' | 'staff'

const cents = (n: number) => Math.round(n * 100)

type CostRef = Pick<Product, 'id' | 'costPrice'>

/** Precio unitario según el modo. En modo personal, sin costo cargado devuelve null. */
export function unitPriceFor(mode: SaleMode, p: Pick<Product, 'price' | 'costPrice'>): number | null {
  return mode === 'staff' ? p.costPrice : p.price
}

/** Líneas del carrito valuadas a costo. Los precios guardados en el store no se tocan. Sin costo: precio 0 (la línea se marca aparte). */
export function staffCartItems(items: readonly CartItem[], products: readonly CostRef[]): CartItem[] {
  const byId = new Map(products.map((p) => [p.id, p.costPrice]))
  return items.map((i) => ({ ...i, price: byId.get(i.productId) ?? 0 }))
}

/** Ítems del carrito cuyo producto no tiene costo (o ya no está en la lista). */
export function itemsWithoutCost(items: readonly CartItem[], products: readonly CostRef[]): CartItem[] {
  const byId = new Map(products.map((p) => [p.id, p.costPrice]))
  return items.filter((i) => byId.get(i.productId) == null)
}

export function removeItems(items: readonly CartItem[], ids: readonly string[]): CartItem[] {
  const gone = new Set(ids)
  return items.filter((i) => !gone.has(i.productId))
}

/** Margen sobre el precio de venta. Sin costo -> null. Puede ser negativo. */
export function productMargin(price: number, costPrice: number | null): { amount: number; percent: number | null } | null {
  if (costPrice === null) return null
  const amount = (cents(price) - cents(costPrice)) / 100
  return { amount, percent: price > 0 ? Math.round((amount / price) * 1000) / 10 : null }
}

/** Saldo que quedaría tras una liquidación. `exceeds` = el monto supera lo que debe el empleado. */
export function settlementPreview(balance: number, amount: number): { resulting: number; exceeds: boolean } {
  const resulting = (cents(balance) - cents(amount)) / 100
  return { resulting, exceeds: resulting < 0 }
}

/** Estado de un saldo: positivo = el empleado debe; negativo = saldo a su favor. */
export function balanceInfo(balance: number): { label: string; tone: 'zero' | 'owes' | 'credit' } {
  const c = cents(balance)
  if (c === 0) return { label: 'Al día', tone: 'zero' }
  return c > 0 ? { label: 'Debe', tone: 'owes' } : { label: 'A favor del empleado', tone: 'credit' }
}

export const SALE_TYPE_LABELS: Record<SaleType, string> = { regular: 'Venta', staff: 'Personal' }

/** Estado del modo de venta del kiosco. No se persiste: una recarga vuelve a "Venta". */
export type ModeState = { mode: SaleMode; staff: StaffMember | null }
export type ModeAction =
  | { type: 'select'; staff: StaffMember } // entra al modo personal o cambia de empleado
  | { type: 'clear_staff' } // el empleado ya no está disponible: sigue en modo personal, sin empleado
  | { type: 'exit' } // vuelve a Venta
  | { type: 'sale_done' } // venta al personal exitosa: vuelve a Venta

export const INITIAL_MODE: ModeState = { mode: 'regular', staff: null }

export function modeReducer(state: ModeState, action: ModeAction): ModeState {
  switch (action.type) {
    case 'select':
      return { mode: 'staff', staff: action.staff }
    case 'clear_staff':
      return state.mode === 'staff' ? { mode: 'staff', staff: null } : state
    case 'exit':
    case 'sale_done':
      return INITIAL_MODE
  }
}
