/** Utilidades de imagen: validación y reducción a WebP en el navegador antes de subir. */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_IMAGE_SIDE = 800

export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith('image/')) return 'El archivo no es una imagen. Elegí una foto (JPG, PNG, WebP…).'
  if (file.size > MAX_IMAGE_BYTES) {
    return `La imagen pesa ${(file.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB y el máximo es 5 MB.`
  }
  if (file.size === 0) return 'El archivo está vacío.'
  return null
}

/** Escala para que el lado mayor no supere `max` (nunca agranda). */
export function fitWithin(width: number, height: number, max = MAX_IMAGE_SIDE): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= max) return { width, height }
  const k = max / longest
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

/** Solo navegador. Respeta la orientación EXIF (fotos de celular) y devuelve un Blob image/webp. */
export async function resizeToWebp(file: Blob, max = MAX_IMAGE_SIDE, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No se pudo procesar la imagen en este navegador.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
    if (!blob || blob.type !== 'image/webp') throw new Error('Este navegador no puede convertir imágenes a WebP.')
    return blob
  } finally {
    bitmap.close()
  }
}
