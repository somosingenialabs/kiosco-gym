import Image from 'next/image'
import type { Category } from '@/types/domain'
import { cn } from '@/lib/cn'

const TINT: Record<Category, string> = {
  bars: 'bg-linear-to-br from-panel-3 to-ink',
  drinks: 'bg-linear-to-bl from-panel-3 to-ink',
  supplements: 'bg-linear-to-tr from-panel-3 to-ink',
  other: 'bg-linear-to-tl from-panel-3 to-ink',
}

/**
 * Foto del producto con relación de aspecto fija. Sin imagen: placeholder monocromático (degradado + monograma),
 * no un recuadro vacío. `sizes` debe reflejar el ancho real del slot para que next/image pida el tamaño justo.
 */
export function ProductImage({
  src,
  alt,
  category = 'other',
  sizes,
  className,
  priority,
  rounded = true,
  aspect = 'aspect-square',
}: {
  src: string | null
  alt: string
  category?: Category
  sizes: string
  className?: string
  priority?: boolean
  rounded?: boolean
  aspect?: string
}) {
  return (
    <div className={cn('relative overflow-hidden bg-panel-2', aspect, rounded && 'rounded-card', className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          // Blob/data URLs (vista previa local) no pasan por el optimizador
          unoptimized={src.startsWith('blob:') || src.startsWith('data:')}
          className="object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label={`${alt} (sin foto)`}
          className={cn('absolute inset-0 grid place-items-center', TINT[category])}
        >
          <span aria-hidden="true" className="select-none font-display text-7xl font-medium leading-none text-line">O</span>
        </div>
      )}
    </div>
  )
}
