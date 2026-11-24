// Modo demostración: arranca `next dev` en el puerto 3000 con DEMO_MODE=1.
// Sin dependencias; multiplataforma (no usa shell ni .cmd). Solo desarrollo.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const require = createRequire(join(root, 'package.json'))

let nextBin
try {
  nextBin = require.resolve('next/dist/bin/next')
} catch {
  console.error('No se encontró "next". Ejecutá primero: npm install')
  process.exit(1)
}

const env = {
  ...process.env,
  DEMO_MODE: '1',
  // Placeholders (no son credenciales): el demo no se conecta a Supabase.
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_placeholder_demo',
}

console.log('Modo demostración (datos en memoria, sin Supabase).')
console.log('Abrí: http://localhost:3000/dev/demo\n')

const child = spawn(process.execPath, [nextBin, 'dev', '-p', '3000'], { cwd: root, env, stdio: 'inherit' })
child.on('exit', (code) => process.exit(code ?? 0))
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
