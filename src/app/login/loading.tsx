import { Skeleton } from '@/components/ui/Skeleton'

export default function Loading() {
  return (
    <main className="grid min-h-dvh place-items-center px-5" aria-busy="true">
      <div className="w-full max-w-sm space-y-4">
        <Skeleton className="h-14 w-48" />
        <Skeleton className="h-64 rounded-card" />
      </div>
    </main>
  )
}
