/**
 * ÚNICO lugar donde se traduce snake_case (base de datos) a camelCase (contrato).
 * Todo lo que llega como JSON de las funciones SQL se valida con Zod antes de mapearse.
 */
import { z } from 'zod'
import type { Database } from '@/types/database'
import type {
  CashSession,
  CashSummary,
  Category,
  PaymentMethod,
  Product,
  SaleLine,
  SaleType,
  StaffAccount,
  StaffMember,
  StaffSettlement,
  StockMovement,
  StockReason,
} from '@/types/domain'

type ProductRow = Database['public']['Tables']['products']['Row']
type CashSessionRow = Database['public']['Tables']['cash_sessions']['Row']
type StaffMemberRow = Database['public']['Tables']['staff_members']['Row']

export const PRODUCT_COLUMNS =
  'id, name, description, category, price, cost_price, stock_quantity, image_url, serving_size, calories, protein, carbs, fats, is_active, created_at'
export const CASH_SESSION_COLUMNS =
  'id, status, opened_at, opening_cash, closed_at, expected_cash, counted_cash, difference, notes, opened_by_name, closed_by_name'

const num = (v: number | string): number => (typeof v === 'number' ? v : Number(v))
const numOrNull = (v: number | string | null): number | null => (v === null ? null : num(v))
const iso = (v: string): string => {
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? v : d.toISOString()
}
const isoOrNull = (v: string | null): string | null => (v === null ? null : iso(v))

export function mapProduct(row: Pick<ProductRow, 'id' | 'name' | 'description' | 'category' | 'price' | 'cost_price' | 'stock_quantity' | 'image_url' | 'serving_size' | 'calories' | 'protein' | 'carbs' | 'fats' | 'is_active' | 'created_at'>): Product {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category as Category,
    price: num(row.price),
    costPrice: numOrNull(row.cost_price),
    stockQuantity: row.stock_quantity,
    imageUrl: row.image_url,
    servingSize: row.serving_size,
    calories: row.calories,
    protein: numOrNull(row.protein),
    carbs: numOrNull(row.carbs),
    fats: numOrNull(row.fats),
    isActive: row.is_active,
    createdAt: iso(row.created_at),
  }
}

type CashSessionLike = Pick<
  CashSessionRow,
  'id' | 'status' | 'opened_at' | 'opening_cash' | 'closed_at' | 'expected_cash' | 'counted_cash' | 'difference' | 'notes' | 'opened_by_name' | 'closed_by_name'
>

export function mapCashSession(row: CashSessionLike): CashSession {
  return {
    id: row.id,
    status: row.status === 'closed' ? 'closed' : 'open',
    openedAt: iso(row.opened_at),
    openingCash: num(row.opening_cash),
    closedAt: isoOrNull(row.closed_at),
    expectedCash: numOrNull(row.expected_cash),
    countedCash: numOrNull(row.counted_cash),
    difference: numOrNull(row.difference),
    notes: row.notes,
    openedByName: row.opened_by_name,
    closedByName: row.closed_by_name,
  }
}

// --- JSON devuelto por las funciones SQL -------------------------------------------------------

const n = z.union([z.number(), z.string()]).transform(Number)

const cashSessionJson = z.object({
  id: z.string(),
  status: z.string(),
  opened_at: z.string(),
  opening_cash: n,
  closed_at: z.string().nullable(),
  expected_cash: n.nullable(),
  counted_cash: n.nullable(),
  difference: n.nullable(),
  notes: z.string().nullable(),
  opened_by_name: z.string().nullable(),
  closed_by_name: z.string().nullable(),
})

const summaryJson = z.object({
  sales_count: z.number(),
  totals_by_method: z.object({ cash: n, qr: n, transfer: n, card: n }),
  total: n,
  expected_cash: n,
  staff_sales_count: z.number(),
  staff_total: n,
})

const saleResultJson = z.object({
  sale_group_id: z.string(),
  total: n,
})

export function mapCashSummary(json: unknown): CashSummary {
  const s = summaryJson.parse(json)
  const totalsByMethod: Record<PaymentMethod, number> = {
    cash: s.totals_by_method.cash,
    qr: s.totals_by_method.qr,
    transfer: s.totals_by_method.transfer,
    card: s.totals_by_method.card,
  }
  return {
    salesCount: s.sales_count,
    totalsByMethod,
    total: s.total,
    expectedCash: s.expected_cash,
    staffSalesCount: s.staff_sales_count,
    staffTotal: s.staff_total,
  }
}

export function mapCloseResult(json: unknown): { session: CashSession; summary: CashSummary } {
  const parsed = z.object({ session: cashSessionJson, summary: z.unknown() }).parse(json)
  return { session: mapCashSession(parsed.session), summary: mapCashSummary(parsed.summary) }
}

export function mapSaleResult(json: unknown): { saleGroupId: string; total: number } {
  const r = saleResultJson.parse(json)
  return { saleGroupId: r.sale_group_id, total: r.total }
}

// --- Consultas con relaciones embebidas ---------------------------------------------------------

export const SALE_LINE_SELECT =
  'id, sale_group_id, product_id, quantity, unit_price, total_price, sold_at, products(name), sale_groups!inner(sale_type, payment_method, staff_member_id, staff_members(full_name))'

export function mapSaleLine(row: {
  id: string
  sale_group_id: string
  product_id: string
  quantity: number
  unit_price: number | string
  total_price: number | string
  sold_at: string
  products: { name: string } | null
  sale_groups: {
    sale_type: string
    payment_method: string | null
    staff_member_id: string | null
    staff_members: { full_name: string } | null
  } | null
}): SaleLine {
  return {
    id: row.id,
    saleGroupId: row.sale_group_id,
    productId: row.product_id,
    productName: row.products?.name ?? '',
    quantity: row.quantity,
    unitPrice: num(row.unit_price),
    totalPrice: num(row.total_price),
    saleType: (row.sale_groups?.sale_type === 'staff' ? 'staff' : 'regular') satisfies SaleType,
    paymentMethod: (row.sale_groups?.payment_method ?? null) as PaymentMethod | null,
    staffMemberId: row.sale_groups?.staff_member_id ?? null,
    staffMemberName: row.sale_groups?.staff_members?.full_name ?? null,
    soldAt: iso(row.sold_at),
  }
}

// --- Personal ------------------------------------------------------------------------------------

export const STAFF_MEMBER_COLUMNS = 'id, full_name, is_active, created_at'

export function mapStaffMember(row: Pick<StaffMemberRow, 'id' | 'full_name' | 'is_active' | 'created_at'>): StaffMember {
  return { id: row.id, fullName: row.full_name, isActive: row.is_active, createdAt: iso(row.created_at) }
}

const staffAccountJson = z.object({
  id: z.string(),
  full_name: z.string(),
  is_active: z.boolean(),
  created_at: z.string(),
  consumed: n,
  settled: n,
  balance: n,
})

/** JSON devuelto por staff_accounts(): arreglo de saldos por empleado. */
export function mapStaffAccounts(json: unknown): StaffAccount[] {
  return z.array(staffAccountJson).parse(json).map((a) => ({
    staffMember: mapStaffMember(a),
    consumed: a.consumed,
    settled: a.settled,
    balance: a.balance,
  }))
}

const settlementJson = z.object({
  id: z.string(),
  staff_member_id: z.string(),
  staff_member_name: z.string(),
  amount: n,
  note: z.string().nullable(),
  created_at: z.string(),
})

/** JSON devuelto por register_staff_settlement(). */
export function mapStaffSettlementJson(json: unknown): StaffSettlement {
  const r = settlementJson.parse(json)
  return {
    id: r.id,
    staffMemberId: r.staff_member_id,
    staffMemberName: r.staff_member_name,
    amount: r.amount,
    note: r.note,
    createdAt: iso(r.created_at),
  }
}

export const STAFF_SETTLEMENT_SELECT = 'id, staff_member_id, amount, note, created_at, staff_members(full_name)'

export function mapStaffSettlement(row: {
  id: string
  staff_member_id: string
  amount: number | string
  note: string | null
  created_at: string
  staff_members: { full_name: string } | null
}): StaffSettlement {
  return {
    id: row.id,
    staffMemberId: row.staff_member_id,
    staffMemberName: row.staff_members?.full_name ?? '',
    amount: num(row.amount),
    note: row.note,
    createdAt: iso(row.created_at),
  }
}

export const STOCK_MOVEMENT_SELECT =
  'id, product_id, delta, resulting_stock, reason, sale_group_id, note, created_at, products(name)'

export function mapStockMovement(row: {
  id: string
  product_id: string
  delta: number
  resulting_stock: number
  reason: string
  sale_group_id: string | null
  note: string | null
  created_at: string
  products: { name: string } | null
}): StockMovement {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.products?.name ?? '',
    delta: row.delta,
    resultingStock: row.resulting_stock,
    reason: row.reason as StockReason,
    saleGroupId: row.sale_group_id,
    note: row.note,
    createdAt: iso(row.created_at),
  }
}
