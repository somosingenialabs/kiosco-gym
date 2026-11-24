'use server'

import {
  fetchAll,
  getAuthContext,
  guarded,
  guardedRead,
  revalidate,
  ROUTES,
  unauthorized,
  validationFail,
} from '@/lib/action-utils'
import { fromDbError, ok } from '@/lib/errors'
import { mapSaleLine, mapSaleResult, SALE_LINE_SELECT } from '@/lib/mappers'
import { registerSaleSchema, salesFilterSchema } from '@/lib/validation'
import type { ActionResult, RegisterSaleInput, SaleLine, SaleType } from '@/types/domain'

/**
 * Registra un cobro. El precio nunca viene del cliente: lo lee la función SQL de la base.
 * saleType 'regular' cobra con medio de pago a precio de venta; 'staff' se anota a cuenta del
 * empleado a precio de costo (cost_price) y no ingresa a la caja.
 * saleGroupId lo genera el cliente por intento de cobro; reintentar con el mismo id es seguro
 * (devuelve el resultado original sin volver a descontar stock).
 */
export async function registerSale(input: RegisterSaleInput): Promise<ActionResult<{ saleGroupId: string; total: number }>> {
  return guarded('registerSale', async () => {
    const auth = await getAuthContext(['kiosk', 'admin'])
    if (!auth) return unauthorized()
    const parsed = registerSaleSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)
    const v = parsed.data

    const { data, error } = await auth.supabase.rpc('register_sale', {
      p_sale_group_id: v.saleGroupId,
      p_sale_type: v.saleType,
      p_payment_method: v.saleType === 'regular' ? v.paymentMethod : null,
      p_staff_member_id: v.saleType === 'staff' ? v.staffMemberId : null,
      p_items: v.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
    })
    if (error) return fromDbError(error, 'registerSale')

    revalidate(ROUTES.kiosk, ROUTES.inventory, ROUTES.movements, ROUTES.cash, ROUTES.sales)
    if (v.saleType === 'staff') revalidate(ROUTES.staff)
    return ok(mapSaleResult(data))
  })
}

/**
 * Historial de ventas (una fila por línea), solo admin, más recientes primero.
 * `from` y `to` son ISO 8601 y ambos extremos son inclusivos. Sin saleType incluye ambos tipos.
 */
export async function getSales(opts?: {
  from?: string
  to?: string
  saleType?: SaleType
  staffMemberId?: string
}): Promise<SaleLine[]> {
  return guardedRead('getSales', [], async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return []
    const parsed = salesFilterSchema.safeParse(opts)
    if (!parsed.success) return []
    const range = parsed.data ?? {}

    const rows = await fetchAll((a, b) => {
      let q = auth.supabase
        .from('sales')
        .select(SALE_LINE_SELECT)
        .order('sold_at', { ascending: false })
        .order('id')
      if (range.from) q = q.gte('sold_at', range.from)
      if (range.to) q = q.lte('sold_at', range.to)
      if (range.saleType) q = q.eq('sale_groups.sale_type', range.saleType)
      if (range.staffMemberId) q = q.eq('sale_groups.staff_member_id', range.staffMemberId)
      return q.range(a, b)
    })
    return rows.map(mapSaleLine)
  })
}
