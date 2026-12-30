import type { ReactNode } from 'react'
import { BrandSignature } from '@/components/ui/Brand'

/** Encabezado del kiosco sin caja abierta: deja a mano Admin y Salir. */
export function CashTopBar({ userMenu }: { userMenu?: ReactNode }) {
  return (
    <header className="no-print flex items-center justify-between gap-3 border-b-2 border-line bg-panel pb-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]">
      <BrandSignature compact section="Kiosco" />
      {userMenu}
    </header>
  )
}
