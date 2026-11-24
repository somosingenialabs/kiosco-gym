/**
 * Lectura del catálogo (data/catalogo.csv): separador ";", UTF-8 con BOM, decimales con coma.
 * Lo usan scripts/download-images.ts y scripts/seed-products.ts.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const CATALOG_PATH = join('data', 'catalogo.csv')
export const PHOTOS_DIR = join('data', 'fotos')

export const CATALOG_COLUMNS = [
  'slug', 'nombre', 'categoria', 'descripcion', 'porcion', 'kcal', 'proteina_g', 'carbohidratos_g',
  'grasas_g', 'precio_venta', 'costo', 'stock_inicial', 'marca_variante', 'confianza',
  'fuente_nutricion', 'imagen_url', 'imagen_pagina', 'notas',
] as const

export type CatalogRow = Record<(typeof CATALOG_COLUMNS)[number], string>

/** Parser CSV con comillas dobles y saltos de línea dentro de campos. */
export function parseCsv(text: string, sep = ';'): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const src = text.replace(/^﻿/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
    } else field += ch
  }
  row.push(field)
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

export function readCatalog(path = CATALOG_PATH): CatalogRow[] {
  const rows = parseCsv(readFileSync(path, 'utf8'))
  const header = rows[0]?.map((h) => h.trim())
  if (!header || CATALOG_COLUMNS.some((c, i) => header[i] !== c)) {
    throw new Error(`El encabezado de ${path} no coincide con el esperado: ${CATALOG_COLUMNS.join(';')}`)
  }
  return rows.slice(1).map((cells) => {
    const o = {} as CatalogRow
    CATALOG_COLUMNS.forEach((c, i) => {
      o[c] = (cells[i] ?? '').trim()
    })
    return o
  })
}

/** "1.234,5" o "1234,5" o "1234.5" a número; '' a null; texto inválido a NaN. */
export function parseDecimal(s: string): number | null {
  const t = s.trim().replace(/\s/g, '').replace(/^\$/, '')
  if (t === '') return null
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN
}
