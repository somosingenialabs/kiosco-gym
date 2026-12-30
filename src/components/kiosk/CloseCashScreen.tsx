'use client'

import { useEffect, useMemo, useState } from 'react'
import type { CashSummary } from '@/types/domain'
import { cn } from '@/lib/cn'
import { formatCurrencyExact, formatTime, parseDecimalInput } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Notice } from '@/components/ui/Notice'
import { Skeleton } from '@/components/ui/Skeleton'
import { TextAreaField, TextField } from '@/components/ui/Field'
import type { KioskActions } from './actions'
import { CashStaffField, useCashStaff } from './CashStaffField'
import { CashBreakdown, DIFF_TONE_CLASS, differenceInfo, type CloseResult } from './CashBreakdown'

export function CloseCashScreen({
  actions,
  openedAt,
  openedByName,
  onCancel,
  onClosed,
}: {
  actions: Pick<KioskActions, 'getCashSummary' | 'closeCashSession' | 'getStaffMembers'>
  openedAt: string
  openedByName: string | null
  onCancel: () => void
  onClosed: (r: CloseResult) => void
}) {
  const [summary, setSummary] = useState<CashSummary | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [counted, setCounted] = useState('')
  const [notes, setNotes] = useState('')
  const staff = useCashStaff(actions)
  const [staffId, setStaffId] = useState('')
  const [staffError, setStaffError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    actions.getCashSummary().then((res) => {
      if (!alive) return
      if (res.ok) {
        setSummary(res.data)
        setLoadError(null)
      } else setLoadError(res.error.message)
    })
    return () => {
      alive = false
    }
  }, [actions, attempt])

  const countedValue = useMemo(() => parseDecimalInput(counted), [counted])
  const countedValid = countedValue !== null && Number.isFinite(countedValue) && countedValue >= 0
  const difference = summary && countedValid ? Math.round((countedValue - summary.expectedCash) * 100) / 100 : null
  const info = difference === null ? null : differenceInfo(difference)

  function askConfirm() {
    if (staff?.length && !staffId) return setStaffError('Elegí quién cierra la caja.')
    setConfirming(true)
  }

  async function close() {
    if (!countedValid || busy) return
    setBusy(true)
    setError(null)
    const res = await actions.closeCashSession({ countedCash: countedValue, ...(notes.trim() ? { notes: notes.trim() } : {}), ...(staffId ? { staffMemberId: staffId } : {}) })
    setBusy(false)
    setConfirming(false)
    if (res.ok) onClosed(res.data)
    else setError(res.error.message)
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-5 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold uppercase leading-none">Cerrar caja</h1>
          <p className="text-sm text-muted">Abierta desde las {formatTime(openedAt)}{openedByName ? ` por ${openedByName}` : ''}</p>
        </div>
        <Button onClick={onCancel} disabled={busy}>
          Volver al kiosco
        </Button>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        <section aria-label="Resumen de ventas" className="rounded-card border border-line bg-panel p-4">
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Resumen del turno</h2>
          {summary ? (
            <CashBreakdown summary={summary} />
          ) : loadError ? (
            <div className="space-y-3 py-2">
              <Notice tone="error">{loadError}</Notice>
              <Button onClick={() => { setLoadError(null); setAttempt((n) => n + 1) }}>Reintentar</Button>
            </div>
          ) : (
            <div className="space-y-2 py-2" aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-7" />
              ))}
            </div>
          )}
        </section>

        <section aria-label="Conteo de efectivo" className="space-y-4 rounded-card border border-line bg-panel p-4">
          <CashStaffField label="Quién cierra la caja" staff={staff} value={staffId} onChange={(id) => { setStaffId(id); setStaffError(null) }} error={staffError} />
          <TextField
            label="Efectivo contado"
            inputMode="decimal"
            autoComplete="off"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            placeholder="0"
            className="[&_input]:min-h-16 [&_input]:font-display [&_input]:text-4xl [&_input]:font-bold"
            error={counted.trim() !== '' && !countedValid ? 'Ingresá un monto válido (0 o más).' : null}
          />
          <div
            aria-live="polite"
            data-testid="cash-difference"
            className={cn('rounded-ctl border-2 px-4 py-3', info ? (info.tone === 'ok' ? 'border-line' : info.tone === 'over' ? 'border-volt/60 bg-volt/5' : 'border-danger/60 bg-danger/10') : 'border-dashed border-line')}
          >
            <p className="text-sm font-semibold uppercase tracking-wider text-muted">Diferencia</p>
            {info && difference !== null ? (
              <p className={cn('tnum font-display text-4xl font-bold leading-tight', DIFF_TONE_CLASS[info.tone])}>
                {info.tone === 'ok' ? info.label : `${info.label} ${formatCurrencyExact(Math.abs(difference))}`}
              </p>
            ) : (
              <p className="text-muted">{summary ? 'Ingresá el efectivo contado.' : 'Esperando el resumen…'}</p>
            )}
          </div>
          <TextAreaField label="Notas (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="Ej.: faltó un vuelto de $500" />
        </section>
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <Button variant="primary" size="xl" disabled={!summary || !countedValid || staff === null} onClick={askConfirm} className="text-base! font-semibold uppercase tracking-[0.16em]">
        Cerrar caja
      </Button>

      <ConfirmDialog
        open={confirming}
        title="¿Cerrar la caja?"
        confirmLabel="Sí, cerrar caja"
        danger
        loading={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={close}
      >
        <p>
          El cierre <strong>no se puede deshacer</strong>. Se va a guardar con efectivo esperado{' '}
          <strong className="tnum">{formatCurrencyExact(summary?.expectedCash ?? 0)}</strong> y contado{' '}
          <strong className="tnum">{formatCurrencyExact(countedValue ?? 0)}</strong>
          {info && difference !== null ? (
            <>
              {' '}
              (<span className={DIFF_TONE_CLASS[info.tone]}>{info.tone === 'ok' ? info.label.toLowerCase() : `${info.label.toLowerCase()} de ${formatCurrencyExact(Math.abs(difference))}`}</span>)
            </>
          ) : null}
          .
        </p>
      </ConfirmDialog>
    </main>
  )
}
