'use server'

import { redirect } from 'next/navigation'
import { parseRole } from '@/lib/action-utils'
import { createClient } from '@/lib/supabase/server'
import { loginSchema } from '@/lib/validation'

/** Inicio de sesión (form action de /login). Redirige siempre; no devuelve valores. */
export async function signIn(formData: FormData): Promise<void> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) redirect('/login?error=invalid')

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error || !data.user) redirect('/login?error=credentials')

  // El rol vive en app_metadata; sin rol válido la cuenta no puede usar la app.
  if (!parseRole(data.user.app_metadata?.role)) {
    await supabase.auth.signOut()
    redirect('/login?error=norole')
  }
  redirect('/kiosk')
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
