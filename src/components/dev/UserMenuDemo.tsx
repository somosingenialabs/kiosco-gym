'use client'

import { GridIcon, LogoutIcon } from '@/components/ui/icons'

/**
 * SOLO DESARROLLO: reemplaza al UserMenu real (que usa server actions de sesión) en el modo demostración.
 * Mismas medidas que el real, para que el encabezado se pruebe con el ancho verdadero. No hace nada.
 */
export function UserMenuDemo() {
  const item = 'inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-full px-3 max-sm:px-0 text-sm font-semibold text-muted'
  return (
    <div className="flex items-center gap-1">
      <span className={item}>
        <GridIcon className="size-4" />
        <span className="max-sm:sr-only">Admin</span>
      </span>
      <span className={item}>
        <LogoutIcon className="size-4" />
        <span className="max-md:sr-only">Salir</span>
      </span>
    </div>
  )
}
