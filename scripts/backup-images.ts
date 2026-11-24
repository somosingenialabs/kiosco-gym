/**
 * Descarga TODAS las fotos del bucket `product-images` a una carpeta local con fecha:
 *   backups/imagenes-AAAA-MM-DD/<misma estructura del bucket>
 * Motivo: los backups de Supabase no incluyen los archivos de Storage.
 * Es solo lectura: no borra ni modifica nada en Supabase.
 *
 * Usa la clave secreta desde .env.local (nunca la subas a Git):
 *   npm run backup:images
 */
import { createClient } from '@supabase/supabase-js'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const BUCKET = 'product-images'
const PAGE = 100

function need(name: string): string {
  const v = process.env[name]
  if (!v) {
    console.error(`Falta la variable ${name} en .env.local`)
    process.exit(1)
  }
  return v
}

const supabase = createClient(need('NEXT_PUBLIC_SUPABASE_URL'), need('SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
})

/** Recorre el bucket recursivamente. Las carpetas vienen sin `id`. */
async function listFiles(prefix: string): Promise<string[]> {
  const files: string[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefix, {
      limit: PAGE,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    })
    if (error) throw error
    if (!data || data.length === 0) break
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name
      if (item.id === null) files.push(...(await listFiles(path)))
      else files.push(path)
    }
    if (data.length < PAGE) break
  }
  return files
}

async function main() {
  const today = new Date().toISOString().slice(0, 10)
  const outDir = join('backups', `imagenes-${today}`)
  const paths = await listFiles('')
  console.log(`Se encontraron ${paths.length} archivos en "${BUCKET}".`)

  let done = 0
  const failed: string[] = []
  for (const path of paths) {
    const { data, error } = await supabase.storage.from(BUCKET).download(path)
    if (error || !data) {
      failed.push(path)
      console.error(`No se pudo descargar ${path}: ${error?.message ?? 'sin datos'}`)
      continue
    }
    const target = join(outDir, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, Buffer.from(await data.arrayBuffer()))
    done++
  }

  console.log(`Listo: ${done} de ${paths.length} archivos guardados en ${outDir}`)
  if (failed.length > 0) {
    console.error(`Fallaron ${failed.length}. Volvé a correr el comando.`)
    process.exit(1)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
