import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getOpenCashSession } from '@/actions/cash'
import { getProducts } from '@/actions/products'
import { KioskApp } from '@/components/kiosk/KioskApp'
import { KioskSkeleton } from '@/components/kiosk/KioskSkeleton'
import { UserMenu } from '@/components/shared/UserMenu'
import { getCurrentRole } from '@/lib/session'

export const metadata: Metadata = { title: { absolute: 'One Wellness Club · Kiosco' } }

// Con Cache Components, todo lo que lee la sesión va dentro de <Suspense>.
export default function KioskPage() {
  return (
    <Suspense fallback={<KioskSkeleton />}>
      <KioskData />
    </Suspense>
  )
}

async function KioskData() {
  const [cashSession, role] = await Promise.all([getOpenCashSession(), getCurrentRole()])
  // Sin caja abierta no se cargan productos: no se puede llegar a la grilla.
  const products = cashSession ? await getProducts() : []
  return <KioskApp products={products} cashSession={cashSession} userMenu={<UserMenu role={role} />} />
}
