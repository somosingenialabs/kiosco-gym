import Link from 'next/link'
import { signOut } from '@/actions/auth'
import type { AppRole } from '@/types/domain'
import { GridIcon, LogoutIcon } from '@/components/ui/icons'

/** Acceso discreto a Admin (solo rol admin) y cierre de sesión. Componente de servidor sin datos propios. */
export function UserMenu({ role }: { role: AppRole | null }) {
  const item =
    'inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-full px-3 max-sm:px-0 text-sm font-semibold text-muted transition hover:bg-panel-2 hover:text-fg active:scale-95'
  return (
    <div className="flex items-center gap-1">
      {role === 'admin' ? (
        <Link href="/admin/inventory" className={item}>
          <GridIcon className="size-4" />
          <span className="max-sm:sr-only">Admin</span>
        </Link>
      ) : null}
      <form action={signOut}>
        <button type="submit" className={item} aria-label="Cerrar sesión">
          <LogoutIcon className="size-4" />
          <span className="max-md:sr-only">Salir</span>
        </button>
      </form>
    </div>
  )
}
