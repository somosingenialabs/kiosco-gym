'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { XIcon } from './icons'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  /** 'center' = diálogo; 'side' = panel lateral derecho (en pantallas chicas ocupa todo el ancho). */
  variant?: 'center' | 'side'
  size?: 'sm' | 'md' | 'lg'
  /** false: no cierra con Esc ni al tocar el fondo (operaciones en curso). */
  dismissible?: boolean
  hideClose?: boolean
  /** true: los hijos manejan su propio scroll/pie (sin padding ni contenedor con scroll). */
  bare?: boolean
  className?: string
}

const WIDTH = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }

/**
 * Diálogo sobre <dialog> nativo: trampa de foco, Esc y `inert` del resto de la página los resuelve el navegador.
 */
export function Dialog({ open, onClose, title, children, footer, variant = 'center', size = 'md', dismissible = true, hideClose, bare, className }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        if (dismissible) onClose()
      }}
      onClick={(e) => {
        if (dismissible && e.target === ref.current) onClose()
      }}
      className={cn(
        'm-auto max-h-[100dvh] w-full overflow-hidden border border-line bg-panel p-0 text-fg shadow-2xl',
        variant === 'center'
          ? cn('rounded-card max-sm:m-0 max-sm:mt-auto max-sm:max-h-[94dvh] max-sm:rounded-b-none', WIDTH[size])
          : 'ml-auto mr-0 h-dvh max-h-dvh max-w-xl rounded-none rounded-l-card',
        className,
      )}
    >
      {open ? (
        <div className={cn('flex flex-col', variant === 'side' ? 'h-dvh' : 'max-h-[94dvh] sm:max-h-[92dvh]')}>
          <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <h2 id={titleId} className="font-display text-2xl font-bold uppercase tracking-[0.02em]">
              {title}
            </h2>
            {hideClose ? null : (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="grid size-touch place-items-center rounded-full text-muted hover:bg-panel-2 hover:text-fg"
              >
                <XIcon />
              </button>
            )}
          </header>
          {bare ? (
            <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          ) : (
            <div className="scroll-visible min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          )}
          {footer ? <footer className="border-t border-line bg-panel-2/60 px-5 py-3.5">{footer}</footer> : null}
        </div>
      ) : null}
    </dialog>
  )
}
