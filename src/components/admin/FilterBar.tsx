import type { ReactNode } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/Button'

const CONTROL = 'min-h-touch w-full rounded-full border-2 border-edge bg-panel px-3 focus:border-volt'

/**
 * Filtros por GET (funcionan sin JS y dejan el estado en la URL).
 * Los filtros de fecha son YYYY-MM-DD en hora de Argentina; el servidor los convierte a ISO inclusivo.
 */
export function FilterBar({ action, children, hasFilters }: { action: string; children: ReactNode; hasFilters: boolean }) {
  return (
    <form method="get" action={action} className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-panel p-3">
      {children}
      <Button type="submit" variant="primary">
        Filtrar
      </Button>
      {hasFilters ? (
        <Link href={action} className="inline-flex min-h-touch items-center px-3 text-sm font-semibold text-muted hover:text-fg">
          Limpiar
        </Link>
      ) : null}
    </form>
  )
}

export function FilterDate({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string }) {
  return (
    <label className="block w-40 text-sm font-semibold text-muted">
      <span className="mb-1.5 block">{label}</span>
      <input type="date" name={name} defaultValue={defaultValue} className={CONTROL} />
    </label>
  )
}

export function FilterSelect({ name, label, defaultValue, children, className }: { name: string; label: string; defaultValue?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block text-sm font-semibold text-muted ${className ?? 'w-52'}`}>
      <span className="mb-1.5 block">{label}</span>
      <select name={name} defaultValue={defaultValue ?? ''} className={CONTROL}>
        {children}
      </select>
    </label>
  )
}
