'use client'

import { createClient } from '@/lib/supabase/client'
import { newProductImagePath, productImagePublicUrl, PRODUCT_IMAGES_BUCKET } from '@/lib/storage'

export type UploadResult = { ok: true; url: string; path: string } | { ok: false; message: string }

/**
 * Subida directa del navegador a Supabase Storage con la sesión del usuario.
 * La ruta (products/{product_id}/{uuid}.webp) la exige la política del bucket.
 */
export async function uploadProductImage(productId: string, blob: Blob): Promise<UploadResult> {
  try {
    const supabase = createClient()
    const path = newProductImagePath(productId)
    const { error } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).upload(path, blob, {
      contentType: 'image/webp',
      cacheControl: '31536000',
      upsert: false,
    })
    if (error) return { ok: false, message: `No pudimos subir la imagen (${error.message}).` }
    return { ok: true, url: productImagePublicUrl(path), path }
  } catch {
    return { ok: false, message: 'No pudimos subir la imagen. Revisá la conexión y reintentá.' }
  }
}

/** Limpieza de un archivo subido que no llegó a enlazarse al producto. Mejor esfuerzo: nunca lanza. */
export async function removeUploadedImage(path: string): Promise<void> {
  try {
    await createClient().storage.from(PRODUCT_IMAGES_BUCKET).remove([path])
  } catch {
    /* sin efecto */
  }
}
