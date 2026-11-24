import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getProducts } from '@/actions/products'
import { AdminSkeleton } from '@/components/admin/AdminSkeleton'
import { InventoryClient } from '@/components/admin/InventoryClient'

export const metadata: Metadata = { title: 'Inventario · Admin' }

export default function InventoryPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <InventoryData />
    </Suspense>
  )
}

async function InventoryData() {
  const products = await getProducts({ includeInactive: true })
  return <InventoryClient products={products} />
}
