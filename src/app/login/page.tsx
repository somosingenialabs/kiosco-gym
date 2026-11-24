import type { Metadata } from 'next'
import { Suspense } from 'react'
import { signIn } from '@/actions/auth'
import { Notice } from '@/components/ui/Notice'
import { BrandSignature, Monogram } from '@/components/ui/Brand'
import { SubmitButton } from './SubmitButton'

export const metadata: Metadata = { title: 'Ingresar' }

const MESSAGES: Record<string, string> = {
  invalid: 'Ingresá un email y una contraseña válidos.',
  credentials: 'Email o contraseña incorrectos.',
  norole: 'Tu cuenta no tiene un rol asignado. Pedile al administrador que te lo asigne.',
}

// Con Cache Components, leer searchParams es acceso dinámico: va dentro de <Suspense>.
async function LoginError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const message = error ? MESSAGES[error] : undefined
  if (!message) return null
  return <Notice tone="error">{message}</Notice>
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <main className="relative isolate grid min-h-dvh place-items-center overflow-hidden px-5 py-10">
      <Monogram className="left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 text-[26rem]" />
      <div className="relative w-full max-w-sm space-y-6">
        <div className="space-y-5">
          <BrandSignature section="Kiosco" />
          <h1 className="font-display text-5xl font-bold uppercase leading-[0.95]">Ingresar</h1>
          <p className="mt-2 text-muted">Usá la cuenta del mostrador o la de administración.</p>
        </div>
        <Suspense>
          <LoginError searchParams={searchParams} />
        </Suspense>
        <form action={signIn} className="space-y-4 rounded-card border border-line bg-panel p-5">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              required
              className="min-h-14 w-full rounded-full border-2 border-edge bg-ink px-4 text-lg focus:border-volt"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="min-h-14 w-full rounded-full border-2 border-edge bg-ink px-4 text-lg focus:border-volt"
            />
          </div>
          <SubmitButton />
        </form>
      </div>
    </main>
  )
}
