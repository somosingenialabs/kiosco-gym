import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getStaffAccounts } from '@/actions/staff'
import { AdminSkeleton } from '@/components/admin/AdminSkeleton'
import { StaffClient } from '@/components/admin/StaffClient'

export const metadata: Metadata = { title: 'Personal · Admin' }

export default function StaffPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <StaffData />
    </Suspense>
  )
}

async function StaffData() {
  const accounts = await getStaffAccounts()
  return <StaffClient accounts={accounts} />
}
