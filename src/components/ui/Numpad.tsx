'use client'

import { BackspaceIcon } from './icons'

/** Teclado numérico grande para montos en pesos enteros. `value` es una cadena de dígitos. */
export function Numpad({ value, onChange, maxLength = 9 }: { value: string; onChange: (v: string) => void; maxLength?: number }) {
  const press = (d: string) => {
    const next = value === '0' ? d : value + d
    if (next.length <= maxLength) onChange(next)
  }
  const key =
    'min-h-16 rounded-full bg-panel-3 text-3xl font-display font-bold text-fg transition active:scale-95 active:bg-line hover:bg-line'
  return (
    <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Teclado numérico">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <button key={d} type="button" className={key} onClick={() => press(d)}>
          {d}
        </button>
      ))}
      <button type="button" className={`${key} text-xl`} onClick={() => onChange('')} aria-label="Borrar todo">
        C
      </button>
      <button type="button" className={key} onClick={() => press('0')}>
        0
      </button>
      <button
        type="button"
        className={`${key} grid place-items-center`}
        onClick={() => onChange(value.slice(0, -1))}
        aria-label="Borrar último dígito"
      >
        <BackspaceIcon className="size-8" />
      </button>
    </div>
  )
}
