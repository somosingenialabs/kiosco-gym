import { Skeleton } from '@/components/ui/Skeleton'

/** Esqueleto de tabla de admin: título, barra de filtros y filas. */
export function AdminSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-14" />
      <div className="space-y-2 rounded-card border border-line p-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
    </div>
  )
}
