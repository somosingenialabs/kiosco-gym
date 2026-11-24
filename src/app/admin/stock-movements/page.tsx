import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getProducts } from '@/actions/products'
import { getStockMovements } from '@/actions/stock'
import { AdminSkeleton } from '@/components/admin/AdminSkeleton'
import { FilterBar, FilterDate, FilterSelect } from '@/components/admin/FilterBar'
import { StockMovementsTable } from '@/components/admin/StockMovementsTable'
import { isDateOnly, toIsoRange } from '@/lib/dates'
import { REASON_LABELS } from '@/lib/format'
import { STOCK_REASONS, uuidSchema } from '@/lib/validation'
import type { StockReason } from '@/types/domain'

export const metadata: Metadata = { title: 'Movimientos de stock · Admin' }

type SP = { productId?: string; reason?: string; from?: string; to?: string }
const MAX_ROWS = 500

export default function StockMovementsPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <MovementsData searchParams={searchParams} />
    </Suspense>
  )
}

async function MovementsData({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const productId = sp.productId && uuidSchema.safeParse(sp.productId).success ? sp.productId : undefined
  const reason = STOCK_REASONS.find((r) => r === sp.reason) as StockReason | undefined
  const from = isDateOnly(sp.from) ? sp.from : undefined
  const to = isDateOnly(sp.to) ? sp.to : undefined

  const [products, movements] = await Promise.all([
    getProducts({ includeInactive: true }),
    getStockMovements({ ...(productId ? { productId } : {}), ...(reason ? { reason } : {}), ...toIsoRange(from, to) }),
  ])
  const shown = movements.slice(0, MAX_ROWS)

  return (
    <div className="space-y-4">
      <h1 className="font-display text-5xl font-bold uppercase leading-none">Movimientos de stock</h1>
      <FilterBar action="/admin/stock-movements" hasFilters={Boolean(productId || reason || from || to)}>
        <FilterSelect name="productId" label="Producto" defaultValue={productId} className="w-64">
          <option value="">Todos</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.isActive ? '' : ' (archivado)'}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect name="reason" label="Motivo" defaultValue={reason}>
          <option value="">Todos</option>
          {STOCK_REASONS.map((r) => (
            <option key={r} value={r}>
              {REASON_LABELS[r]}
            </option>
          ))}
        </FilterSelect>
        <FilterDate name="from" label="Desde" defaultValue={from} />
        <FilterDate name="to" label="Hasta" defaultValue={to} />
      </FilterBar>
      {shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-line px-6 py-14 text-center text-muted">No hay movimientos para estos filtros.</p>
      ) : (
        <>
          <StockMovementsTable movements={shown} />
          {movements.length > MAX_ROWS ? (
            <p className="text-sm text-muted">Mostrando los {MAX_ROWS} más recientes de {movements.length}. Usá los filtros para acotar.</p>
          ) : null}
        </>
      )}
    </div>
  )
}
