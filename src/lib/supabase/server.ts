import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database'
import { getSupabasePublishableKey, getSupabaseUrl } from '@/lib/env'

/**
 * Cliente de servidor con la sesión del usuario (RLS aplica). Crear uno por request.
 * En Next 16 `cookies()` es asíncrono.
 */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient<Database>(getSupabaseUrl(), getSupabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Llamado desde un Server Component: no se pueden escribir cookies.
          // Es seguro ignorarlo porque proxy.ts refresca la sesión en cada request.
        }
      },
    },
  })
}
