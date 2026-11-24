import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getCashSessions, getCashSummary } from '@/actions/cash'
import { AdminSkeleton } from '@/components/admin/AdminSkeleton'
import { CashSessionsTable } from '@/components/admin/CashSessionsTable'
import { FilterBar, FilterDate } from '@/components/admin/FilterBar'
import { isDateOnly, toIsoRange } from '@/lib/dates'
import type { CashSummary } from '@/types/domain'

export const metadata: Metadata = { title: 'Cajas · Admin' }

type SP = { from?: string; to?: string }
const PRELOAD = 40 // resúmenes que se calculan en el servidor; el resto se pide al abrir el detalle

export default function CashPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <CashData searchParams={searchParams} />
    </Suspense>
  )
}

async function CashData({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const from = isDateOnly(sp.from) ? sp.from : undefined
  const to = isDateOnly(sp.to) ? sp.to : undefined
  const sessions = await getCashSessions(toIsoRange(from, to))

  const results = await Promise.all(sessions.slice(0, PRELOAD).map(async (s) => [s.id, await getCashSummary(s.id)] as const))
  const summaries: Record<string, CashSummary> = {}
  for (const [id, r] of results) if (r.ok) summaries[id] = r.data

  return (
    <div className="space-y-4">
      <h1 className="font-display text-5xl font-bold uppercase leading-none">Cajas</h1>
      <FilterBar action="/admin/cash" hasFilters={Boolean(from || to)}>
        <FilterDate name="from" label="Abierta desde" defaultValue={from} />
        <FilterDate name="to" label="Abierta hasta" defaultValue={to} />
      </FilterBar>
      {sessions.length === 0 ? (
        <p className="rounded-card border border-dashed border-line px-6 py-14 text-center text-muted">No hay cajas para este período.</p>
      ) : (
        <CashSessionsTable sessions={sessions} summaries={summaries} />
      )}
    </div>
  )
}
