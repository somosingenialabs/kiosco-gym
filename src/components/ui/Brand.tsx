import { cn } from '@/lib/cn'

/** Monograma "O" como marca de agua (el contenedor debe ser `relative isolate`) (texto en la serif, no una imagen). Decorativo: aria-hidden y no se imprime. */
export function Monogram({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('watermark pointer-events-none absolute -z-10 select-none font-display font-medium leading-none text-panel-2', className)}
    >
      O
    </span>
  )
}

/** Firma de texto: "ONE" en serif, "WELLNESS CLUB" en sans con interletrado y un filete fino. Sin isotipo. */
export function BrandSignature({ className, section, compact }: { className?: string; section?: string; compact?: boolean }) {
  return (
    <div className={cn('inline-flex flex-col items-start leading-none', className)}>
      <span className={cn('font-display font-bold tracking-[0.04em] text-fg', compact ? 'text-xl' : 'text-3xl')}>ONE</span>
      <span className={cn('whitespace-nowrap font-semibold uppercase text-muted', compact ? 'mt-0.5 text-[max(0.625rem,9px)] tracking-[0.26em]' : 'mt-1 text-[max(0.65rem,9px)] tracking-[0.32em]')}>Wellness Club</span>
      {compact ? null : <span aria-hidden="true" className="mt-1.5 h-px w-8 bg-muted" />}
      {section ? <span className="sr-only">{section}</span> : null}
    </div>
  )
}
