'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/cn'

export const ADMIN_LINKS = [
  { href: '/admin/inventory', label: 'Inventario' },
  { href: '/admin/stock-movements', label: 'Movimientos de stock' },
  { href: '/admin/cash', label: 'Cajas' },
  { href: '/admin/sales', label: 'Ventas' },
  { href: '/admin/staff', label: 'Personal' },
] as const

export function AdminNav({ forcePath }: { forcePath?: string }) {
  const real = usePathname()
  const pathname = forcePath ?? real
  return (
    <nav aria-label="Administración" className="flex gap-1 overflow-x-auto [scrollbar-width:none] xl:flex-col">
      {ADMIN_LINKS.map((l) => {
        const active = pathname.startsWith(l.href)
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-touch shrink-0 items-center rounded-full px-4 text-sm font-semibold uppercase tracking-[0.14em] transition active:scale-95',
              active ? 'bg-volt text-volt-ink' : 'text-fg hover:bg-panel-2',
            )}
          >
            {l.label}
          </Link>
        )
      })}
    </nav>
  )
}
