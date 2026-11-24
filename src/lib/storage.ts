import { getSupabaseUrl } from '@/lib/env'

export const PRODUCT_IMAGES_BUCKET = 'product-images'

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const PATH_RE = new RegExp(`^products/${UUID}/${UUID}\\.webp$`)

/** Ruta de un archivo nuevo: products/{product_id}/{uuid}.webp (la exige la política de Storage). */
export function newProductImagePath(productId: string): string {
  return `products/${productId}/${crypto.randomUUID()}.webp`
}

/** URL pública de un objeto del bucket. */
export function productImagePublicUrl(path: string): string {
  return `${getSupabaseUrl().replace(/\/+$/, '')}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${path}`
}

/**
 * Si `url` es una URL pública de ESTE proyecto dentro del bucket y respeta la convención de ruta,
 * devuelve el path del objeto; si no, null. Evita borrar o aceptar archivos ajenos.
 */
export function parseProductImagePath(url: string): string | null {
  let parsed: URL
  let base: URL
  try {
    parsed = new URL(url)
    base = new URL(getSupabaseUrl())
  } catch {
    return null
  }
  if (parsed.origin !== base.origin || parsed.search || parsed.hash) return null
  const prefix = `/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`
  if (!parsed.pathname.startsWith(prefix)) return null
  const path = decodeURIComponent(parsed.pathname.slice(prefix.length))
  return PATH_RE.test(path) ? path : null
}
