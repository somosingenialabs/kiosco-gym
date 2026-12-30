'use client'

import type { Category } from '@/types/domain'
import { CATEGORY_LABELS } from '@/lib/format'
import { CATEGORIES } from '@/lib/validation'
import { cn } from '@/lib/cn'
import { useDragScroll } from '@/lib/use-drag-scroll'

export type CategoryFilter = Category | 'all'

export function CategoryTabs({ value, onChange, counts }: { value: CategoryFilter; onChange: (v: CategoryFilter) => void; counts: Record<CategoryFilter, number> }) {
  const tabs: CategoryFilter[] = ['all', ...CATEGORIES]
  const { ref, edges } = useDragScroll<HTMLDivElement>()
  // El borde se desvanece hacia el lado donde hay más categorías
  const mask = `linear-gradient(to right, ${edges.left ? 'transparent, black 2.5rem' : 'black'}, ${edges.right ? 'black calc(100% - 2.5rem), transparent' : 'black'})`
  return (
    <div
      ref={ref}
      role="tablist"
      aria-label="Categorías"
      style={edges.left || edges.right ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      className="-mx-1 flex select-none gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
    >
      {tabs.map((t) => {
        const active = value === t
        return (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={(e) => {
              onChange(t)
              e.currentTarget.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest', inline: 'center' })
            }}
            className={cn(
              'inline-flex min-h-touch shrink-0 items-center gap-2 rounded-full px-5 text-sm font-semibold uppercase tracking-[0.14em] transition active:scale-95',
              active ? 'border border-volt bg-volt text-volt-ink' : 'border border-line text-fg hover:bg-panel-2',
            )}
          >
            {t === 'all' ? 'Todos' : CATEGORY_LABELS[t]}
            <span className={cn('rounded-full px-1.5 py-0.5 text-xs font-semibold', active ? 'bg-volt-ink/15' : 'bg-panel-3 text-fg')}>{counts[t]}</span>
          </button>
        )
      })}
    </div>
  )
}
