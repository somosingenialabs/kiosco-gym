'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { formatCurrency } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Monogram } from '@/components/ui/Brand'
import { LockIcon } from '@/components/ui/icons'
import { Notice } from '@/components/ui/Notice'
import { Numpad } from '@/components/ui/Numpad'
import type { KioskActions } from './actions'
import { CashStaffField, useCashStaff } from './CashStaffField'
import { CashTopBar } from './CashTopBar'

const MAX_DIGITS = 9

type Props = {
  actions: Pick<KioskActions, 'openCashSession' | 'getStaffMembers'>
  cartCount: number
  notice?: string | null
  userMenu?: ReactNode
  /** Efectivo contado en el cierre recién hecho: se ofrece como monto inicial. */
  lastCounted?: number | null
  onOpened?: () => void
}

export function OpenCashScreen({ actions, cartCount, notice, userMenu, lastCounted = null, onOpened }: Props) {
  const router = useRouter()
  const [digits, setDigits] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const staff = useCashStaff(actions)
  const [staffId, setStaffId] = useState('')
  const [staffError, setStaffError] = useState<string | null>(null)
  const amount = Number(digits || '0')
  // La apertura se carga en pesos enteros.
  const suggestion = lastCounted === null ? 0 : Math.floor(lastCounted)

  // En PC el monto también se escribe con el teclado.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return
      if (/^\d$/.test(e.key)) setDigits((v) => (v === '0' ? e.key : v + e.key).slice(0, MAX_DIGITS))
      else if (e.key === 'Backspace') setDigits((v) => v.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy])

  async function open() {
    if (busy) return
    if (staff?.length && !staffId) return setStaffError('Elegí quién abre la caja.')
    setBusy(true)
    setError(null)
    const res = await actions.openCashSession({ openingCash: amount, ...(staffId ? { staffMemberId: staffId } : {}) })
    if (!res.ok) {
      setError(res.error.message)
      setBusy(false)
      // Otra persona ya abrió la caja: refrescar para entrar a la grilla
      if (res.error.code === 'CASH_SESSION_ALREADY_OPEN') router.refresh()
    }
    else onOpened?.()
    // En éxito el servidor revalida /kiosk y esta pantalla se reemplaza por la grilla.
  }

  return (
    <div className="flex min-h-[calc(100dvh-var(--demo-bar,0px))] flex-col">
    <CashTopBar userMenu={userMenu} />
    <main className="relative isolate mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 overflow-hidden px-5 py-5">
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

      <CashStaffField label="Quién abre la caja" staff={staff} value={staffId} onChange={(id) => { setStaffId(id); setStaffError(null) }} error={staffError} />

      <div className="rounded-card border border-line bg-panel p-4">
        <p className="text-sm font-semibold uppercase tracking-wider text-muted">Efectivo inicial en caja</p>
        <p className="tnum my-2 font-display text-7xl font-bold leading-none text-volt" aria-live="polite" data-testid="opening-amount">
          {formatCurrency(amount)}
        </p>
        {suggestion > 0 ? (
          <button
            type="button"
            onClick={() => setDigits(String(suggestion))}
            className="mb-3 min-h-touch w-full rounded-full border border-line px-4 text-sm font-semibold text-fg transition hover:border-volt"
          >
            Usar lo contado al cerrar: {formatCurrency(suggestion)}
          </button>
        ) : null}
        <Numpad value={digits} onChange={setDigits} maxLength={MAX_DIGITS} />
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <Button variant="primary" size="xl" loading={busy} disabled={staff === null} onClick={open} className="text-base! font-semibold uppercase tracking-[0.16em]">
        Abrir caja con {formatCurrency(amount)}
      </Button>
    </main>
    </div>
  )
}
