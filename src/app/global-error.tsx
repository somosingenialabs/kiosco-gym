'use client'

import '@fontsource-variable/playfair-display/wght.css'
import '@fontsource-variable/montserrat/wght.css'
import './globals.css'

// Reemplaza al layout raíz cuando este falla: define su propio <html> y <body>.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es-AR">
      <body className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-md space-y-4">
          <h1 className="font-display text-4xl font-bold uppercase">Algo salió mal</h1>
          <p className="text-muted">Ocurrió un error inesperado. Probá de nuevo.</p>
          <button type="button" onClick={() => retry()} className="min-h-14 rounded-full bg-volt px-8 text-sm font-bold uppercase tracking-[0.14em] text-volt-ink">
            Reintentar
          </button>
        </div>
      </body>
    </html>
  )
}
