'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatCurrency } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Monogram } from '@/components/ui/Brand'
import { LockIcon } from '@/components/ui/icons'
import { Notice } from '@/components/ui/Notice'
import { Numpad } from '@/components/ui/Numpad'
import type { KioskActions } from './actions'

export function OpenCashScreen({ actions, cartCount, notice }: { actions: Pick<KioskActions, 'openCashSession'>; cartCount: number; notice?: string | null }) {
  const router = useRouter()
  const [digits, setDigits] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const amount = Number(digits || '0')

  async function open() {
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await actions.openCashSession({ openingCash: amount })
    if (!res.ok) {
      setError(res.error.message)
      setBusy(false)
      // Otra persona ya abrió la caja: refrescar para entrar a la grilla
      if (res.error.code === 'CASH_SESSION_ALREADY_OPEN') router.refresh()
    }
    // En éxito el servidor revalida /kiosk y esta pantalla se reemplaza por la grilla.
  }

  return (
    <main className="relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 overflow-hidden px-5 py-8">
      <Monogram className="left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[34rem]" />
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-panel-3 text-volt">
          <LockIcon className="size-6" />
        </span>
        <div>
          <h1 className="font-display text-4xl font-bold uppercase leading-none">Abrir caja</h1>
          <p className="text-sm text-muted">Sin caja abierta no se puede vender.</p>
        </div>
      </div>

      {notice ? <Notice tone="warn">{notice}</Notice> : null}
      {cartCount > 0 ? <Notice tone="info">El carrito con {cartCount} {cartCount === 1 ? 'unidad' : 'unidades'} sigue guardado. Abrí la caja para cobrarlo.</Notice> : null}

      <div className="rounded-card border border-line bg-panel p-4">
        <p className="text-sm font-semibold uppercase tracking-wider text-muted">Efectivo inicial en caja</p>
        <p className="tnum my-2 font-display text-7xl font-bold leading-none text-volt" aria-live="polite" data-testid="opening-amount">
          {formatCurrency(amount)}
        </p>
        <Numpad value={digits} onChange={setDigits} />
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <Button variant="primary" size="xl" loading={busy} onClick={open} className="text-base! font-semibold uppercase tracking-[0.16em]">
        Abrir caja con {formatCurrency(amount)}
      </Button>
    </main>
  )
}
