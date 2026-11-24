/**
 * Lectura validada de variables de entorno. Falla con un mensaje claro si faltan.
 * Las NEXT_PUBLIC_* deben referenciarse literalmente para que Next las inyecte en el cliente.
 */

function missing(name: string): never {
  throw new Error(
    `Falta la variable de entorno ${name}. En tu máquina: copiá .env.example a .env.local y completala. En Vercel: cargala en Settings > Environment Variables y volvé a desplegar (ver docs/DESPLIEGUE.md).`,
  )
}

export function getSupabaseUrl(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!v) missing('NEXT_PUBLIC_SUPABASE_URL')
  return v
}

export function getSupabasePublishableKey(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!v) missing('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
  return v
}

/** Solo servidor. */
export function getSupabaseSecretKey(): string {
  const v = process.env.SUPABASE_SECRET_KEY
  if (!v) missing('SUPABASE_SECRET_KEY')
  return v
}
