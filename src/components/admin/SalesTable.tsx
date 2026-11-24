import type { SaleLine } from '@/types/domain'
import { formatCurrency, formatDateTime, PAYMENT_LABELS } from '@/lib/format'
import { SALE_TYPE_LABELS } from '@/lib/staff-logic'
import { Badge } from '@/components/ui/Badge'

export type SaleGroup = { saleGroupId: string; soldAt: string; paymentMethod: SaleLine['paymentMethod']; saleType: SaleLine['saleType']; staffMemberName: string | null; lines: SaleLine[]; total: number }

/** Agrupa las líneas por cobro (saleGroupId). Conserva el orden de llegada (más recientes primero). */
export function groupSales(lines: SaleLine[]): SaleGroup[] {
  const map = new Map<string, SaleGroup>()
  for (const l of lines) {
    const g = map.get(l.saleGroupId)
    if (g) {
      g.lines.push(l)
      g.total = Math.round((g.total + l.totalPrice) * 100) / 100
      if (l.soldAt > g.soldAt) g.soldAt = l.soldAt
    } else {
      map.set(l.saleGroupId, { saleGroupId: l.saleGroupId, soldAt: l.soldAt, paymentMethod: l.paymentMethod, saleType: l.saleType, staffMemberName: l.staffMemberName, lines: [l], total: l.totalPrice })
    }
  }
  return [...map.values()].sort((a, b) => (a.soldAt < b.soldAt ? 1 : -1))
}

export function SalesTable({ groups }: { groups: SaleGroup[] }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
        <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
          <tr>
            <th scope="col" className="px-4 py-3">Fecha</th>
            <th scope="col" className="px-4 py-3">Tipo</th>
            <th scope="col" className="px-4 py-3">Medio de pago</th>
            <th scope="col" className="px-4 py-3">Líneas</th>
            <th scope="col" className="px-4 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {groups.map((g) => (
            <tr key={g.saleGroupId} className="align-top">
              <td className="tnum whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(g.soldAt)}</td>
              <td className="px-4 py-3">
                {g.saleType === 'staff' ? <Badge tone="staff">{SALE_TYPE_LABELS.staff}</Badge> : <Badge tone="neutral">{SALE_TYPE_LABELS.regular}</Badge>}
                {g.saleType === 'staff' ? <p className="mt-1 font-semibold">{g.staffMemberName ?? 'Empleado'}</p> : null}
              </td>
              <td className="px-4 py-3 font-semibold">{g.saleType === 'staff' || !g.paymentMethod ? 'A cuenta' : PAYMENT_LABELS[g.paymentMethod]}</td>
              <td className="px-4 py-3">
                <ul className="space-y-0.5">
                  {g.lines.map((l) => (
                    <li key={l.id}>
                      <span className="tnum font-bold">{l.quantity}×</span> {l.productName} <span className="tnum text-muted">· {formatCurrency(l.unitPrice)}{g.saleType === 'staff' ? ' costo' : ''} c/u</span>
                    </li>
                  ))}
                </ul>
              </td>
              <td className="tnum px-4 py-3 text-right font-display text-2xl font-bold">{formatCurrency(g.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
