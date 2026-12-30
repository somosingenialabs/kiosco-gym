'use client'

import type { Product } from '@/types/domain'
import { formatCurrency, formatInt, formatNumber } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { ProductImage } from '@/components/ui/ProductImage'

const grams = (v: number | null) => (v === null ? null : `${formatNumber(v)} g`)

/** Ficha del producto en el kiosco: descripción y tabla nutricional completa. */
export function ProductInfoDialog({
  product,
  canAdd,
  staffMode,
  onAdd,
  onClose,
}: {
  product: Product | null
  canAdd: boolean
  staffMode: boolean
  onAdd: () => void
  onClose: () => void
}) {
  const price = product ? (staffMode ? product.costPrice : product.price) : null
  const rows: Array<[string, string | null]> = product
    ? [
        ['Calorías', product.calories === null ? null : `${formatInt(product.calories)} kcal`],
        ['Proteínas', grams(product.protein)],
        ['Carbohidratos', grams(product.carbs)],
        ['Grasas', grams(product.fats)],
      ]
    : []
  const hasNutrition = rows.some(([, v]) => v !== null)

  return (
    <Dialog
      open={product !== null}
      onClose={onClose}
      title="Información nutricional"
      size="sm"
      footer={
        <div className="flex items-center justify-between gap-4">
          <p className="tnum font-display text-3xl font-bold leading-none">
            {staffMode ? <span className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wider text-staff">Costo</span> : null}
            {price === null ? '—' : formatCurrency(price)}
          </p>
          <Button variant="primary" disabled={!canAdd} onClick={onAdd}>
            Agregar
          </Button>
        </div>
      }
    >
      {product ? (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-28 shrink-0">
              <ProductImage src={product.imageUrl} alt={product.name} category={product.category} sizes="120px" aspect="aspect-[5/4]" />
            </div>
            <h3 className="min-w-0 text-lg font-semibold leading-snug">{product.name}</h3>
          </div>
          {product.description ? <p className="whitespace-pre-line text-muted">{product.description}</p> : null}
          {hasNutrition ? (
            <div>
              <p className="border-b-2 border-line pb-2 text-sm text-muted">{product.servingSize ? `Por porción · ${product.servingSize}` : 'Por porción'}</p>
              <dl className="divide-y divide-line">
                {rows.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 py-2">
                    <dt className="text-muted">{label}</dt>
                    <dd className={value === null ? 'text-sm text-muted' : 'tnum font-semibold'}>{value ?? 'Sin dato'}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <p className="rounded-ctl border border-dashed border-line px-4 py-3 text-sm text-muted">Este producto todavía no tiene la tabla nutricional cargada.</p>
          )}
        </div>
      ) : null}
    </Dialog>
  )
}
