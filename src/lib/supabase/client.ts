import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database'
import { getSupabasePublishableKey, getSupabaseUrl } from '@/lib/env'

/**
 * Cliente de navegador (sesión del usuario). Usarlo para subir imágenes a Storage
 * directamente, sin pasar por server actions.
 */
export function createClient() {
  return createBrowserClient<Database>(getSupabaseUrl(), getSupabasePublishableKey())
}
