'use client'

import { useEffect, useState } from 'react'
import type { Product, StockMovement } from '@/types/domain'
import { Dialog } from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Skeleton'
import type { InventoryActions } from './actions'
import { StockMovementsTable } from './StockMovementsTable'

export function ProductHistoryDialog({ product, actions, onClose }: { product: Product | null; actions: Pick<InventoryActions, 'getStockMovements'>; onClose: () => void }) {
  return (
    <Dialog open={product !== null} onClose={onClose} title={product ? `Historial · ${product.name}` : 'Historial'} size="lg">
      {product ? <Body key={product.id} product={product} actions={actions} /> : null}
    </Dialog>
  )
}

function Body({ product, actions }: { product: Product; actions: Pick<InventoryActions, 'getStockMovements'> }) {
  const [movements, setMovements] = useState<StockMovement[] | null>(null)

  useEffect(() => {
    let alive = true
    actions.getStockMovements({ productId: product.id }).then((m) => alive && setMovements(m))
    return () => {
      alive = false
    }
  }, [actions, product.id])

  if (movements === null) {
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-11" />
        ))}
      </div>
    )
  }
  if (movements.length === 0) {
    return <p className="py-10 text-center text-muted">Todavía no hay movimientos para este producto (o no se pudieron cargar).</p>
  }
  return <StockMovementsTable movements={movements} showProduct={false} />
}
