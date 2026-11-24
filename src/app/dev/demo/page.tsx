import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { DemoHarness } from '@/components/dev/DemoHarness'

/**
 * MODO DEMOSTRACIÓN — SOLO DESARROLLO. En producción esta ruta no existe (404).
 *   /dev/demo?view=kiosk|inventory|movements|cash|sales|staff&cash=open|closed
 */
type SP = { view?: string; cash?: string }
const VIEWS = ['kiosk', 'inventory', 'movements', 'cash', 'sales', 'staff'] as const

export default function DemoPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  return (
    <Suspense>
      <DemoContent searchParams={searchParams} />
    </Suspense>
  )
}

async function DemoContent({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const view = VIEWS.find((v) => v === sp.view) ?? 'kiosk'
  return <DemoHarness initialView={view} initialCash={sp.cash === 'closed' ? 'closed' : 'open'} />
}
