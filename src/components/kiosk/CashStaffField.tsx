'use client'

import { useEffect, useState } from 'react'
import type { StaffMember } from '@/types/domain'
import { SelectField } from '@/components/ui/Field'
import type { KioskActions } from './actions'

/** Empleados activos para abrir o cerrar la caja. null = cargando. */
export function useCashStaff(actions: Pick<KioskActions, 'getStaffMembers'>): StaffMember[] | null {
  const [staff, setStaff] = useState<StaffMember[] | null>(null)
  useEffect(() => {
    let alive = true
    actions.getStaffMembers().then(
      (list) => alive && setStaff(list),
      // Sin lista se sigue: si hay empleados cargados, el servidor exige elegir uno.
      () => alive && setStaff([]),
    )
    return () => {
      alive = false
    }
  }, [actions])
  return staff
}

export function CashStaffField({ label, staff, value, onChange, error }: { label: string; staff: StaffMember[] | null; value: string; onChange: (id: string) => void; error?: string | null }) {
  if (staff?.length === 0) {
    return <p className="text-sm text-muted">No hay empleados para elegir. Se cargan en Admin, en Personal.</p>
  }
  return (
    <SelectField label={label} value={value} disabled={staff === null} onChange={(e) => onChange(e.target.value)} error={error}>
      <option value="">{staff === null ? 'Cargando…' : 'Elegí un empleado'}</option>
      {staff?.map((m) => (
        <option key={m.id} value={m.id}>
          {m.fullName}
        </option>
      ))}
    </SelectField>
  )
}
