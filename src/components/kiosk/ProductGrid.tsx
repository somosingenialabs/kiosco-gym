'use client'

import { useMemo, useState } from 'react'
import type { Product } from '@/types/domain'
import { Monogram } from '@/components/ui/Brand'
import { SearchIcon } from '@/components/ui/icons'
import { CategoryTabs, type CategoryFilter } from './CategoryTabs'
import { ProductCard } from './ProductCard'
import { ProductInfoDialog } from './ProductInfoDialog'

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function ProductGrid({
  products,
  quantities,
  onAdd,
  staffMode = false,
}: {
  products: Product[]
  quantities: Record<string, number>
  onAdd: (p: Product) => void
  staffMode?: boolean
}) {
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [query, setQuery] = useState('')
  const [infoId, setInfoId] = useState<string | null>(null)
  const info = products.find((p) => p.id === infoId) ?? null

  const counts = useMemo(() => {
    const c: Record<CategoryFilter, number> = { all: products.length, bars: 0, drinks: 0, supplements: 0, other: 0 }
    for (const p of products) c[p.category]++
    return c
  }, [products])

  const visible = useMemo(() => {
    const q = norm(query.trim())
    return products.filter((p) => (category === 'all' || p.category === category) && (q === '' || norm(p.name).includes(q)))
  }, [products, category, query])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-72 md:shrink-0 md:order-2">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar producto"
            aria-label="Buscar producto por nombre"
            className="min-h-touch w-full rounded-full border-2 border-line bg-panel pl-11 pr-4 text-fg placeholder:text-muted/70 focus:border-volt"
          />
        </div>
        <div className="min-w-0 md:flex-1">
          <CategoryTabs value={category} onChange={setCategory} counts={counts} />
        </div>
      </div>

      <div className="scroll-visible -mx-1 min-h-0 flex-1 overflow-y-auto pb-4 pl-1 pr-3 max-sm:pr-1.5">
        {products.length === 0 ? (
          <Empty title="No hay productos activos" text="Cargá productos desde Admin → Inventario para empezar a vender." />
        ) : visible.length === 0 ? (
          <Empty title="Sin resultados" text="Probá con otra categoría o borrá la búsqueda." />
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(10.25rem,1fr))] gap-3 md:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))]">
            {visible.map((p, i) => (
              <li key={p.id} className="flex">
                <ProductCard product={p} inCart={quantities[p.id] ?? 0} onAdd={() => onAdd(p)} onInfo={() => setInfoId(p.id)} priorityImage={i < 4} staffMode={staffMode} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <ProductInfoDialog
        product={info}
        staffMode={staffMode}
        canAdd={info !== null && (quantities[info.id] ?? 0) < info.stockQuantity && !(staffMode && info.costPrice === null)}
        onAdd={() => {
          if (info) onAdd(info)
          setInfoId(null)
        }}
        onClose={() => setInfoId(null)}
      />
    </div>
  )
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="relative isolate grid place-items-center overflow-hidden rounded-card border border-dashed border-line px-6 py-16 text-center">
      <Monogram className="inset-x-0 top-1/2 -translate-y-1/2 text-center text-[16rem]" />
      <p className="font-display text-3xl font-bold uppercase">{title}</p>
      <p className="mt-1 max-w-sm text-muted">{text}</p>
    </div>
  )
}
