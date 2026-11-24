import 'server-only'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { getSupabaseSecretKey, getSupabaseUrl } from '@/lib/env'

/**
 * Cliente con la clave secreta: SALTEA RLS. Solo servidor y solo donde sea indispensable
 * (hoy ninguna action lo usa; las funciones SQL ya validan el rol). Nunca devolver su
 * resultado crudo al cliente.
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
