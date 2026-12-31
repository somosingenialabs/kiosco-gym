import { Skeleton } from '@/components/ui/Skeleton'

/** Esqueleto del kiosco: barra, pestañas, grilla y carrito. */
export function KioskSkeleton() {
  return (
    <div className="flex h-dvh flex-col" aria-busy="true" aria-label="Cargando kiosco">
      <div className="flex items-center justify-between border-b-2 border-line bg-panel px-4 py-3">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 space-y-3 px-4 pt-3">
          <div className="flex gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-28 rounded-full" />
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(10.25rem,1fr))] gap-3">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-72 rounded-card" />
            ))}
          </div>
        </div>
        <div className="hidden w-[24rem] shrink-0 space-y-3 border-l-2 border-line bg-panel p-5 lg:block">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="mt-auto h-16" />
        </div>
      </div>
    </div>
  )
}
