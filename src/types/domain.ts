/**
 * Contrato entre backend y frontend. NO modificar sin coordinar con la UI.
 * Los esquemas Zod de src/lib/validation.ts producen entradas compatibles con estos tipos.
 */

export type Category = 'bars' | 'drinks' | 'supplements' | 'other'
export type PaymentMethod = 'cash' | 'qr' | 'transfer' | 'card'
export type SaleType = 'regular' | 'staff'
export type StockReason = 'initial' | 'sale' | 'restock' | 'adjustment' | 'loss'

export type Product = {
  id: string
  name: string
  description: string | null
  category: Category
  price: number
  costPrice: number | null // costo para la venta al personal; null = sin costo cargado
  stockQuantity: number
  imageUrl: string | null
  servingSize: string | null
  calories: number | null
  protein: number | null
  carbs: number | null
  fats: number | null
  isActive: boolean
  createdAt: string
}

// Product sin id, createdAt ni isActive. En el alta, stockQuantity es el stock inicial.
export type ProductInput = Omit<Product, 'id' | 'createdAt' | 'isActive'>

export type ErrorCode =
  | 'INSUFFICIENT_STOCK'
  | 'PRODUCT_NOT_FOUND'
  | 'VALIDATION'
  | 'UNAUTHORIZED'
  | 'NO_OPEN_CASH_SESSION'
  | 'CASH_SESSION_ALREADY_OPEN'
  | 'COST_NOT_SET' // incluye productId
  | 'STAFF_NOT_FOUND' // empleado inexistente o inactivo
  | 'UNKNOWN'

export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false
      error: { code: ErrorCode; message: string; productId?: string; availableStock?: number }
    }

export type SaleLine = {
  id: string
  saleGroupId: string
  productId: string
  productName: string
  quantity: number
  unitPrice: number
  totalPrice: number
  saleType: SaleType
  paymentMethod: PaymentMethod | null // null en ventas al personal
  staffMemberId: string | null
  staffMemberName: string | null
  soldAt: string
}

export type CashSummary = {
  salesCount: number
  totalsByMethod: Record<PaymentMethod, number>
  total: number
  expectedCash: number // openingCash + ventas en efectivo
  // salesCount, totalsByMethod, total y expectedCash consideran solo ventas comunes
  staffSalesCount: number // cobros al personal
  staffTotal: number // total a costo, no ingresa a caja
}

export type CashSession = {
  id: string
  status: 'open' | 'closed'
  openedAt: string
  openingCash: number
  closedAt: string | null
  expectedCash: number | null
  countedCash: number | null
  difference: number | null
  notes: string | null
  // Empleado que abrió y que cerró, con el nombre de ese momento; null = sin registrar
  openedByName: string | null
  closedByName: string | null
}

export type StockMovement = {
  id: string
  productId: string
  productName: string
  delta: number
  resultingStock: number
  reason: StockReason
  saleGroupId: string | null
  note: string | null
  createdAt: string
}

/** Rol de aplicación (app_metadata.role). */
export type AppRole = 'kiosk' | 'admin'

export type StaffMember = { id: string; fullName: string; isActive: boolean; createdAt: string }

export type StaffAccount = {
  staffMember: StaffMember
  consumed: number // suma de ventas al personal
  settled: number // suma de liquidaciones
  balance: number // consumed - settled
}

export type StaffSettlement = {
  id: string
  staffMemberId: string
  staffMemberName: string
  amount: number
  note: string | null
  createdAt: string
}

export type RegisterSaleInput =
  | {
      saleGroupId: string
      saleType: 'regular'
      paymentMethod: PaymentMethod
      items: { productId: string; quantity: number }[]
    }
  | {
      saleGroupId: string
      saleType: 'staff'
      staffMemberId: string
      items: { productId: string; quantity: number }[]
    }
