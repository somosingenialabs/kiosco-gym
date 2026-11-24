'use server'

import { fetchAll, getAuthContext, guardedRead } from '@/lib/action-utils'
import { mapStockMovement, STOCK_MOVEMENT_SELECT } from '@/lib/mappers'
import { stockMovementsFilterSchema } from '@/lib/validation'
import type { StockMovement, StockReason } from '@/types/domain'

/** Historial de movimientos de stock, solo admin, más recientes primero. `from`/`to` inclusivos (ISO 8601). */
export async function getStockMovements(opts?: {
  productId?: string
  reason?: StockReason
  from?: string
  to?: string
}): Promise<StockMovement[]> {
  return guardedRead('getStockMovements', [], async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return []
    const parsed = stockMovementsFilterSchema.safeParse(opts)
    if (!parsed.success) return []
    const f = parsed.data ?? {}

    const rows = await fetchAll((a, b) => {
      let q = auth.supabase
        .from('stock_movements')
        .select(STOCK_MOVEMENT_SELECT)
        .order('created_at', { ascending: false })
        .order('id')
      if (f.productId) q = q.eq('product_id', f.productId)
      if (f.reason) q = q.eq('reason', f.reason)
      if (f.from) q = q.gte('created_at', f.from)
      if (f.to) q = q.lte('created_at', f.to)
      return q.range(a, b)
    })
    return rows.map(mapStockMovement)
  })
}
