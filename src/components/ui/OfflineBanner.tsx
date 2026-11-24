'use client'

import { useSyncExternalStore } from 'react'

function subscribe(cb: () => void) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** Aviso visible cuando el dispositivo pierde la conexión. No guarda nada: sin conexión no se cobra. */
export function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
  if (online) return null
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-[100] flex justify-center px-4"
    >
      <p className="rounded-full border-2 border-danger bg-ink px-4 py-2 text-sm font-semibold text-danger shadow-lg">
        Sin conexión. No se puede cobrar ni ver stock actualizado hasta que vuelva internet.
      </p>
    </div>
  )
}
