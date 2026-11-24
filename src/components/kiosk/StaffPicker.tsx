'use client'

import { useEffect, useMemo, useState } from 'react'
import type { StaffMember } from '@/types/domain'
import { cn } from '@/lib/cn'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { SearchIcon } from '@/components/ui/icons'
import { Skeleton } from '@/components/ui/Skeleton'

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

type Props = {
  open: boolean
  /** Carga los empleados activos (getStaffMembers). Devuelve [] ante un error. */
  load: () => Promise<StaffMember[]>
  currentId: string | null
  notice?: string | null
  onPick: (m: StaffMember) => void
  onClose: () => void
}

/** Elección del empleado para la venta al personal: buscable y con botones grandes. */
export function StaffPicker({ open, load, currentId, notice, onPick, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="¿Quién consume?" size="md" bare>
      {open ? <PickerBody load={load} currentId={currentId} notice={notice} onPick={onPick} onClose={onClose} /> : null}
    </Dialog>
  )
}

function PickerBody({ load, currentId, notice, onPick, onClose }: Omit<Props, 'open'>) {
  const [members, setMembers] = useState<StaffMember[] | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let alive = true
    load()
      .then((m) => alive && setMembers(m))
      .catch(() => alive && setMembers([]))
    return () => {
      alive = false
    }
  }, [load])

  const visible = useMemo(() => {
    const q = norm(query.trim())
    return (members ?? []).filter((m) => q === '' || norm(m.fullName).includes(q))
  }, [members, query])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4">
      {notice ? <Notice tone="warn">{notice}</Notice> : null}
      <p className="text-sm text-muted">Elegí al empleado: el consumo se anota a su cuenta, a precio de costo.</p>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar empleado"
          aria-label="Buscar empleado por nombre"
          className="min-h-touch w-full rounded-full border-2 border-line bg-ink pl-11 pr-4 focus:border-staff"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {members === null ? (
          <div className="space-y-2" aria-busy="true" aria-label="Cargando empleados">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : members.length === 0 ? (
          <p className="rounded-card border border-dashed border-line px-5 py-10 text-center text-muted">
            No hay empleados activos para elegir. Si esperabas verlos, recargá; si no, cargalos desde Admin → Personal.
          </p>
        ) : visible.length === 0 ? (
          <p className="px-5 py-8 text-center text-muted">Ningún empleado coincide con la búsqueda.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {visible.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onPick(m)}
                  aria-pressed={m.id === currentId}
                  className={cn(
                    'min-h-16 w-full rounded-full border-2 px-4 text-left text-base font-semibold uppercase tracking-[0.14em] transition active:scale-[0.98]',
                    m.id === currentId ? 'border-staff bg-staff/15 text-staff' : 'border-line bg-panel-2 hover:border-staff',
                  )}
                >
                  {m.fullName}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" onClick={onClose} className="min-h-touch self-end px-3 text-sm font-semibold text-muted">
        Cancelar
      </button>
    </div>
  )
}
