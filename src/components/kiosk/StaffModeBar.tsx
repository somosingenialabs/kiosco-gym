import { UserIcon } from '@/components/ui/icons'

/** Banda fija del modo personal: tiene que ser imposible no notarla. */
export function StaffModeBar({ name, onChange, onExit }: { name: string | null; onChange: () => void; onExit: () => void }) {
  return (
    <div role="status" data-testid="staff-mode-bar" className="flex flex-wrap items-center justify-between gap-2 border-y-2 border-dashed border-staff-ink/40 bg-staff px-4 py-2 text-staff-ink">
      <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] sm:text-base">
        <UserIcon className="size-6 shrink-0" />
        {name ? `Venta al personal · ${name} · precios de costo` : 'Venta al personal · elegí un empleado · precios de costo'}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={onChange} className="min-h-touch rounded-full border-2 border-staff-ink/50 px-4 font-semibold active:scale-95">
          {name ? 'Cambiar empleado' : 'Elegir empleado'}
        </button>
        <button type="button" onClick={onExit} className="min-h-touch rounded-full bg-staff-ink px-4 font-semibold text-staff active:scale-95">
          Volver a venta
        </button>
      </div>
    </div>
  )
}
