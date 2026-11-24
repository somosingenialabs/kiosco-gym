/**
 * Script de un solo uso: genera los íconos PNG de la PWA con el monograma "O"
 * (misma serif de marca que usa la app) claro sobre fondo negro.
 * Requiere Chrome/Chromium instalado; usa playwright-core (ya es devDependency).
 *
 *   CHROME_PATH=/ruta/a/chrome node scripts/generate-icons.mjs
 *
 * Los PNG resultantes se versionan; no hace falta volver a correrlo salvo que cambie la marca.
 */
import { chromium } from 'playwright-core'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const fontFile = resolve(root, 'node_modules/@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2')
const fontB64 = readFileSync(fontFile).toString('base64')
const BG = '#0c0c0c' // --color-ink
const FG = '#ededed' // --color-fg

// glyph = alto de la letra como fracción del lado. La variante maskable queda dentro del 60 % central (zona segura).
const targets = [
  { file: 'public/icons/icon-192.png', size: 192, glyph: 0.62 },
  { file: 'public/icons/icon-512.png', size: 512, glyph: 0.62 },
  { file: 'public/icons/icon-maskable-512.png', size: 512, glyph: 0.4 },
  { file: 'src/app/apple-icon.png', size: 180, glyph: 0.62 },
]

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const t of targets) {
  const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 })
  // font-size tal que la altura de mayúscula (~0.708 em en Playfair) ocupe `glyph` del lado
  const fontSize = (t.size * t.glyph) / 0.708
  await page.setContent(`<style>
    @font-face{font-family:P;font-weight:400 900;src:url(data:font/woff2;base64,${fontB64}) format('woff2')}
    html,body{margin:0;width:${t.size}px;height:${t.size}px;background:${BG}}
    body{display:flex;align-items:center;justify-content:center}
    span{font:500 ${fontSize}px/1 P;color:${FG};display:block}
  </style><span id="g">O</span>`)
  await page.evaluate(() => document.fonts.ready)
  // centrar ópticamente: medir la caja de tinta real del glifo con canvas
  const shift = await page.evaluate(() => {
    const el = document.getElementById('g')
    const cs = getComputedStyle(el)
    const c = document.createElement('canvas').getContext('2d')
    c.font = `${cs.fontWeight} ${cs.fontSize} P`
    const m = c.measureText('O')
    const inkMid = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 // sobre la línea base
    const lineH = parseFloat(cs.fontSize)
    const baseline = (lineH + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)) / 2 // posición de la base en la caja de línea
    return (lineH / 2) - (baseline - inkMid)
  })
  await page.evaluate((s) => { document.getElementById('g').style.transform = `translateY(${s}px)` }, shift)
  mkdirSync(resolve(root, t.file, '..'), { recursive: true })
  writeFileSync(resolve(root, t.file), await page.screenshot({ type: 'png' }))
  await page.close()
  console.log('OK', t.file)
}
await browser.close()
