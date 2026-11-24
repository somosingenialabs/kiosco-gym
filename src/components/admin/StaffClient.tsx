'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { SaleLine, StaffAccount, StaffMember, StaffSettlement } from '@/types/domain'
import { cn } from '@/lib/cn'
import { toIsoRange } from '@/lib/dates'
import { formatCurrency, formatDateTime, formatInt, parseDecimalInput } from '@/lib/format'
import { balanceInfo, settlementPreview } from '@/lib/staff-logic'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { ArchiveIcon, EditIcon, HistoryIcon, PlusIcon } from '@/components/ui/icons'
import { Notice } from '@/components/ui/Notice'
import { Skeleton } from '@/components/ui/Skeleton'
import { realStaffActions, type StaffActions } from './actions'
import { groupSales } from './SalesTable'

type Flash = { tone: 'success' | 'error'; text: string }

/** Saldo de un empleado: positivo = debe; negativo = saldo a su favor. Siempre con texto, no solo color. */
function Balance({ value }: { value: number }) {
  const info = balanceInfo(value)
  return (
    <span className={cn('tnum font-semibold', info.tone === 'owes' && 'text-flame', info.tone === 'credit' && 'text-staff')}>
      {formatCurrency(Math.abs(value))}
      <span className="block text-xs font-normal text-muted">{info.label}</span>
    </span>
  )
}

export function StaffClient({ accounts, actions = realStaffActions, onChanged }: { accounts: StaffAccount[]; actions?: StaffActions; onChanged?: () => void }) {
  const router = useRouter()
  const [showInactive, setShowInactive] = useState(false)
  const [flash, setFlash] = useState<Flash | null>(null)
  const [nameTarget, setNameTarget] = useState<StaffMember | 'new' | null>(null)
  const [toggleTarget, setToggleTarget] = useState<StaffMember | null>(null)
  const [toggleBusy, setToggleBusy] = useState(false)
  const [settleId, setSettleId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)

  const byId = useMemo(() => new Map(accounts.map((a) => [a.staffMember.id, a])), [accounts])
  const visible = accounts.filter((a) => showInactive || a.staffMember.isActive)
  const inactiveCount = accounts.filter((a) => !a.staffMember.isActive).length
  const changed = () => {
    router.refresh()
    onChanged?.()
  }

  async function toggleActive() {
    if (!toggleTarget) return
    setToggleBusy(true)
    const next = !toggleTarget.isActive
    const res = await actions.setStaffMemberActive(toggleTarget.id, next)
    setToggleBusy(false)
    setToggleTarget(null)
    setFlash(res.ok ? { tone: 'success', text: `${res.data.fullName} ${next ? 'se reactivó' : 'se desactivó'}.` } : { tone: 'error', text: res.error.message })
    if (res.ok) changed()
  }

  const settleAccount = settleId ? (byId.get(settleId) ?? null) : null
  const detailAccount = detailId ? (byId.get(detailId) ?? null) : null
  const iconBtn = 'grid size-touch place-items-center rounded-full text-muted transition hover:bg-panel-3 hover:text-fg active:scale-90'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-5xl font-bold uppercase leading-none">Personal</h1>
          <p className="mt-1 text-muted">Consumo a precio de costo, anotado a cuenta de cada empleado.</p>
        </div>
        <Button variant="primary" size="lg" onClick={() => setNameTarget('new')}>
          <PlusIcon className="size-5" />
          Nuevo empleado
        </Button>
      </div>

      {flash ? (
        <Notice tone={flash.tone} action={<button type="button" className="min-h-touch px-2 text-sm font-semibold text-muted" onClick={() => setFlash(null)}>Cerrar</button>}>
          {flash.text}
        </Notice>
      ) : null}

      {inactiveCount > 0 ? (
        <label className="flex min-h-touch w-fit cursor-pointer items-center gap-2.5 rounded-full bg-panel px-3.5 text-sm font-semibold">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="size-5 accent-[var(--color-volt)]" />
          Ver inactivos ({formatInt(inactiveCount)})
        </label>
      ) : null}

      {visible.length === 0 ? (
        <div className="grid place-items-center rounded-card border border-dashed border-line px-6 py-16 text-center">
          <p className="font-display text-3xl font-bold uppercase">Todavía no hay empleados</p>
          <p className="mt-1 max-w-sm text-muted">Cargá el primero con “Nuevo empleado”. Si esperabas verlos, puede que no se hayan podido cargar: recargá la página.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">Nombre</th>
                <th scope="col" className="px-4 py-3">Estado</th>
                <th scope="col" className="px-4 py-3 text-right">Consumido</th>
                <th scope="col" className="px-4 py-3 text-right">Saldado</th>
                <th scope="col" className="px-4 py-3 text-right">Saldo</th>
                <th scope="col" className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((a) => {
                const m = a.staffMember
                const tone = balanceInfo(a.balance).tone
                return (
                  <tr key={m.id} className={cn(!m.isActive && 'opacity-70', tone === 'owes' && 'bg-flame/5', tone === 'credit' && 'bg-staff/5')}>
                    <td className="px-4 py-3 font-semibold">{m.fullName}</td>
                    <td className="px-4 py-3">{m.isActive ? <Badge tone="neutral">Activo</Badge> : <Badge tone="muted">Inactivo</Badge>}</td>
                    <td className="tnum px-4 py-3 text-right">{formatCurrency(a.consumed)}</td>
                    <td className="tnum px-4 py-3 text-right">{formatCurrency(a.settled)}</td>
                    <td className="px-4 py-3 text-right"><Balance value={a.balance} /></td>
                    <td className="px-4 py-2">
                      <div className="flex items-center justify-end gap-0.5">
                        <button type="button" className={iconBtn} onClick={() => setDetailId(m.id)} aria-label={`Detalle de ${m.fullName}`} title="Consumos y liquidaciones">
                          <HistoryIcon className="size-5" />
                        </button>
                        <Button variant="outline" onClick={() => setSettleId(m.id)} aria-label={`Registrar liquidación de ${m.fullName}`}>
                          Liquidar
                        </Button>
                        <button type="button" className={iconBtn} onClick={() => setNameTarget(m)} aria-label={`Editar nombre de ${m.fullName}`} title="Editar nombre">
                          <EditIcon className="size-5" />
                        </button>
                        <button type="button" className={cn(iconBtn, m.isActive ? 'hover:text-danger' : 'hover:text-volt')} onClick={() => setToggleTarget(m)} aria-label={`${m.isActive ? 'Desactivar' : 'Reactivar'} a ${m.fullName}`} title={m.isActive ? 'Desactivar' : 'Reactivar'}>
                          <ArchiveIcon className="size-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <NameDialog target={nameTarget} actions={actions} onClose={() => setNameTarget(null)} onDone={(text) => { setFlash({ tone: 'success', text }); changed() }} />

      <SettlementDialog account={settleAccount} actions={actions} onClose={() => setSettleId(null)} onDone={(text) => { setFlash({ tone: 'success', text }); changed() }} />

      <DetailDialog
        account={detailAccount}
        actions={actions}
        onClose={() => setDetailId(null)}
        onSettle={() => {
          setSettleId(detailId)
          setDetailId(null)
        }}
      />

      <ConfirmDialog
        open={toggleTarget !== null}
        title={toggleTarget?.isActive ? 'Desactivar empleado' : 'Reactivar empleado'}
        confirmLabel={toggleTarget?.isActive ? 'Desactivar' : 'Reactivar'}
        danger={toggleTarget?.isActive}
        loading={toggleBusy}
        onCancel={() => setToggleTarget(null)}
        onConfirm={toggleActive}
      >
        {toggleTarget?.isActive
          ? `${toggleTarget.fullName} deja de aparecer en el kiosco para vender. No se borra: el historial y el saldo se conservan y se puede reactivar.`
          : `${toggleTarget?.fullName} vuelve a aparecer en el kiosco para la venta al personal.`}
      </ConfirmDialog>
    </div>
  )
}

function NameDialog({ target, actions, onClose, onDone }: { target: StaffMember | 'new' | null; actions: StaffActions; onClose: () => void; onDone: (text: string) => void }) {
  return (
    <Dialog open={target !== null} onClose={onClose} title={target === 'new' ? 'Nuevo empleado' : 'Editar nombre'} size="sm">
      {target ? <NameForm key={target === 'new' ? 'new' : target.id} target={target} actions={actions} onClose={onClose} onDone={onDone} /> : null}
    </Dialog>
  )
}

function NameForm({ target, actions, onClose, onDone }: { target: StaffMember | 'new'; actions: StaffActions; onClose: () => void; onDone: (text: string) => void }) {
  const [name, setName] = useState(target === 'new' ? '' : target.fullName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (name.trim() === '') return setError('El nombre es obligatorio.')
    setBusy(true)
    setError(null)
    const res = target === 'new' ? await actions.createStaffMember({ fullName: name }) : await actions.updateStaffMember(target.id, { fullName: name })
    setBusy(false)
    if (!res.ok) return setError(res.error.message)
    onDone(target === 'new' ? `${res.data.fullName} se agregó al personal.` : `Nombre actualizado: ${res.data.fullName}.`)
    onClose()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label="Nombre completo" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" autoFocus error={error} />
      <div className="flex justify-end gap-3">
        <Button onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button type="submit" variant="primary" loading={busy}>{target === 'new' ? 'Agregar' : 'Guardar'}</Button>
      </div>
    </form>
  )
}

function SettlementDialog({ account, actions, onClose, onDone }: { account: StaffAccount | null; actions: StaffActions; onClose: () => void; onDone: (text: string) => void }) {
  return (
    <Dialog open={account !== null} onClose={onClose} title="Registrar liquidación" size="md">
      {account ? <SettlementForm key={account.staffMember.id} account={account} actions={actions} onClose={onClose} onDone={onDone} /> : null}
    </Dialog>
  )
}

function SettlementForm({ account, actions, onClose, onDone }: { account: StaffAccount; actions: StaffActions; onClose: () => void; onDone: (text: string) => void }) {
  const [amountText, setAmountText] = useState('')
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const amount = parseDecimalInput(amountText)
  const valid = amount !== null && !Number.isNaN(amount) && amount > 0
  const preview = valid ? settlementPreview(account.balance, amount) : null
  const needsConfirm = preview?.exceeds === true
  const info = preview ? balanceInfo(preview.resulting) : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!valid) return setError('Ingresá un monto mayor a cero.')
    if (needsConfirm && !confirmed) return setError('Confirmá que querés registrar un monto mayor al saldo.')
    setBusy(true)
    setError(null)
    const res = await actions.registerStaffSettlement({ staffMemberId: account.staffMember.id, amount, ...(note.trim() ? { note } : {}) })
    setBusy(false)
    if (!res.ok) return setError(res.error.message)
    onDone(`Liquidación de ${formatCurrency(res.data.amount)} registrada para ${account.staffMember.fullName}.`)
    onClose()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-base">
        <strong>{account.staffMember.fullName}</strong> · saldo actual <Balance value={account.balance} />
      </p>
      <Notice tone="info">Es un registro administrativo (descuento de sueldo o pago): no mueve la caja.</Notice>
      <TextField label="Monto" inputMode="decimal" value={amountText} onChange={(e) => { setAmountText(e.target.value); setConfirmed(false) }} suffix="ARS" autoComplete="off" autoFocus />
      <TextField label="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Ej.: descuento de sueldo de noviembre" autoComplete="off" />
      <div aria-live="polite" className="min-h-14 rounded-ctl border-2 border-line bg-panel-2 px-4 py-3">
        {preview && info ? (
          <p>
            Saldo resultante: <strong className={cn('tnum font-display text-3xl', info.tone === 'credit' && 'text-staff')}>{formatCurrency(Math.abs(preview.resulting))}</strong>{' '}
            <span className="text-muted">{info.label}</span>
          </p>
        ) : (
          <p className="text-muted">Ingresá un monto para ver el saldo resultante.</p>
        )}
      </div>
      {needsConfirm ? (
        <Notice tone="warn">
          <p>El monto supera lo que debe {account.staffMember.fullName} ({formatCurrency(account.balance)}): quedaría un saldo a favor del empleado.</p>
          <label className="mt-2 flex min-h-touch cursor-pointer items-center gap-2.5 font-semibold">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="size-5 accent-[var(--color-flame)]" />
            Registrar igual
          </label>
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex justify-end gap-3">
        <Button onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button type="submit" variant="primary" loading={busy} disabled={!valid || (needsConfirm && !confirmed)}>Registrar liquidación</Button>
      </div>
    </form>
  )
}

function DetailDialog({ account, actions, onClose, onSettle }: { account: StaffAccount | null; actions: StaffActions; onClose: () => void; onSettle: () => void }) {
  return (
    <Dialog open={account !== null} onClose={onClose} title={account ? `Detalle · ${account.staffMember.fullName}` : 'Detalle'} size="lg">
      {account ? <DetailBody key={account.staffMember.id} account={account} actions={actions} onSettle={onSettle} /> : null}
    </Dialog>
  )
}

function DetailBody({ account, actions, onSettle }: { account: StaffAccount; actions: StaffActions; onSettle: () => void }) {
  const id = account.staffMember.id
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [range, setRange] = useState<{ from: string; to: string }>({ from: '', to: '' })
  const [data, setData] = useState<{ sales: SaleLine[]; settlements: StaffSettlement[] } | null>(null)

  useEffect(() => {
    let alive = true
    const r = toIsoRange(range.from, range.to)
    Promise.all([actions.getSales({ ...r, saleType: 'staff', staffMemberId: id }), actions.getStaffSettlements({ ...r, staffMemberId: id })])
      .then(([sales, settlements]) => alive && setData({ sales, settlements }))
      .catch(() => alive && setData({ sales: [], settlements: [] }))
    return () => {
      alive = false
    }
  }, [actions, id, range])

  const groups = useMemo(() => groupSales(data?.sales ?? []), [data])
  const dateInput = 'min-h-touch w-40 rounded-full border-2 border-edge bg-ink px-3 focus:border-volt'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm font-semibold text-muted">
            <span className="mb-1.5 block">Desde</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={dateInput} />
          </label>
          <label className="block text-sm font-semibold text-muted">
            <span className="mb-1.5 block">Hasta</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={dateInput} />
          </label>
          <Button variant="primary" onClick={() => { setData(null); setRange({ from, to }) }}>Filtrar</Button>
          {range.from || range.to ? (
            <Button variant="ghost" onClick={() => { setFrom(''); setTo(''); setData(null); setRange({ from: '', to: '' }) }}>Limpiar</Button>
          ) : null}
        </div>
        <Button variant="outline" onClick={onSettle}>Registrar liquidación</Button>
      </div>
      <p className="text-sm text-muted">
        Saldo actual (histórico, sin filtro): <Balance value={account.balance} />
      </p>

      {data === null ? (
        <div className="space-y-2" aria-busy="true"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
      ) : (
        <>
          <section>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Consumos</h3>
            {groups.length === 0 ? (
              <p className="rounded-card border border-dashed border-line px-4 py-6 text-center text-muted">Sin consumos en este período.</p>
            ) : (
              <div className="overflow-x-auto rounded-card border border-line">
                <table className="w-full min-w-[30rem] border-collapse text-left text-sm">
                  <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
                    <tr><th scope="col" className="px-4 py-2.5">Fecha</th><th scope="col" className="px-4 py-2.5">Productos</th><th scope="col" className="px-4 py-2.5 text-right">Total</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {groups.map((g) => (
                      <tr key={g.saleGroupId} className="align-top">
                        <td className="tnum whitespace-nowrap px-4 py-2.5 text-muted">{formatDateTime(g.soldAt)}</td>
                        <td className="px-4 py-2.5">
                          <ul>{g.lines.map((l) => <li key={l.id}><span className="tnum font-bold">{l.quantity}×</span> {l.productName}</li>)}</ul>
                        </td>
                        <td className="tnum px-4 py-2.5 text-right font-semibold">{formatCurrency(g.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Liquidaciones</h3>
            {data.settlements.length === 0 ? (
              <p className="rounded-card border border-dashed border-line px-4 py-6 text-center text-muted">Sin liquidaciones en este período.</p>
            ) : (
              <div className="overflow-x-auto rounded-card border border-line">
                <table className="w-full min-w-[30rem] border-collapse text-left text-sm">
                  <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
                    <tr><th scope="col" className="px-4 py-2.5">Fecha</th><th scope="col" className="px-4 py-2.5 text-right">Monto</th><th scope="col" className="px-4 py-2.5">Nota</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.settlements.map((s) => (
                      <tr key={s.id}>
                        <td className="tnum whitespace-nowrap px-4 py-2.5 text-muted">{formatDateTime(s.createdAt)}</td>
                        <td className="tnum px-4 py-2.5 text-right font-semibold">{formatCurrency(s.amount)}</td>
                        <td className="px-4 py-2.5">{s.note ?? <span className="text-muted">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
