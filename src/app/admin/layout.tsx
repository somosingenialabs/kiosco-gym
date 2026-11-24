import type { ReactNode } from 'react'
import { AdminShell } from '@/components/admin/AdminShell'

// El proxy ya exige rol admin para /admin/*; las actions vuelven a verificarlo. Este layout es estático.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>
}
