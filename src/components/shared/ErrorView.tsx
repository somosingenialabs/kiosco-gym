'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/Button'
import { AlertIcon } from '@/components/ui/icons'

/** Contenido común de los error.tsx. `retry` re-renderiza el segmento (Next 16). */
export function ErrorView({ error, retry, title = 'Algo salió mal' }: { error: unknown; retry: () => void; title?: string }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <div role="alert" className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-danger/15 text-danger">
        <AlertIcon className="size-8" />
      </span>
      <h1 className="font-display text-4xl font-bold uppercase">{title}</h1>
      <p className="text-muted">No pudimos cargar esta pantalla. Tu carrito y tus datos no se perdieron. Probá de nuevo.</p>
      <Button variant="primary" size="lg" onClick={() => retry()}>
        Reintentar
      </Button>
    </div>
  )
}
