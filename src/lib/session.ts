import 'server-only'
import { getAuthContext } from '@/lib/action-utils'
import type { AppRole } from '@/types/domain'

/** Rol del usuario actual (solo servidor). null si no hay sesión válida. Leer dentro de <Suspense>. */
export async function getCurrentRole(): Promise<AppRole | null> {
  const auth = await getAuthContext(['kiosk', 'admin'])
  return auth?.role ?? null
}
