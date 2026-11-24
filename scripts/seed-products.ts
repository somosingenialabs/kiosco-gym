/**
 * Carga el catálogo (data/catalogo.csv + data/fotos/) como productos.
 *   npm run seed:products                 simulación: valida y muestra qué haría (no escribe nada)
 *   npm run seed:products -- --confirmar  carga de verdad
 * Opcional: --csv=ruta/al/archivo.csv para usar otro CSV (por ejemplo una copia de prueba).
 *
 * Con --confirmar pide por consola el email y la contraseña de un usuario ADMIN (no se guardan) y
 * trabaja con su sesión: las funciones SQL validan el rol. Usa la URL y la clave publicable de
 * .env.local; no usa la clave secreta.
 */
import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { z } from 'zod'
import { productInputSchema } from '../src/lib/validation'
import { PRODUCT_IMAGES_BUCKET, newProductImagePath, productImagePublicUrl } from '../src/lib/storage'
import { CATALOG_PATH, PHOTOS_DIR, parseDecimal, readCatalog, type CatalogRow } from './catalog-csv'

/** Carga .env.local sin pisar variables ya definidas (sirve igual en Windows). */
function loadEnvLocal() {
  const p = '.env.local'
  if (!existsSync(p)) return
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (!m || line.trim().startsWith('#')) continue
    const v = m[2].replace(/^(["'])(.*)\1$/, '$2')
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
}

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (hidden) {
      const anyRl = rl as unknown as { _writeToOutput: (s: string) => void }
      anyRl._writeToOutput = (s: string) => {
        if (s.includes(question)) process.stdout.write(s)
      }
    }
    rl.question(question, (answer) => {
      rl.close()
      if (hidden) process.stdout.write('\n')
      resolve(answer.trim())
    })
  })
}

function toInput(r: CatalogRow) {
  const num = (s: string) => parseDecimal(s)
  return {
    name: r.nombre,
    description: r.descripcion === '' ? null : r.descripcion,
    category: r.categoria,
    price: num(r.precio_venta),
    costPrice: num(r.costo),
    imageUrl: null,
    servingSize: r.porcion === '' ? null : r.porcion,
    calories: num(r.kcal),
    protein: num(r.proteina_g),
    carbs: num(r.carbohidratos_g),
    fats: num(r.grasas_g),
    stockQuantity: num(r.stock_inicial) ?? 0,
  }
}

async function main() {
  const args = process.argv.slice(2)
  const confirm = args.includes('--confirmar')
  const csvArg = args.find((a) => a.startsWith('--csv='))
  const csvPath = csvArg ? csvArg.slice('--csv='.length) : CATALOG_PATH

  const rows = readCatalog(csvPath)
  console.log(`${confirm ? 'CARGA REAL' : 'SIMULACIÓN (no se escribe nada; agregá --confirmar para cargar)'}: ${rows.length} filas en ${csvPath}\n`)

  const noPrice: CatalogRow[] = []
  const invalid: { r: CatalogRow; msg: string }[] = []
  const ready: { r: CatalogRow; input: z.infer<typeof productInputSchema>; photo: string | null }[] = []

  for (const r of rows) {
    if (r.precio_venta === '') {
      noPrice.push(r)
      continue
    }
    const parsed = productInputSchema.safeParse(toInput(r))
    if (!parsed.success) {
      invalid.push({ r, msg: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' | ') })
      continue
    }
    const photoPath = join(PHOTOS_DIR, `${r.slug}.webp`)
    ready.push({ r, input: parsed.data, photo: existsSync(photoPath) ? photoPath : null })
  }

  let created = 0
  let duplicated = 0
  const failures: string[] = []
  const photoProblems: string[] = []

  if (!confirm) {
    for (const { r, photo } of ready) {
      console.log(`+ crearía "${r.nombre}" (${r.categoria})${photo ? ' con foto' : ' SIN foto'}`)
      if (!photo) photoProblems.push(r.slug)
    }
  } else if (ready.length > 0) {
    loadEnvLocal()
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    if (!url || !key) {
      console.error('Falta NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env.local.')
      process.exit(1)
    }
    const email = await ask('Email del admin: ')
    const password = await ask('Contraseña: ', true)
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) {
      console.error(`No se pudo iniciar sesión: ${authError.message}`)
      process.exit(1)
    }

    const { data: existing, error: listError } = await supabase.from('products').select('name')
    if (listError) {
      console.error(`No se pudo leer la lista de productos: ${listError.message}`)
      process.exit(1)
    }
    const names = new Set((existing ?? []).map((p: { name: string }) => p.name.trim().toLowerCase()))

    for (const { r, input, photo } of ready) {
      if (names.has(input.name.trim().toLowerCase())) {
        duplicated++
        console.log(`= "${input.name}" ya existe, se saltea`)
        continue
      }
      const { data, error } = await supabase.rpc('create_product', {
        p_name: input.name,
        p_category: input.category,
        p_price: input.price,
        p_stock_quantity: input.stockQuantity,
        p_description: input.description,
        p_image_url: null,
        p_serving_size: input.servingSize,
        p_calories: input.calories,
        p_protein: input.protein,
        p_carbs: input.carbs,
        p_fats: input.fats,
        p_cost_price: input.costPrice,
      })
      const product = data as { id?: string } | null
      if (error || !product?.id) {
        failures.push(`${r.nombre}: ${error?.message ?? 'respuesta sin id'}`)
        console.error(`! "${r.nombre}": ${error?.message ?? 'respuesta sin id'}`)
        continue
      }
      created++
      names.add(input.name.trim().toLowerCase())
      console.log(`+ "${r.nombre}" creado`)

      if (!photo) {
        photoProblems.push(`${r.slug} (sin archivo en ${PHOTOS_DIR})`)
        continue
      }
      const path = newProductImagePath(product.id)
      const up = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).upload(path, readFileSync(photo), { contentType: 'image/webp', upsert: false })
      if (up.error) {
        photoProblems.push(`${r.slug}: no se pudo subir (${up.error.message})`)
        continue
      }
      const { error: upd } = await supabase.from('products').update({ image_url: productImagePublicUrl(path) }).eq('id', product.id)
      if (upd) photoProblems.push(`${r.slug}: subida, pero no se pudo asignar (${upd.message})`)
    }
  }

  console.log('\n--- Resumen ---')
  console.log(confirm ? `Creados: ${created}. Ya existían: ${duplicated}. Con error: ${failures.length}.` : `Se crearían: ${ready.length}.`)
  if (photoProblems.length > 0) console.log(`Sin foto o con problema de foto (${photoProblems.length}): ${photoProblems.join(', ')}`)
  if (invalid.length > 0) {
    console.log(`\nFilas inválidas, no se cargan (${invalid.length}):`)
    for (const i of invalid) console.log(`  - ${i.r.nombre}: ${i.msg}`)
  }
  if (failures.length > 0) {
    console.log(`\nErrores al crear (${failures.length}):`)
    for (const f of failures) console.log(`  - ${f}`)
  }
  console.log(`\nSin precio_venta, no se cargan (${noPrice.length}):`)
  for (const r of noPrice) console.log(`  - ${r.nombre}`)
  if (invalid.length > 0 || failures.length > 0) process.exitCode = 1
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
