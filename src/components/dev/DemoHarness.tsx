'use client'

/**
 * MODO DEMOSTRACIÓN — SOLO DESARROLLO.
 * Renderiza los componentes reales de la UI con acciones en memoria (no toca Supabase ni las
 * server actions reales). La ruta /dev/demo devuelve 404 en producción (NODE_ENV === 'production').
 * Expone `window.__demo` (registro de llamadas y utilidades) para las pruebas automatizadas.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ActionResult, CashSession, CashSummary, Product, SaleLine, StaffAccount, StaffMember, StaffSettlement, StockMovement } from '@/types/domain'
import {
  adjustStockSchema,
  closeCashSchema,
  openCashSchema,
  productInputSchema,
  productUpdateSchema,
  registerSaleSchema,
  staffMemberInputSchema,
  staffSettlementInputSchema,
} from '@/lib/validation'
import { AdminShell } from '@/components/admin/AdminShell'
import { CashSessionsTable } from '@/components/admin/CashSessionsTable'
import { FilterBar, FilterDate } from '@/components/admin/FilterBar'
import { InventoryClient } from '@/components/admin/InventoryClient'
import { StaffClient } from '@/components/admin/StaffClient'
import { groupSales, SalesTable } from '@/components/admin/SalesTable'
import { StockMovementsTable } from '@/components/admin/StockMovementsTable'
import type { InventoryActions, StaffActions } from '@/components/admin/actions'
import type { KioskActions } from '@/components/kiosk/actions'
import { KioskApp } from '@/components/kiosk/KioskApp'
import { UserMenuDemo } from './UserMenuDemo'
import { DEMO_CASH, DEMO_CASH_SESSIONS, DEMO_MOVEMENTS, DEMO_PRODUCTS, DEMO_SALES, DEMO_SETTLEMENTS, DEMO_STAFF, DEMO_STAFF_SALES, DEMO_SUMMARIES, DEMO_SUMMARY } from './demo-data'

type View = 'kiosk' | 'inventory' | 'movements' | 'cash' | 'sales' | 'staff'
const VIEW_PATH: Record<View, string> = { kiosk: '/kiosk', inventory: '/admin/inventory', movements: '/admin/stock-movements', cash: '/admin/cash', sales: '/admin/sales', staff: '/admin/staff' }

type Call = { name: string; input: unknown }
type DemoApi = {
  calls: Call[]
  /** Hace que el próximo cobro falle con INSUFFICIENT_STOCK para el primer producto del carrito. */
  failNextSaleWithStock: (productId: string, available: number) => void
  failNextSaleWithNetwork: () => void
  failNextSaleWithNoCash: () => void
  slowSales: (ms: number) => void
  lastUpload: { bytes: number; type: string; width: number; height: number } | null
}

declare global {
  interface Window {
    __demo?: DemoApi
  }
}

const fail = (code: 'VALIDATION' | 'UNKNOWN' | 'UNAUTHORIZED' | 'INSUFFICIENT_STOCK' | 'NO_OPEN_CASH_SESSION' | 'PRODUCT_NOT_FOUND' | 'COST_NOT_SET' | 'STAFF_NOT_FOUND', message: string, extra?: { productId?: string; availableStock?: number }) =>
  ({ ok: false as const, error: { code, message, ...extra } })

export function DemoHarness({ initialView, initialCash }: { initialView: View; initialCash: 'open' | 'closed' }) {
  const [view, setView] = useState<View>(initialView)
  // Estado "del servidor" y estado "que ve la UI" (props). Se desincronizan para simular otros dispositivos.
  const [initial] = useState(() => ({ products: structuredClone(DEMO_PRODUCTS) as Product[], cash: (initialCash === 'open' ? structuredClone(DEMO_CASH) : null) as CashSession | null, movements: [...DEMO_MOVEMENTS] as StockMovement[], staff: structuredClone(DEMO_STAFF) as StaffMember[], settlements: [...DEMO_SETTLEMENTS] as StaffSettlement[], sales: [...DEMO_SALES, ...DEMO_STAFF_SALES] as SaleLine[] }))
  const server = useRef(initial)
  const [shown, setShown] = useState(initial)
  const publish = () => setShown({ products: [...server.current.products], cash: server.current.cash ? { ...server.current.cash } : null, movements: [...server.current.movements], staff: [...server.current.staff], settlements: [...server.current.settlements], sales: [...server.current.sales] })

  const api = useRef<DemoApi>({
    calls: [],
    failNextSaleWithStock: () => {},
    failNextSaleWithNetwork: () => {},
    failNextSaleWithNoCash: () => {},
    slowSales: () => {},
    lastUpload: null,
  })
  const plan = useRef<{ stock?: { productId: string; available: number }; network?: boolean; noCash?: boolean; delay: number }>({ delay: 350 })

  useEffect(() => {
    api.current.failNextSaleWithStock = (productId, available) => (plan.current.stock = { productId, available })
    api.current.failNextSaleWithNetwork = () => (plan.current.network = true)
    api.current.failNextSaleWithNoCash = () => (plan.current.noCash = true)
    api.current.slowSales = (ms) => (plan.current.delay = ms)
    window.__demo = api.current
    return () => {
      delete window.__demo
    }
  }, [])

  const log = (name: string, input: unknown) => api.current.calls.push({ name, input: structuredClone(input) })
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

  // Igual que la base: empleado obligatorio si hay activos, y tiene que estar activo.
  const cashStaff = (id: string | undefined, missing: string) => {
    const active = server.current.staff.filter((m) => m.isActive)
    if (!id) return active.length ? fail('VALIDATION', missing) : { ok: true as const, name: null }
    const m = active.find((x) => x.id === id)
    return m ? { ok: true as const, name: m.fullName } : fail('STAFF_NOT_FOUND', 'El empleado no existe o está inactivo.')
  }

  // Resumen de la caja abierta: ventas comunes de ejemplo + consumos al personal registrados desde su apertura.
  const summaryNow = (): CashSummary => {
    const since = server.current.cash?.openedAt ?? ''
    const staffLines = server.current.sales.filter((l) => l.saleType === 'staff' && l.soldAt >= since)
    return {
      ...DEMO_SUMMARY,
      expectedCash: (server.current.cash?.openingCash ?? 0) + DEMO_SUMMARY.totalsByMethod.cash,
      staffSalesCount: new Set(staffLines.map((l) => l.saleGroupId)).size,
      staffTotal: Math.round(staffLines.reduce((a, l) => a + l.totalPrice, 0) * 100) / 100,
    }
  }

  const kioskActions: KioskActions = useMemo(
    () => ({
      registerSale: async (input) => {
        log('registerSale', input)
        await sleep(plan.current.delay)
        if (plan.current.network) {
          plan.current.network = false
          throw new Error('Failed to fetch')
        }
        if (plan.current.noCash) {
          plan.current.noCash = false
          server.current.cash = null
          publish()
          return fail('NO_OPEN_CASH_SESSION', 'No hay una caja abierta.')
        }
        const parsed = registerSaleSchema.safeParse(input)
        if (!parsed.success) return fail('VALIDATION', parsed.error.issues[0].message)
        if (!server.current.cash) return fail('NO_OPEN_CASH_SESSION', 'No hay una caja abierta.')
        if (plan.current.stock) {
          const { productId, available } = plan.current.stock
          plan.current.stock = undefined
          const p = server.current.products.find((x) => x.id === productId)
          if (p) p.stockQuantity = available
          publish()
          return fail('INSUFFICIENT_STOCK', available === 0 ? `No hay stock de "${p?.name}".` : `Stock insuficiente de "${p?.name}": quedan ${available}.`, { productId, availableStock: available })
        }
        const input2 = parsed.data
        if (input2.saleType === 'staff' && !server.current.staff.some((m) => m.id === input2.staffMemberId && m.isActive)) {
          return fail('STAFF_NOT_FOUND', 'El empleado no existe o está inactivo.')
        }
        const lines: SaleLine[] = []
        for (const it of input2.items) {
          const p = server.current.products.find((x) => x.id === it.productId)
          if (!p) return fail('PRODUCT_NOT_FOUND', 'El producto no existe.', { productId: it.productId })
          if (p.stockQuantity < it.quantity) return fail('INSUFFICIENT_STOCK', `Stock insuficiente: quedan ${p.stockQuantity}.`, { productId: p.id, availableStock: p.stockQuantity })
          // El precio sale del producto en "la base", nunca del cliente; en ventas al personal es el costo.
          const unit = input2.saleType === 'staff' ? p.costPrice : p.price
          if (unit === null) return fail('COST_NOT_SET', `"${p.name}" no tiene costo cargado.`, { productId: p.id })
          const staffM = input2.saleType === 'staff' ? server.current.staff.find((m) => m.id === input2.staffMemberId) : undefined
          lines.push({
            id: crypto.randomUUID(), saleGroupId: input2.saleGroupId, productId: p.id, productName: p.name, quantity: it.quantity, unitPrice: unit,
            totalPrice: Math.round(unit * it.quantity * 100) / 100, saleType: input2.saleType, paymentMethod: input2.saleType === 'regular' ? input2.paymentMethod : null,
            staffMemberId: staffM?.id ?? null, staffMemberName: staffM?.fullName ?? null, soldAt: new Date().toISOString(),
          })
        }
        for (const it of input2.items) server.current.products.find((x) => x.id === it.productId)!.stockQuantity -= it.quantity
        server.current.sales = [...lines, ...server.current.sales]
        publish()
        return { ok: true, data: { saleGroupId: input2.saleGroupId, total: Math.round(lines.reduce((a, l) => a + l.totalPrice, 0) * 100) / 100 } }
      },
      openCashSession: async (input) => {
        log('openCashSession', input)
        await sleep(200)
        const p = openCashSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        const who = cashStaff(p.data.staffMemberId, 'Elegí quién abre la caja.')
        if (!who.ok) return who
        server.current.cash = { ...DEMO_CASH, openedByName: who.name, id: crypto.randomUUID(), openedAt: new Date().toISOString(), openingCash: p.data.openingCash }
        publish()
        return { ok: true, data: server.current.cash }
      },
      getCashSummary: async () => {
        await sleep(200)
        return { ok: true, data: summaryNow() }
      },
      getStaffMembers: async () => {
        await sleep(200)
        return server.current.staff.filter((m) => m.isActive).sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'))
      },
      closeCashSession: async (input) => {
        log('closeCashSession', input)
        await sleep(250)
        const p = closeCashSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        const who = cashStaff(p.data.staffMemberId, 'Elegí quién cierra la caja.')
        if (!who.ok) return who
        const open = server.current.cash!
        const summary: CashSummary = summaryNow()
        const session: CashSession = { ...open, status: 'closed', closedAt: new Date().toISOString(), expectedCash: summary.expectedCash, countedCash: p.data.countedCash, difference: Math.round((p.data.countedCash - summary.expectedCash) * 100) / 100, notes: p.data.notes ?? null, closedByName: who.name }
        server.current.cash = null
        publish()
        return { ok: true, data: { session, summary } }
      },
    }),
    [],
  )

  const inventoryActions: InventoryActions = useMemo(() => {
    const upd = (id: string, f: (p: Product) => void): ActionResult<Product> => {
      const p = server.current.products.find((x) => x.id === id)
      if (!p) return fail('PRODUCT_NOT_FOUND', 'El producto no existe.', { productId: id })
      f(p)
      publish()
      return { ok: true, data: { ...p } }
    }
    return {
      createProduct: async (input) => {
        log('createProduct', input)
        await sleep(200)
        const p = productInputSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        const created: Product = { ...p.data, id: crypto.randomUUID(), isActive: true, createdAt: new Date().toISOString() }
        server.current.products = [...server.current.products, created]
        publish()
        return { ok: true, data: created }
      },
      updateProduct: async (id, input) => {
        log('updateProduct', input)
        await sleep(200)
        if (input && 'stockQuantity' in input) return fail('VALIDATION', 'El stock no se edita desde el producto: usá un ajuste de stock.')
        const p = productUpdateSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        return upd(id, (x) => Object.assign(x, p.data))
      },
      setProductActive: async (id, isActive) => {
        log('setProductActive', { id, isActive })
        await sleep(150)
        return upd(id, (x) => void (x.isActive = isActive))
      },
      adjustStock: async (id, input) => {
        log('adjustStock', { id, ...input })
        await sleep(150)
        const p = adjustStockSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        const cur = server.current.products.find((x) => x.id === id)
        if (cur && cur.stockQuantity + p.data.delta < 0) return fail('VALIDATION', 'El stock no puede quedar negativo.')
        const res = upd(id, (x) => void (x.stockQuantity += p.data.delta))
        if (res.ok) server.current.movements = [{ id: crypto.randomUUID(), productId: id, productName: res.data.name, delta: p.data.delta, resultingStock: res.data.stockQuantity, reason: p.data.reason, saleGroupId: null, note: p.data.note ?? null, createdAt: new Date().toISOString() }, ...server.current.movements]
        return res
      },
      getStockMovements: async (opts) => {
        await sleep(250)
        return server.current.movements.filter((m) => !opts?.productId || m.productId === opts.productId)
      },
      uploadImage: async (productId, blob) => {
        log('uploadImage', { productId, bytes: blob.size, type: blob.type })
        await sleep(300)
        const bmp = await createImageBitmap(blob)
        api.current.lastUpload = { bytes: blob.size, type: blob.type, width: bmp.width, height: bmp.height }
        const url = URL.createObjectURL(blob) // en producción es la URL pública corta de Storage
        return { ok: true, url, path: `products/${productId}/demo.webp` }
      },
      removeUploadedImage: async () => {},
    }
  }, [])

  const staffActions: StaffActions = useMemo(() => {
    const member = (id: string, f: (m: StaffMember) => void): ActionResult<StaffMember> => {
      const m = server.current.staff.find((x) => x.id === id)
      if (!m) return fail('STAFF_NOT_FOUND', 'El empleado no existe.')
      f(m)
      publish()
      return { ok: true, data: { ...m } }
    }
    const inRange = (iso: string, from?: string, to?: string) => (!from || iso >= from) && (!to || iso <= to)
    return {
      createStaffMember: async (input) => {
        log('createStaffMember', input)
        await sleep(200)
        const p = staffMemberInputSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        const created: StaffMember = { id: crypto.randomUUID(), fullName: p.data.fullName, isActive: true, createdAt: new Date().toISOString() }
        server.current.staff = [...server.current.staff, created]
        publish()
        return { ok: true, data: created }
      },
      updateStaffMember: async (id, input) => {
        log('updateStaffMember', { id, ...input })
        await sleep(200)
        const p = staffMemberInputSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        return member(id, (m) => void (m.fullName = p.data.fullName))
      },
      setStaffMemberActive: async (id, isActive) => {
        log('setStaffMemberActive', { id, isActive })
        await sleep(150)
        return member(id, (m) => void (m.isActive = isActive))
      },
      registerStaffSettlement: async (input) => {
        log('registerStaffSettlement', input)
        await sleep(200)
        const p = staffSettlementInputSchema.safeParse(input)
        if (!p.success) return fail('VALIDATION', p.error.issues[0].message)
        const m = server.current.staff.find((x) => x.id === p.data.staffMemberId)
        if (!m) return fail('STAFF_NOT_FOUND', 'El empleado no existe.')
        const created: StaffSettlement = { id: crypto.randomUUID(), staffMemberId: m.id, staffMemberName: m.fullName, amount: p.data.amount, note: p.data.note ?? null, createdAt: new Date().toISOString() }
        server.current.settlements = [created, ...server.current.settlements]
        publish()
        return { ok: true, data: created }
      },
      getStaffSettlements: async (opts) => {
        await sleep(200)
        return server.current.settlements.filter((x) => (!opts?.staffMemberId || x.staffMemberId === opts.staffMemberId) && inRange(x.createdAt, opts?.from, opts?.to))
      },
      getSales: async (opts) => {
        await sleep(200)
        return server.current.sales.filter((l) => (!opts?.saleType || l.saleType === opts.saleType) && (!opts?.staffMemberId || l.staffMemberId === opts.staffMemberId) && inRange(l.soldAt, opts?.from, opts?.to))
      },
    }
  }, [])

  const accounts: StaffAccount[] = shown.staff.map((m) => {
    const consumed = Math.round(shown.sales.filter((l) => l.staffMemberId === m.id).reduce((a, l) => a + l.totalPrice, 0) * 100) / 100
    const settled = Math.round(shown.settlements.filter((x) => x.staffMemberId === m.id).reduce((a, x) => a + x.amount, 0) * 100) / 100
    return { staffMember: m, consumed, settled, balance: Math.round((consumed - settled) * 100) / 100 }
  })

  const tabs: Array<[View, string]> = [['kiosk', 'Kiosco'], ['inventory', 'Inventario'], ['movements', 'Movimientos'], ['cash', 'Cajas'], ['sales', 'Ventas'], ['staff', 'Personal']]
  const groups = useMemo(() => groupSales(shown.sales), [shown.sales])

  return (
    <div style={{ '--demo-bar': '36px' } as React.CSSProperties}>
      <div className="sticky top-0 z-50 flex h-9 flex-nowrap items-center gap-2 overflow-x-auto whitespace-nowrap bg-flame px-3 py-1.5 text-xs font-bold text-ink" data-testid="demo-bar">
        <span className="uppercase tracking-wide">Modo demostración · solo desarrollo · datos de ejemplo en memoria</span>
        {tabs.map(([v, label]) => (
          <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`rounded px-2 py-1 ${view === v ? 'bg-ink text-flame' : 'bg-ink/15'}`}>
            {label}
          </button>
        ))}
      </div>

      {view === 'kiosk' ? (
        <KioskApp products={shown.products.filter((p) => p.isActive)} cashSession={shown.cash} actions={kioskActions} userMenu={<UserMenuDemo />} />
      ) : (
        <AdminShell demo forcePath={VIEW_PATH[view]}>
          {view === 'inventory' ? <InventoryClient products={shown.products} actions={inventoryActions} /> : null}
          {view === 'movements' ? (
            <div className="space-y-4">
              <h1 className="font-display text-5xl font-bold uppercase leading-none">Movimientos de stock</h1>
              <FilterBar action="/dev/demo" hasFilters={false}>
                <FilterDate name="from" label="Desde" />
                <FilterDate name="to" label="Hasta" />
              </FilterBar>
              <StockMovementsTable movements={shown.movements} />
            </div>
          ) : null}
          {view === 'cash' ? (
            <div className="space-y-4">
              <h1 className="font-display text-5xl font-bold uppercase leading-none">Cajas</h1>
              <CashSessionsTable
                sessions={DEMO_CASH_SESSIONS}
                summaries={{ [DEMO_CASH_SESSIONS[0].id]: DEMO_SUMMARIES[DEMO_CASH_SESSIONS[0].id] }}
                loadSummary={async (id) => (DEMO_SUMMARIES[id] ? { ok: true, data: DEMO_SUMMARIES[id] } : fail('UNKNOWN', 'sin datos'))}
              />
            </div>
          ) : null}
          {view === 'sales' ? (
            <div className="space-y-4">
              <h1 className="font-display text-5xl font-bold uppercase leading-none">Ventas</h1>
              <SalesTable groups={groups} />
            </div>
          ) : null}
          {view === 'staff' ? <StaffClient accounts={accounts} actions={staffActions} /> : null}
        </AdminShell>
      )}
    </div>
  )
}
