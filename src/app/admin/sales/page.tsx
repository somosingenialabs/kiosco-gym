import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getSales } from '@/actions/sales'
import { AdminSkeleton } from '@/components/admin/AdminSkeleton'
import { FilterBar, FilterDate, FilterSelect } from '@/components/admin/FilterBar'
import { groupSales, SalesTable } from '@/components/admin/SalesTable'
import { isDateOnly, toIsoRange } from '@/lib/dates'
import { formatCurrency, formatInt } from '@/lib/format'
import type { SaleType } from '@/types/domain'

export const metadata: Metadata = { title: 'Ventas · Admin' }

type SP = { from?: string; to?: string; type?: string }
const MAX_GROUPS = 300

export default function SalesPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <SalesData searchParams={searchParams} />
    </Suspense>
  )
}

async function SalesData({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const from = isDateOnly(sp.from) ? sp.from : undefined
  const to = isDateOnly(sp.to) ? sp.to : undefined
  const saleType: SaleType | undefined = sp.type === 'regular' || sp.type === 'staff' ? sp.type : undefined
  const lines = await getSales({ ...toIsoRange(from, to), ...(saleType ? { saleType } : {}) })
  const groups = groupSales(lines)
  const sum = (g: typeof groups) => g.reduce((acc, x) => acc + Math.round(x.total * 100), 0) / 100
  const regular = groups.filter((g) => g.saleType === 'regular')
  const staff = groups.filter((g) => g.saleType === 'staff')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-5xl font-bold uppercase leading-none">Ventas</h1>
        {groups.length > 0 ? (
          <p className="text-right text-muted">
            {regular.length > 0 ? (
              <span className="block">
                Ventas: {formatInt(regular.length)} cobros · <strong className="tnum text-fg">{formatCurrency(sum(regular))}</strong>
              </span>
            ) : null}
            {staff.length > 0 ? (
              <span className="block text-staff">
                Consumo del personal (a cuenta): {formatInt(staff.length)} · <strong className="tnum">{formatCurrency(sum(staff))}</strong>
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      <FilterBar action="/admin/sales" hasFilters={Boolean(from || to || saleType)}>
        <FilterDate name="from" label="Desde" defaultValue={from} />
        <FilterDate name="to" label="Hasta" defaultValue={to} />
        <FilterSelect name="type" label="Tipo" defaultValue={saleType}>
          <option value="">Todas</option>
          <option value="regular">Venta</option>
          <option value="staff">Personal</option>
        </FilterSelect>
      </FilterBar>
      {groups.length === 0 ? (
        <p className="rounded-card border border-dashed border-line px-6 py-14 text-center text-muted">No hay ventas para este período.</p>
      ) : (
        <>
          <SalesTable groups={groups.slice(0, MAX_GROUPS)} />
          {groups.length > MAX_GROUPS ? <p className="text-sm text-muted">Mostrando los {MAX_GROUPS} cobros más recientes. Usá el filtro de fechas para acotar.</p> : null}
        </>
      )}
    </div>
  )
}
