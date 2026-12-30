/**
 * SOLO DESARROLLO (modo demostración). Datos de ejemplo para ver y probar la UI sin Supabase.
 * No lo importa ninguna ruta real.
 */
import type { CashSession, CashSummary, Product, SaleLine, StaffMember, StaffSettlement, StockMovement } from '@/types/domain'

function art(label: string, a: string, b: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="300" cy="110" r="90" fill="rgba(255,255,255,.12)"/><text x="30" y="350" font-family="Arial Black,Arial" font-size="64" font-weight="900" fill="rgba(255,255,255,.92)">${label}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const base = (p: Partial<Product> & Pick<Product, 'id' | 'name' | 'category' | 'price' | 'stockQuantity'>): Product => ({
  description: null,
  costPrice: null,
  imageUrl: null,
  servingSize: null,
  calories: null,
  protein: null,
  carbs: null,
  fats: null,
  isActive: true,
  createdAt: '2026-10-01T12:00:00Z',
  ...p,
})

export const DEMO_PRODUCTS: Product[] = [
  base({ id: '00000000-0000-4000-8000-000000000001', name: 'Barra Proteica Chocolate Avellanas', category: 'bars', price: 2200, costPrice: 1400, stockQuantity: 24, imageUrl: art('CHOCO', '#5a2d0c', '#c97b2a'), servingSize: '1 barra (60 g)', calories: 210, protein: 20, carbs: 18, fats: 7.5 }),
  base({ id: '00000000-0000-4000-8000-000000000002', name: 'Barra Crunch Cookies & Cream', category: 'bars', price: 2350, costPrice: 1500, stockQuantity: 4, imageUrl: art('COOKIES', '#1f2a44', '#6d8bd8'), servingSize: '1 barra (55 g)', calories: 195, protein: 18, carbs: 20, fats: 6 }),
  base({ id: '00000000-0000-4000-8000-000000000003', name: 'Energizante Volt Lima Limón 473 ml', category: 'drinks', price: 3100, costPrice: 1900, stockQuantity: 36, imageUrl: art('VOLT', '#2c5a0c', '#b6f22c'), servingSize: '1 lata (473 ml)', calories: 10, carbs: 2 }),
  base({ id: '00000000-0000-4000-8000-000000000004', name: 'Agua con Gas Sabor Pomelo 500 ml', category: 'drinks', price: 1400, costPrice: 800, stockQuantity: 60, imageUrl: art('POMELO', '#7a1d2e', '#ff8a6b') }),
  base({ id: '00000000-0000-4000-8000-000000000005', name: 'Proteína Whey Vainilla 1 kg', category: 'supplements', price: 48900, costPrice: 36000, stockQuantity: 7, imageUrl: art('WHEY', '#3a3a14', '#e6d34a'), servingSize: '1 scoop (30 g)', calories: 120, protein: 24, carbs: 3, fats: 1.5 }),
  base({ id: '00000000-0000-4000-8000-000000000006', name: 'Creatina Monohidrato 300 g', category: 'supplements', price: 27500, costPrice: 20000, stockQuantity: 2, imageUrl: art('CREA', '#0f3b3b', '#2dd4bf'), servingSize: '1 dosis (5 g)' }),
  base({ id: '00000000-0000-4000-8000-000000000007', name: 'Bebida Isotónica Naranja 750 ml', category: 'drinks', price: 2600, costPrice: 1700, stockQuantity: 0, imageUrl: art('ISO', '#7a3b00', '#ffb347'), servingSize: '250 ml', calories: 45, carbs: 11 }),
  base({ id: '00000000-0000-4000-8000-000000000008', name: 'Pre-entreno Fuego Frutos Rojos' /* sin costo cargado a propósito */, category: 'supplements', price: 31200, stockQuantity: 12, servingSize: '1 scoop (12 g)', calories: 25, protein: 0, carbs: 5, fats: 0 }),
  base({ id: '00000000-0000-4000-8000-000000000009', name: 'Toalla Microfibra Gym', category: 'other', price: 8900, costPrice: 5200, stockQuantity: 9 }),
  base({ id: '00000000-0000-4000-8000-00000000000a', name: 'Shaker 600 ml Negro', category: 'other', price: 6500, costPrice: 3900, stockQuantity: 15, imageUrl: art('SHAKER', '#222', '#666') }),
  base({ id: '00000000-0000-4000-8000-00000000000b', name: 'Barra Light Frutilla (discontinuada)', category: 'bars', price: 1800, stockQuantity: 3, isActive: false, protein: 12, calories: 140 }),
]

export const DEMO_CASH: CashSession = {
  id: '10000000-0000-4000-8000-000000000001',
  status: 'open',
  openedAt: '2026-11-15T11:12:00Z',
  openingCash: 10000,
  closedAt: null,
  expectedCash: null,
  countedCash: null,
  difference: null,
  notes: null,
  openedByName: 'Marcos Peralta',
  closedByName: null,
}

export const DEMO_SUMMARY: CashSummary = {
  salesCount: 18,
  totalsByMethod: { cash: 41200, qr: 28300, transfer: 12000, card: 36950 },
  total: 118450,
  expectedCash: 51200, staffSalesCount: 2, staffTotal: 5700, // se recalcula en el demo con los consumos en memoria
}

export const DEMO_MOVEMENTS: StockMovement[] = [
  { id: 'm1', productId: DEMO_PRODUCTS[0].id, productName: DEMO_PRODUCTS[0].name, delta: 24, resultingStock: 24, reason: 'initial', saleGroupId: null, note: null, createdAt: '2026-11-10T14:00:00Z' },
  { id: 'm2', productId: DEMO_PRODUCTS[0].id, productName: DEMO_PRODUCTS[0].name, delta: -2, resultingStock: 22, reason: 'sale', saleGroupId: 's1', note: null, createdAt: '2026-11-12T19:20:00Z' },
  { id: 'm3', productId: DEMO_PRODUCTS[1].id, productName: DEMO_PRODUCTS[1].name, delta: -3, resultingStock: 4, reason: 'loss', saleGroupId: null, note: 'Vencidas', createdAt: '2026-11-13T10:05:00Z' },
  { id: 'm4', productId: DEMO_PRODUCTS[4].id, productName: DEMO_PRODUCTS[4].name, delta: 6, resultingStock: 7, reason: 'restock', saleGroupId: null, note: 'Pedido proveedor #118', createdAt: '2026-11-14T09:40:00Z' },
  { id: 'm5', productId: DEMO_PRODUCTS[5].id, productName: DEMO_PRODUCTS[5].name, delta: 1, resultingStock: 2, reason: 'adjustment', saleGroupId: null, note: 'Conteo mensual', createdAt: '2026-11-14T21:10:00Z' },
]

export const DEMO_SALES: SaleLine[] = [
  // (los consumos al personal están en DEMO_STAFF_SALES)
  { id: 'l1', saleGroupId: 's1', productId: DEMO_PRODUCTS[0].id, productName: DEMO_PRODUCTS[0].name, quantity: 2, unitPrice: 2200, totalPrice: 4400, saleType: 'regular', paymentMethod: 'qr', staffMemberId: null, staffMemberName: null, soldAt: '2026-11-15T19:20:00Z' },
  { id: 'l2', saleGroupId: 's1', productId: DEMO_PRODUCTS[2].id, productName: DEMO_PRODUCTS[2].name, quantity: 1, unitPrice: 3100, totalPrice: 3100, saleType: 'regular', paymentMethod: 'qr', staffMemberId: null, staffMemberName: null, soldAt: '2026-11-15T19:20:00Z' },
  { id: 'l3', saleGroupId: 's2', productId: DEMO_PRODUCTS[4].id, productName: DEMO_PRODUCTS[4].name, quantity: 1, unitPrice: 48900, totalPrice: 48900, saleType: 'regular', paymentMethod: 'card', staffMemberId: null, staffMemberName: null, soldAt: '2026-11-15T18:02:00Z' },
]

export const DEMO_STAFF: StaffMember[] = [
  { id: '20000000-0000-4000-8000-000000000001', fullName: 'Marcos Peralta', isActive: true, createdAt: '2026-09-01T12:00:00Z' },
  { id: '20000000-0000-4000-8000-000000000002', fullName: 'Lucía Fernández', isActive: true, createdAt: '2026-09-01T12:00:00Z' },
  { id: '20000000-0000-4000-8000-000000000003', fullName: 'Darío Gómez', isActive: true, createdAt: '2026-09-15T12:00:00Z' },
  { id: '20000000-0000-4000-8000-000000000004', fullName: 'Julieta Ríos', isActive: false, createdAt: '2026-08-10T12:00:00Z' },
]

const staffLine = (id: string, group: string, pIdx: number, qty: number, member: StaffMember, soldAt: string): SaleLine => {
  const p = DEMO_PRODUCTS[pIdx]
  return { id, saleGroupId: group, productId: p.id, productName: p.name, quantity: qty, unitPrice: p.costPrice!, totalPrice: p.costPrice! * qty, saleType: 'staff', paymentMethod: null, staffMemberId: member.id, staffMemberName: member.fullName, soldAt }
}

/** Consumos al personal de ejemplo (a costo). Lucía tiene saldo a favor (liquidó de más). */
export const DEMO_STAFF_SALES: SaleLine[] = [
  staffLine('sl1', 'sg-st1', 0, 2, DEMO_STAFF[0], '2026-11-14T20:10:00Z'),
  staffLine('sl2', 'sg-st2', 3, 1, DEMO_STAFF[1], '2026-11-15T17:30:00Z'),
  staffLine('sl3', 'sg-st2', 2, 1, DEMO_STAFF[1], '2026-11-15T17:30:00Z'),
  staffLine('sl4', 'sg-st3', 1, 2, DEMO_STAFF[2], '2026-11-15T21:00:00Z'),
  staffLine('sl5', 'sg-st4', 2, 1, DEMO_STAFF[1], '2026-11-11T15:00:00Z'),
  staffLine('sl6', 'sg-st5', 0, 1, DEMO_STAFF[3], '2026-11-10T15:00:00Z'),
]

export const DEMO_SETTLEMENTS: StaffSettlement[] = [
  { id: 'st1', staffMemberId: DEMO_STAFF[1].id, staffMemberName: DEMO_STAFF[1].fullName, amount: 5000, note: 'Descuento de sueldo de octubre', createdAt: '2026-11-13T12:00:00Z' },
  { id: 'st2', staffMemberId: DEMO_STAFF[0].id, staffMemberName: DEMO_STAFF[0].fullName, amount: 1000, note: null, createdAt: '2026-11-15T12:00:00Z' },
]

export const DEMO_CASH_SESSIONS: CashSession[] = [
  DEMO_CASH,
  { id: '10000000-0000-4000-8000-000000000002', status: 'closed', openedAt: '2026-11-14T11:00:00Z', openingCash: 10000, closedAt: '2026-11-14T23:05:00Z', expectedCash: 53200, countedCash: 52700, difference: -500, notes: 'Faltó un vuelto', openedByName: 'Lucía Fernández', closedByName: 'Darío Gómez' },
  { id: '10000000-0000-4000-8000-000000000003', status: 'closed', openedAt: '2026-11-13T11:00:00Z', openingCash: 10000, closedAt: '2026-11-13T23:01:00Z', expectedCash: 47800, countedCash: 47800, difference: 0, notes: null, openedByName: 'Marcos Peralta', closedByName: 'Marcos Peralta' },
  { id: '10000000-0000-4000-8000-000000000004', status: 'closed', openedAt: '2026-11-12T11:00:00Z', openingCash: 8000, closedAt: '2026-11-12T22:58:00Z', expectedCash: 39100, countedCash: 39400, difference: 300, notes: null, openedByName: null, closedByName: null },
]

export const DEMO_SUMMARIES: Record<string, CashSummary> = {
  [DEMO_CASH_SESSIONS[0].id]: DEMO_SUMMARY,
  [DEMO_CASH_SESSIONS[1].id]: { salesCount: 22, totalsByMethod: { cash: 43200, qr: 30100, transfer: 9800, card: 41500 }, total: 124600, expectedCash: 53200, staffSalesCount: 1, staffTotal: 2800 },
  [DEMO_CASH_SESSIONS[2].id]: { salesCount: 15, totalsByMethod: { cash: 37800, qr: 22000, transfer: 5000, card: 30100 }, total: 94900, expectedCash: 47800, staffSalesCount: 0, staffTotal: 0 },
}
