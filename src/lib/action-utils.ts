import 'server-only'
import { revalidatePath } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { fail, UNAUTHORIZED_MESSAGE, UNKNOWN_MESSAGE } from '@/lib/errors'
import type { Database } from '@/types/database'
import type { ActionResult, AppRole } from '@/types/domain'

export type DbClient = SupabaseClient<Database>

export type AuthContext = { supabase: DbClient; userId: string; role: AppRole }

export function parseRole(value: unknown): AppRole | null {
  return value === 'admin' || value === 'kiosk' ? value : null
}

/**
 * Sesión + rol verificados en el servidor. El JWT se valida con getClaims() y el rol se lee
 * SOLO de app_metadata (user_metadata es editable por el propio usuario). Devuelve null si no
 * hay sesión, el rol no es válido o no está entre los permitidos.
 * (La base vuelve a verificar el rol en cada función y política RLS: esto es defensa en profundidad.)
 */
export async function getAuthContext(allowed: readonly AppRole[]): Promise<AuthContext | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  if (error || !data?.claims) return null
  const role = parseRole((data.claims.app_metadata as { role?: unknown } | undefined)?.role)
  if (!role || !allowed.includes(role) || !data.claims.sub) return null
  return { supabase, userId: data.claims.sub, role }
}

export const unauthorized = () => fail('UNAUTHORIZED', UNAUTHORIZED_MESSAGE)

/** Primer mensaje de validación de Zod, listo para mostrar. */
export function validationFail(error: z.ZodError) {
  const issue = error.issues[0]
  const unknownKey = issue?.code === 'unrecognized_keys'
  const message = unknownKey
    ? `Campo no permitido: ${(issue as { keys: string[] }).keys.join(', ')}.`
    : (issue?.message ?? 'Datos inválidos.')
  return fail('VALIDATION', message)
}

/** Garantiza que una action jamás lance hacia el cliente. */
export async function guarded<T>(context: string, fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn()
  } catch (e) {
    console.error(`[${context}] excepción no controlada`, e)
    return fail('UNKNOWN', UNKNOWN_MESSAGE)
  }
}

/** Rechazo esperado de cookies()/headers() mientras Next prerenderiza (Cache Components); no es un fallo. */
function isPrerenderBailout(e: unknown): boolean {
  const digest = (e as { digest?: unknown } | null)?.digest
  return digest === 'HANGING_PROMISE_REJECTION' || digest === 'DYNAMIC_SERVER_USAGE'
}

/** Variante para lecturas: ante cualquier error registra y devuelve el valor vacío. */
export async function guardedRead<T>(context: string, empty: T, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    // Durante el prerender, cookies() rechaza a propósito (Cache Components): no es un error real.
    if (!isPrerenderBailout(e)) console.error(`[${context}] error de lectura`, e)
    return empty
  }
}

export const ROUTES = {
  kiosk: '/kiosk',
  inventory: '/admin/inventory',
  movements: '/admin/stock-movements',
  cash: '/admin/cash',
  sales: '/admin/sales',
  staff: '/admin/staff',
} as const

export function revalidate(...paths: string[]) {
  for (const p of paths) {
    try {
      revalidatePath(p)
    } catch (e) {
      console.error('[revalidatePath]', p, e)
    }
  }
}

type PageResult<T> = { data: T[] | null; error: { code?: string; message?: string; details?: string | null } | null }

/** Pagina por rango para no toparse con el máximo de filas por request de PostgREST (1000 por defecto). */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000,
  maxRows = 20000,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1)
    if (error) throw new Error(`${error.code ?? ''} ${error.message ?? 'error de consulta'}`)
    const rows = data ?? []
    out.push(...rows)
    if (rows.length < pageSize) break
  }
  return out
}
