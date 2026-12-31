'use client'

import { useMemo, useState } from 'react'
import type { Category, Product } from '@/types/domain'
import { LOW_STOCK_THRESHOLD } from '@/lib/cart-logic'
import { cn } from '@/lib/cn'
import { CATEGORY_LABELS, formatCurrency, formatInt, parseIntegerInput } from '@/lib/format'
import { productMargin } from '@/lib/staff-logic'
import { CATEGORIES } from '@/lib/validation'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ArchiveIcon, EditIcon, HistoryIcon, PlusIcon, SearchIcon } from '@/components/ui/icons'
import { Notice } from '@/components/ui/Notice'
import { ProductImage } from '@/components/ui/ProductImage'
import { SelectField } from '@/components/ui/Field'
import { realInventoryActions, type InventoryActions } from './actions'
import { ProductFormPanel } from './ProductFormPanel'
import { ProductHistoryDialog } from './ProductHistoryDialog'
import { StockAdjustDialog } from './StockAdjustDialog'

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function InventoryClient({ products, actions = realInventoryActions }: { products: Product[]; actions?: InventoryActions }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [showArchived, setShowArchived] = useState(false)
  const [onlyNoCost, setOnlyNoCost] = useState(false)
  const [formTarget, setFormTarget] = useState<Product | 'new' | null>(null)
  const [adjustId, setAdjustId] = useState<string | null>(null)
  const [historyId, setHistoryId] = useState<string | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null)
  const [archiveBusy, setArchiveBusy] = useState(false)
  const [flash, setFlash] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  // Los diálogos leen el producto vigente de las props (el stock se actualiza tras cada ajuste).
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const adjustProduct = adjustId ? (byId.get(adjustId) ?? null) : null
  const historyProduct = historyId ? (byId.get(historyId) ?? null) : null
  const editTarget = formTarget === 'new' || formTarget === null ? formTarget : (byId.get(formTarget.id) ?? formTarget)

  const visible = useMemo(() => {
    const q = norm(query.trim())
    const matches = products.filter(
      (p) => (showArchived || p.isActive) && (!onlyNoCost || p.costPrice === null) && (category === 'all' || p.category === category) && (q === '' || norm(p.name).includes(q)),
    )
    // Lo que hay que reponer primero, arriba; con igual stock, por nombre
    return matches.sort((a, b) => a.stockQuantity - b.stockQuantity || a.name.localeCompare(b.name, 'es'))
  }, [products, query, category, showArchived, onlyNoCost])

  const archivedCount = products.filter((p) => !p.isActive).length
  const noCostCount = products.filter((p) => p.isActive && p.costPrice === null).length

  async function toggleActive() {
    if (!archiveTarget) return
    setArchiveBusy(true)
    const next = !archiveTarget.isActive
    const res = await actions.setProductActive(archiveTarget.id, next)
    setArchiveBusy(false)
    setArchiveTarget(null)
    setFlash(res.ok ? { tone: 'success', text: `“${res.data.name}” ${next ? 'se reactivó' : 'se archivó'}.` } : { tone: 'error', text: res.error.message })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-5xl font-bold uppercase leading-none">Inventario</h1>
          <p className="mt-1 text-muted">
            {formatInt(products.filter((p) => p.isActive).length)} activos{archivedCount > 0 ? ` · ${formatInt(archivedCount)} archivados` : ''}
            {noCostCount > 0 ? <span className="text-staff"> · {formatInt(noCostCount)} sin costo (no se pueden vender al personal)</span> : null}
          </p>
        </div>
        <Button variant="primary" size="lg" onClick={() => setFormTarget('new')}>
          <PlusIcon className="size-5" />
          Nuevo producto
        </Button>
      </div>

      {flash ? (
        <Notice
          tone={flash.tone}
          action={
            <button type="button" className="min-h-touch px-2 text-sm font-semibold text-muted" onClick={() => setFlash(null)}>
              Cerrar
            </button>
          }
        >
          {flash.text}
        </Notice>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre"
            aria-label="Buscar producto por nombre"
            className="min-h-touch w-full rounded-full border-2 border-edge bg-panel pl-11 pr-4 focus:border-volt"
          />
        </div>
        <SelectField label="Categoría" value={category} onChange={(e) => setCategory(e.target.value as Category | 'all')} className="w-56 [&>label]:sr-only">
          <option value="all">Todas las categorías</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </SelectField>
        <label className="flex min-h-touch cursor-pointer items-center gap-2.5 rounded-full bg-panel px-3.5 text-sm font-semibold">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="size-5 accent-[var(--color-volt)]" />
          Ver archivados
        </label>
        <label className="flex min-h-touch cursor-pointer items-center gap-2.5 rounded-full bg-panel px-3.5 text-sm font-semibold">
          <input type="checkbox" checked={onlyNoCost} onChange={(e) => setOnlyNoCost(e.target.checked)} className="size-5 accent-[var(--color-staff)]" />
          Sin costo
        </label>
      </div>

      {products.length === 0 ? (
        <div className="grid place-items-center rounded-card border border-dashed border-line px-6 py-16 text-center">
          <p className="font-display text-3xl font-bold uppercase">Todavía no hay productos</p>
          <p className="mt-1 max-w-sm text-muted">Creá el primero con “Nuevo producto”. Si esperabas ver productos, puede que no se hayan podido cargar: recargá la página.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-card border border-dashed border-line px-6 py-12 text-center text-muted">Ningún producto coincide con los filtros.</div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[66rem] border-collapse text-left text-sm">
            <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th scope="col" className="w-20 px-3 py-3"><span className="sr-only">Foto</span></th>
                <th scope="col" className="px-3 py-3">Nombre</th>
                <th scope="col" className="px-3 py-3">Categoría</th>
                <th scope="col" className="px-3 py-3 text-right">Precio</th>
                <th scope="col" className="px-3 py-3 text-right">Costo</th>
                <th scope="col" className="px-3 py-3 text-right">Margen</th>
                <th scope="col" aria-sort="ascending" title="Ordenado por stock, de menor a mayor" className="px-3 py-3 text-fg">Stock <span aria-hidden="true">↑</span></th>
                <th scope="col" className="px-3 py-3">Estado</th>
                <th scope="col" className="px-3 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((p) => (
                <ProductRow
                  key={p.id}
                  product={p}
                  actions={actions}
                  onEdit={() => setFormTarget(p)}
                  onHistory={() => setHistoryId(p.id)}
                  onToggle={() => setArchiveTarget(p)}
                  onFlash={setFlash}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ProductFormPanel
        target={editTarget}
        actions={actions}
        onClose={() => setFormTarget(null)}
        onAdjustStock={(p) => setAdjustId(p.id)}
        onSaved={(text) => setFlash({ tone: 'success', text })}
      />
      <StockAdjustDialog product={adjustProduct} actions={actions} onClose={() => setAdjustId(null)} />
      <ProductHistoryDialog product={historyProduct} actions={actions} onClose={() => setHistoryId(null)} />
      <ConfirmDialog
        open={archiveTarget !== null}
        title={archiveTarget?.isActive ? 'Archivar producto' : 'Reactivar producto'}
        confirmLabel={archiveTarget?.isActive ? 'Archivar' : 'Reactivar'}
        danger={archiveTarget?.isActive}
        loading={archiveBusy}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={toggleActive}
      >
        {archiveTarget?.isActive
          ? `“${archiveTarget.name}” deja de aparecer en el kiosco. No se borra: el historial se conserva y se puede reactivar.`
          : `“${archiveTarget?.name}” vuelve a aparecer en el kiosco con su stock actual.`}
      </ConfirmDialog>
    </div>
  )
}

function ProductRow({
  product: p,
  actions,
  onEdit,
  onHistory,
  onToggle,
  onFlash,
}: {
  product: Product
  actions: Pick<InventoryActions, 'adjustStock'>
  onEdit: () => void
  onHistory: () => void
  onToggle: () => void
  onFlash: (f: { tone: 'success' | 'error'; text: string }) => void
}) {
  const out = p.stockQuantity <= 0
  const low = !out && p.stockQuantity <= LOW_STOCK_THRESHOLD
  const margin = productMargin(p.price, p.costPrice)
  const iconBtn = 'grid size-touch place-items-center rounded-full text-muted transition hover:bg-panel-3 hover:text-fg active:scale-90'
  return (
    <tr className={cn(!p.isActive && 'opacity-60', low && 'bg-flame/5', out && p.isActive && 'bg-danger/5')}>
      <td className="px-3 py-2.5">
        <ProductImage src={p.imageUrl} alt={p.name} category={p.category} sizes="56px" className="size-14" />
      </td>
      <td className="px-3 py-2.5">
        <p className="font-semibold">{p.name}</p>
        {p.servingSize ? <p className="text-xs text-muted">{p.servingSize}</p> : null}
      </td>
      <td className="px-3 py-2.5">{CATEGORY_LABELS[p.category]}</td>
      <td className="tnum px-3 py-2.5 text-right font-semibold">{formatCurrency(p.price)}</td>
      <td className="tnum px-3 py-2.5 text-right">{p.costPrice === null ? <Badge tone="muted">Sin costo</Badge> : formatCurrency(p.costPrice)}</td>
      <td className={cn('tnum px-3 py-2.5 text-right', margin && margin.amount < 0 && 'font-semibold text-danger')}>
        {margin ? (
          <>
            {formatCurrency(margin.amount)}
            {margin.percent !== null ? <span className="block text-xs text-muted">{margin.percent.toLocaleString('es-AR')} %</span> : null}
          </>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="px-3 py-2.5">
        <div className="flex flex-col items-start gap-1.5">
          <div className="flex items-center gap-2">
            <span className={cn('tnum font-display text-2xl font-bold leading-none', out ? 'text-danger' : low ? 'text-flame' : '')}>{formatInt(p.stockQuantity)}</span>
            {out ? <Badge tone="danger">Sin stock</Badge> : low ? <Badge tone="flame">Stock bajo</Badge> : null}
          </div>
          <QuickRestock product={p} actions={actions} onFlash={onFlash} />
        </div>
      </td>
      <td className="px-3 py-2.5">{p.isActive ? <Badge tone="neutral">Activo</Badge> : <Badge tone="muted">Archivado</Badge>}</td>
      <td className="px-3 py-2.5">
        <div className="flex justify-end gap-0.5">
          <button type="button" className={iconBtn} onClick={onHistory} aria-label={`Historial de ${p.name}`} title="Historial de movimientos">
            <HistoryIcon className="size-5" />
          </button>
          <button type="button" className={iconBtn} onClick={onEdit} aria-label={`Editar ${p.name}`} title="Editar">
            <EditIcon className="size-5" />
          </button>
          <button type="button" className={cn(iconBtn, p.isActive ? 'hover:text-danger' : 'hover:text-volt')} onClick={onToggle} aria-label={`${p.isActive ? 'Archivar' : 'Reactivar'} ${p.name}`} title={p.isActive ? 'Archivar' : 'Reactivar'}>
            <ArchiveIcon className="size-5" />
          </button>
        </div>
      </td>
    </tr>
  )
}

/** Ajuste rápido desde la fila: solo Reposición (suma unidades). Pérdidas y ajustes van por el diálogo completo. */
function QuickRestock({ product, actions, onFlash }: { product: Product; actions: Pick<InventoryActions, 'adjustStock'>; onFlash: (f: { tone: 'success' | 'error'; text: string }) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const qty = parseIntegerInput(text)
  const valid = qty !== null && Number.isInteger(qty) && qty > 0 && qty <= 1_000_000

  async function apply(n: number) {
    if (busy) return
    setBusy(true)
    const res = await actions.adjustStock(product.id, { delta: n, reason: 'restock' })
    setBusy(false)
    if (res.ok) {
      onFlash({ tone: 'success', text: `Reposición de ${formatInt(n)} en “${product.name}”: ahora hay ${formatInt(res.data.stockQuantity)}.` })
      setOpen(false)
      setText('')
    } else onFlash({ tone: 'error', text: res.error.message })
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-touch items-center gap-1 rounded-full border border-line px-3 text-xs font-bold uppercase tracking-wide text-volt transition hover:border-volt active:scale-95" aria-label={`Reponer ${product.name}`}>
        <PlusIcon className="size-4" /> Reponer
      </button>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Reposición rápida de ${product.name}`}>
      {[6, 12, 24].map((n) => (
        <button key={n} type="button" disabled={busy} onClick={() => apply(n)} className="tnum min-h-touch rounded-full bg-panel-3 px-3 text-sm font-bold transition active:scale-95 disabled:opacity-50">
          +{n}
        </button>
      ))}
      <input
        inputMode="numeric"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Unidades a reponer"
        placeholder="Otra"
        className="tnum min-h-touch w-20 rounded-full border-2 border-edge bg-ink px-2 text-center focus:border-volt"
      />
      <Button size="md" variant="primary" disabled={!valid} loading={busy} onClick={() => valid && apply(qty)} className="px-3 text-sm">
        Sumar
      </Button>
      <button type="button" onClick={() => setOpen(false)} className="min-h-touch px-2 text-sm text-muted">
        Cancelar
      </button>
    </div>
  )
}
