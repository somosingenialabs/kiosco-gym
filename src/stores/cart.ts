'use client'

import { useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import {
  addToItems,
  cartCount,
  cartTotal,
  reconcileItems,
  sanitizeItems,
  setItemQuantity,
  type CartItem,
  type CartProductRef,
  type KnownProduct,
  type ReconcileChange,
} from '@/lib/cart-logic'

export const CART_STORAGE_KEY = 'gym-kiosk-cart'

type CartState = {
  items: CartItem[]
  /** `max` = stock conocido: la cantidad nunca lo supera. */
  add: (product: CartProductRef, max?: number) => void
  increment: (productId: string, max?: number) => void
  decrement: (productId: string) => void
  setQuantity: (productId: string, quantity: number, max?: number) => void
  remove: (productId: string) => void
  clear: () => void
  /** Reemplaza las líneas (reconciliación y corrección por INSUFFICIENT_STOCK). */
  replaceItems: (items: CartItem[]) => void
  reconcile: (products: readonly KnownProduct[]) => ReconcileChange[]
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      add: (product, max) => set((s) => ({ items: addToItems(s.items, product, max) })),
      increment: (productId, max) =>
        set((s) => {
          const it = s.items.find((i) => i.productId === productId)
          return it ? { items: setItemQuantity(s.items, productId, it.quantity + 1, max) } : s
        }),
      decrement: (productId) =>
        set((s) => {
          const it = s.items.find((i) => i.productId === productId)
          return it ? { items: setItemQuantity(s.items, productId, it.quantity - 1) } : s
        }),
      setQuantity: (productId, quantity, max) =>
        set((s) => ({ items: setItemQuantity(s.items, productId, quantity, max) })),
      remove: (productId) => set((s) => ({ items: s.items.filter((i) => i.productId !== productId) })),
      clear: () => set({ items: [] }),
      replaceItems: (items) => set({ items }),
      reconcile: (products) => {
        const { items, changes } = reconcileItems(get().items, products)
        if (changes.length > 0) set({ items })
        return changes
      },
    }),
    {
      name: CART_STORAGE_KEY,
      version: 1,
      // Sin localStorage (servidor) no hay storage; el medio de pago no se persiste: solo las líneas.
      storage: createJSONStorage(() => (typeof localStorage === 'undefined' ? undefined! : localStorage)),
      partialize: (s) => ({ items: s.items }),
      // La hidratación es manual (rehydrate) para que el primer render del cliente coincida con el del servidor.
      skipHydration: true,
      merge: (persisted, current) => ({
        ...current,
        items: sanitizeItems((persisted as { items?: unknown } | undefined)?.items),
      }),
    },
  ),
)

/** Selectores. */
export const selectTotal = (s: { items: CartItem[] }) => cartTotal(s.items)
export const selectCount = (s: { items: CartItem[] }) => cartCount(s.items)

/** true recién cuando el store terminó de leer localStorage (evita errores de hidratación). */
export function useCartHydrated(): boolean {
  return useSyncExternalStore(
    (cb) => useCartStore.persist.onFinishHydration(cb),
    () => useCartStore.persist.hasHydrated(),
    () => false,
  )
}
