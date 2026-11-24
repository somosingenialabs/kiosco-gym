/**
 * Crea (o actualiza) los dos usuarios iniciales y les asigna el rol en app_metadata.
 * Requiere la clave secreta; correr UNA vez desde tu máquina, nunca desde el navegador.
 *
 *   ADMIN_EMAIL=admin@ejemplo.com ADMIN_PASSWORD='...' \
 *   KIOSK_EMAIL=kiosco@ejemplo.com KIOSK_PASSWORD='...' \
 *   npx tsx --env-file=.env.local scripts/create-users.ts
 *
 * (Alternativa por SQL en el README.)
 */
import { createClient } from '@supabase/supabase-js'

function need(name: string): string {
  const v = process.env[name]
  if (!v) {
    console.error(`Falta la variable ${name}`)
    process.exit(1)
  }
  return v
}

const supabase = createClient(need('NEXT_PUBLIC_SUPABASE_URL'), need('SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function upsertUser(email: string, password: string, role: 'admin' | 'kiosk') {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role },
  })
  if (!error) {
    console.log(`Creado ${role}: ${data.user.email}`)
    return
  }
  // Si ya existe, solo se (re)asigna el rol y se actualiza la contraseña.
  const { data: list, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 })
  if (listError) throw listError
  const existing = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
  if (!existing) throw error
  const { error: updError } = await supabase.auth.admin.updateUserById(existing.id, {
    password,
    app_metadata: { ...existing.app_metadata, role },
  })
  if (updError) throw updError
  console.log(`Actualizado ${role}: ${email}`)
}

async function main() {
  await upsertUser(need('ADMIN_EMAIL'), need('ADMIN_PASSWORD'), 'admin')
  await upsertUser(need('KIOSK_EMAIL'), need('KIOSK_PASSWORD'), 'kiosk')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
