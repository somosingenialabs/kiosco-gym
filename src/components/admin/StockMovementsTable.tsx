import type { StockMovement } from '@/types/domain'
import { cn } from '@/lib/cn'
import { formatDateTime, formatInt, formatSignedInt, REASON_LABELS } from '@/lib/format'

export function DeltaValue({ delta }: { delta: number }) {
  return (
    <span className={cn('tnum font-bold', delta > 0 ? 'text-volt' : delta < 0 ? 'text-danger' : 'text-muted')}>{formatSignedInt(delta)}</span>
  )
}

export function StockMovementsTable({ movements, showProduct = true }: { movements: StockMovement[]; showProduct?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
          <tr>
            <th scope="col" className="px-4 py-3">Fecha</th>
            {showProduct ? <th scope="col" className="px-4 py-3">Producto</th> : null}
            <th scope="col" className="px-4 py-3">Motivo</th>
            <th scope="col" className="px-4 py-3 text-right">Variación</th>
            <th scope="col" className="px-4 py-3 text-right">Stock resultante</th>
            <th scope="col" className="px-4 py-3">Nota</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {movements.map((m) => (
            <tr key={m.id}>
              <td className="tnum whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(m.createdAt)}</td>
              {showProduct ? <td className="px-4 py-3 font-semibold">{m.productName}</td> : null}
              <td className="px-4 py-3">{REASON_LABELS[m.reason]}</td>
              <td className="px-4 py-3 text-right text-base">
                <DeltaValue delta={m.delta} />
              </td>
              <td className="tnum px-4 py-3 text-right font-semibold">{formatInt(m.resultingStock)}</td>
              <td className="max-w-64 px-4 py-3 text-muted">{m.note ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
