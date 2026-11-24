import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-display text-8xl font-bold text-volt">404</p>
      <h1 className="font-display text-3xl font-bold uppercase">No encontramos esa pantalla</h1>
      <Link href="/kiosk" className="inline-flex min-h-14 items-center rounded-full bg-volt px-8 text-sm font-bold uppercase tracking-[0.14em] text-volt-ink">
        Ir al kiosco
      </Link>
    </main>
  )
}
