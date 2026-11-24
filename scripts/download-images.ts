/**
 * Descarga las fotos del catálogo: lee `imagen_url` de data/catalogo.csv y guarda cada una en
 * data/fotos/<slug>.webp, reducida a 800 px como máximo de lado.
 *   npm run fotos:descargar          (en PowerShell: npm.cmd run fotos:descargar)
 * Saltea las que ya existen, informa las que fallan y sigue con el resto.
 * Si `sharp` no está instalado, guarda el original (con su extensión) y avisa.
 */
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PHOTOS_DIR, readCatalog } from './catalog-csv'

const TIMEOUT_MS = 20_000
const MAX_BYTES = 15 * 1024 * 1024

// Formato parejo para todas las fotos: lienzo blanco 5:4 (igual que la tarjeta del kiosco),
// producto recortado de su fondo blanco y centrado ocupando como máximo el 84% del lienzo.
const CANVAS_W = 800
const CANVAS_H = 640
const FILL = 0.84

type SharpImage = {
  rotate(): SharpImage
  flatten(opts: { background: string }): SharpImage
  trim(opts: { background: string; threshold: number }): SharpImage
  resize(opts: { width: number; height: number; fit: 'inside' }): SharpImage
  composite(layers: { input: Buffer; left: number; top: number }[]): SharpImage
  webp(opts: { quality: number }): SharpImage
  metadata(): Promise<{ width?: number; height?: number }>
  toBuffer(): Promise<Buffer>
}
type Sharp = ((input: Buffer) => SharpImage) &
  ((opts: { create: { width: number; height: number; channels: 3; background: string } }) => SharpImage)

async function normalize(sharp: Sharp, input: Buffer): Promise<Buffer> {
  let buf = await sharp(input).rotate().flatten({ background: '#ffffff' }).toBuffer()
  try {
    buf = await sharp(buf).trim({ background: '#ffffff', threshold: 18 }).toBuffer()
  } catch {
    // imagen sin borde blanco para recortar: se usa entera
  }
  const inner = await sharp(buf)
    .resize({ width: Math.round(CANVAS_W * FILL), height: Math.round(CANVAS_H * FILL), fit: 'inside' })
    .toBuffer()
  const { width = 0, height = 0 } = await sharp(inner).metadata()
  return sharp({ create: { width: CANVAS_W, height: CANVAS_H, channels: 3, background: '#ffffff' } })
    .composite([{ input: inner, left: Math.round((CANVAS_W - width) / 2), top: Math.round((CANVAS_H - height) / 2) }])
    .webp({ quality: 85 })
    .toBuffer()
}

async function loadSharp(): Promise<Sharp | null> {
  try {
    const mod = (await import('sharp')) as unknown as { default?: Sharp }
    return mod.default ?? (mod as unknown as Sharp)
  } catch {
    return null
  }
}

function extensionFor(contentType: string | null, url: string): string {
  const ct = (contentType ?? '').split(';')[0].trim().toLowerCase()
  const map: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' }
  if (map[ct]) return map[ct]
  const m = /\.(jpe?g|png|webp|gif|avif)(?:$|[?#])/i.exec(url)
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'img'
}

async function main() {
  const rows = readCatalog().filter((r) => r.imagen_url)
  const sharp = await loadSharp()
  if (!sharp) console.warn('AVISO: "sharp" no está instalado. Se guardan los originales sin convertir (no se cargarán con seed:products hasta convertirlos a .webp).')
  await mkdir(PHOTOS_DIR, { recursive: true })

  let ok = 0
  let skipped = 0
  const failed: string[] = []
  const domainsFailed = new Set<string>()
  for (const r of rows) {
    const dest = join(PHOTOS_DIR, `${r.slug}.webp`)
    if (existsSync(dest)) {
      skipped++
      console.log(`= ${r.slug}: ya existe, se saltea`)
      continue
    }
    try {
      const res = await fetch(r.imagen_url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; gym-kiosk catalogo)' },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length === 0 || buf.length > MAX_BYTES) throw new Error('tamaño de archivo inválido')
      if (sharp) {
        const out = await normalize(sharp, buf)
        await writeFile(dest, out)
        console.log(`+ ${r.slug}: ${(out.length / 1024).toFixed(0)} KB`)
      } else {
        const ext = extensionFor(res.headers.get('content-type'), r.imagen_url)
        await writeFile(join(PHOTOS_DIR, `${r.slug}.${ext}`), buf)
        console.log(`+ ${r.slug}: original guardado como .${ext} (sin convertir)`)
      }
      ok++
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      const cause = e instanceof Error && e.cause instanceof Error ? ` (${e.cause.message})` : ''
      failed.push(`${r.slug}: ${msg}${cause}`)
      domainsFailed.add(new URL(r.imagen_url).host)
      console.error(`! ${r.slug}: ${msg}${cause}`)
    }
  }

  console.log(`\nListo: ${ok} descargadas, ${skipped} ya existían, ${failed.length} con error, ${rows.length} URL en total.`)
  if (failed.length > 0) {
    console.log('Fallaron:\n  ' + failed.join('\n  '))
    console.log('Dominios con error: ' + [...domainsFailed].join(', '))
  }
  const sinUrl = readCatalog().filter((r) => !r.imagen_url).length
  if (sinUrl > 0) console.log(`${sinUrl} productos no tienen imagen_url (se pueden subir a mano desde el panel).`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
