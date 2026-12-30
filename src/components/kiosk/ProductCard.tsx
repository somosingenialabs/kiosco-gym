import type { Product } from '@/types/domain'
import { cn } from '@/lib/cn'
import { LOW_STOCK_THRESHOLD } from '@/lib/cart-logic'
import { formatCurrency } from '@/lib/format'
import { Badge } from '@/components/ui/Badge'
import { PlusIcon } from '@/components/ui/icons'
import { ProductImage } from '@/components/ui/ProductImage'
import { NutritionBadges } from './NutritionBadges'

export type CardProduct = Pick<
  Product,
  'id' | 'name' | 'category' | 'price' | 'stockQuantity' | 'imageUrl' | 'servingSize' | 'calories' | 'protein' | 'carbs' | 'fats'
> & { costPrice?: number | null }

/**
 * Tarjeta de producto. Toda la tarjeta es el área táctil. Con `onAdd` es un botón (kiosco);
 * sin `onAdd` es una vista previa estática (formulario de administración).
 */
export function ProductCard({
  product,
  inCart = 0,
  onAdd,
  onInfo,
  priorityImage,
  staffMode = false,
}: {
  product: CardProduct
  inCart?: number
  onAdd?: () => void
  /** Abre la ficha nutricional: suma el "+" sobre la foto. */
  onInfo?: () => void
  priorityImage?: boolean
  /** Venta al personal: muestra el costo; sin costo cargado la tarjeta queda deshabilitada. */
  staffMode?: boolean
}) {
  const stock = product.stockQuantity
  const soldOut = stock <= 0
  const maxed = !soldOut && inCart >= stock
  const low = !soldOut && stock <= LOW_STOCK_THRESHOLD
  const noCost = staffMode && (product.costPrice ?? null) === null
  const shownPrice = staffMode ? (product.costPrice ?? 0) : product.price
  const disabled = soldOut || maxed || noCost

  const body = (
    <>
      <div className="relative">
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          category={product.category}
          sizes="(min-width: 1280px) 220px, (min-width: 768px) 200px, 45vw"
          priority={priorityImage}
          rounded={false}
          aspect="aspect-[5/4]"
        />
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
          {soldOut ? <Badge tone="danger">Sin stock</Badge> : null}
          {low ? <Badge tone="flame">{stock === 1 ? 'Última unidad' : `Últimas ${stock}`}</Badge> : null}
        </div>
        {inCart > 0 ? (
          <span
            key={inCart}
            className="absolute right-2 top-2 grid min-w-9 animate-pop place-items-center rounded-full bg-volt px-2 py-1 font-display text-xl font-bold leading-none text-volt-ink shadow-lg"
            aria-label={`${inCart} en el carrito`}
          >
            {inCart}
          </span>
        ) : null}
        {noCost && !soldOut ? (
          <span className="absolute inset-x-0 bottom-0 bg-ink/90 px-2 py-1 text-center text-xs font-bold uppercase tracking-wide text-staff">
            Sin costo cargado
          </span>
        ) : null}
        {maxed ? (
          <span className="absolute inset-x-0 bottom-0 bg-ink/85 px-2 py-1 text-center text-xs font-bold uppercase tracking-wide text-flame">
            Todo el stock está en el carrito
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="line-clamp-2 min-h-[2.5em] text-left text-[0.95rem] font-semibold leading-tight text-fg">{product.name}</h3>
        <NutritionBadges
          calories={product.calories}
          protein={product.protein}
          carbs={product.carbs}
          fats={product.fats}
          servingSize={product.servingSize}
          compact
        />
        {noCost ? (
          <p className="mt-auto pt-1 text-left font-display text-2xl font-bold uppercase leading-none text-staff">Sin costo cargado</p>
        ) : (
          <p className="tnum mt-auto pt-1 text-left font-display text-4xl font-bold leading-none tracking-tight text-fg">
            {staffMode ? <span className="mb-0.5 block text-xs font-bold uppercase tracking-wider text-staff">Costo</span> : null}
            {formatCurrency(shownPrice)}
          </p>
        )}
      </div>
    </>
  )

  const shell = cn(
    'group flex w-full flex-col overflow-hidden rounded-card border bg-panel text-left transition duration-100',
    staffMode ? 'border-dashed border-staff/70' : 'border-line',
  )

  if (!onAdd) return <div className={shell}>{body}</div>

  const addButton = (
    <button
      type="button"
      onClick={onAdd}
      disabled={disabled}
      aria-label={
        noCost
          ? `${product.name}, sin costo cargado, no se puede vender al personal`
          : `Agregar ${product.name}, ${staffMode ? 'costo ' : ''}${formatCurrency(shownPrice)}${soldOut ? ', sin stock' : ''}`
      }
      className={cn(
        shell,
        staffMode ? 'active:scale-[0.97] active:border-staff' : 'active:scale-[0.97] active:border-volt',
        disabled ? 'cursor-not-allowed opacity-45 grayscale-[0.6]' : staffMode ? 'hover:border-staff' : 'hover:border-volt/70',
        inCart > 0 && !disabled && (staffMode ? 'border-staff ring-1 ring-staff' : 'border-volt ring-1 ring-volt'),
      )}
    >
      {body}
    </button>
  )

  if (!onInfo) return addButton

  // El "+" es hermano de la tarjeta (un botón no puede contener otro) y se ubica sobre la foto.
  return (
    <div className="card-shell relative flex w-full">
      {addButton}
      <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[5/4]">
        <button
          type="button"
          onClick={onInfo}
          aria-label={`Ver información nutricional de ${product.name}`}
          title="Información nutricional"
          className={cn('card-info group/info pointer-events-auto absolute right-0 grid size-touch place-items-center rounded-full', (maxed || (noCost && !soldOut)) ? 'bottom-6' : 'bottom-0')}
        >
          <span className="grid size-7 place-items-center rounded-full border border-line bg-ink/85 text-fg shadow-lg transition group-hover/info:bg-volt group-hover/info:text-volt-ink">
            <PlusIcon className="size-4" />
          </span>
        </button>
      </div>
    </div>
  )
}
