'use client'

import { useEffect, useMemo, useState } from 'react'
import type { Category, Product } from '@/types/domain'
import { CATEGORIES } from '@/lib/validation'
import { CATEGORY_LABELS, formatCurrency, formatInt, parseDecimalInput } from '@/lib/format'
import { productMargin } from '@/lib/staff-logic'
import {
  emptyProductForm,
  formFromProduct,
  parseCreateForm,
  parseUpdateForm,
  type FieldErrors,
  type ProductFormValues,
} from '@/lib/product-form'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/Notice'
import { ProductCard } from '@/components/kiosk/ProductCard'
import type { InventoryActions } from './actions'
import { ImageUploader } from './ImageUploader'

type Props = {
  /** null: cerrado. 'new': alta. Product: edición. */
  target: Product | 'new' | null
  actions: InventoryActions
  onClose: () => void
  onAdjustStock: (p: Product) => void
  onSaved: (message: string) => void
}

export function ProductFormPanel({ target, actions, onClose, onAdjustStock, onSaved }: Props) {
  return (
    <Dialog open={target !== null} onClose={onClose} title={target === 'new' ? 'Nuevo producto' : 'Editar producto'} variant="side" bare>
      {target ? <FormBody key={target === 'new' ? 'new' : target.id} target={target} actions={actions} onClose={onClose} onAdjustStock={onAdjustStock} onSaved={onSaved} /> : null}
    </Dialog>
  )
}

type ImageState = { kind: 'keep' } | { kind: 'removed' } | { kind: 'new'; blob: Blob; url: string }

function FormBody({ target, actions, onClose, onAdjustStock, onSaved }: Omit<Props, 'target'> & { target: Product | 'new' }) {
  // Tras crear un producto con imagen que falló, el panel pasa a modo edición del producto ya creado.
  const [created, setCreated] = useState<Product | null>(null)
  const editing = target === 'new' ? created : target
  const isNew = editing === null

  const [values, setValues] = useState<ProductFormValues>(() => (target === 'new' ? emptyProductForm() : formFromProduct(target)))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [image, setImage] = useState<ImageState>({ kind: 'keep' })
  const [status, setStatus] = useState<'idle' | 'saving' | 'uploading'>('idle')
  const [formError, setFormError] = useState<string | null>(null)
  const [processingImage, setProcessingImage] = useState(false)

  // Libera la URL local de la vista previa al cambiar o desmontar
  useEffect(() => {
    return () => {
      if (image.kind === 'new') URL.revokeObjectURL(image.url)
    }
  }, [image])

  const set = <K extends keyof ProductFormValues>(k: K, v: ProductFormValues[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: undefined }))
  }

  const currentImageUrl = editing?.imageUrl ?? null
  const previewUrl = image.kind === 'new' ? image.url : image.kind === 'removed' ? null : currentImageUrl

  // Producto de ejemplo para la vista previa de la tarjeta del kiosco
  const preview = useMemo(() => {
    const num = (s: string) => {
      const n = parseDecimalInput(s)
      return n === null || Number.isNaN(n) ? null : n
    }
    return {
      id: 'preview',
      name: values.name.trim() || 'Nombre del producto',
      category: values.category as Category,
      price: num(values.price) ?? 0,
      stockQuantity: editing ? editing.stockQuantity : (num(values.stockQuantity) ?? 0),
      imageUrl: previewUrl,
      servingSize: values.servingSize.trim() || null,
      calories: num(values.calories),
      protein: num(values.protein),
      carbs: num(values.carbs),
      fats: num(values.fats),
    }
  }, [values, previewUrl, editing])

  const busy = status !== 'idle'
  const blocked = busy || processingImage

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (blocked) return
    setFormError(null)

    // --- Edición (o reintento tras un alta con imagen fallida)
    if (editing) {
      let uploaded: { url: string; path: string } | null = null
      const parsed = parseUpdateForm(values)
      if (!parsed.ok) return setErrors(parsed.errors)
      setErrors({})
      setStatus('saving')

      let imageUrl: string | null | undefined
      if (image.kind === 'new') {
        setStatus('uploading')
        const up = await actions.uploadImage(editing.id, image.blob)
        if (!up.ok) {
          setStatus('idle')
          return setFormError(up.message)
        }
        uploaded = { url: up.url, path: up.path }
        imageUrl = up.url
        setStatus('saving')
      } else if (image.kind === 'removed') imageUrl = null

      const payload = parseUpdateForm(values, imageUrl)
      if (!payload.ok) {
        setStatus('idle')
        return setErrors(payload.errors)
      }
      // payload nunca incluye stockQuantity (lo garantiza parseUpdateForm)
      const res = await actions.updateProduct(editing.id, payload.data)
      setStatus('idle')
      if (!res.ok) {
        if (uploaded) void actions.removeUploadedImage(uploaded.path)
        return setFormError(res.error.message)
      }
      onSaved(`“${res.data.name}” se guardó.`)
      return onClose()
    }

    // --- Alta: crear sin imagen, subir, enlazar con updateProduct
    const parsed = parseCreateForm(values)
    if (!parsed.ok) return setErrors(parsed.errors)
    setErrors({})
    setStatus('saving')
    const res = await actions.createProduct(parsed.data)
    if (!res.ok) {
      setStatus('idle')
      return setFormError(res.error.message)
    }
    const product = res.data

    if (image.kind === 'new') {
      setStatus('uploading')
      const up = await actions.uploadImage(product.id, image.blob)
      if (!up.ok) {
        setStatus('idle')
        setCreated(product)
        return setFormError(`El producto se creó, pero la foto no se pudo subir: ${up.message} Reintentá guardar para subirla.`)
      }
      setStatus('saving')
      const link = await actions.updateProduct(product.id, { imageUrl: up.url })
      if (!link.ok) {
        void actions.removeUploadedImage(up.path)
        setStatus('idle')
        setCreated(product)
        return setFormError(`El producto se creó, pero no pudimos asociar la foto: ${link.error.message} Reintentá guardar.`)
      }
    }
    setStatus('idle')
    onSaved(`“${product.name}” se creó con stock inicial ${formatInt(product.stockQuantity)}.`)
    onClose()
  }

  const costN = parseDecimalInput(values.costPrice)
  const priceN = parseDecimalInput(values.price)
  const m = costN !== null && !Number.isNaN(costN) && priceN !== null && !Number.isNaN(priceN) ? productMargin(priceN, costN) : null
  const costHint = m ? `Margen: ${formatCurrency(m.amount)}${m.percent !== null ? ` (${m.percent.toLocaleString('es-AR')} %)` : ''}${m.amount < 0 ? ' · el costo supera al precio' : ''}` : null

  const fieldErr = (k: keyof FieldErrors) => errors[k] ?? null

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {formError ? <Notice tone="error">{formError}</Notice> : null}

        <div className="grid gap-4 sm:grid-cols-[1fr_11.5rem]">
          <ImageUploader
            previewUrl={previewUrl}
            category={values.category}
            status={status === 'uploading' ? 'uploading' : 'idle'}
            onReady={(blob) => setImage({ kind: 'new', blob, url: URL.createObjectURL(blob) })}
            onRemove={() => setImage(image.kind === 'new' || !currentImageUrl ? { kind: 'keep' } : { kind: 'removed' })}
            error={fieldErr('imageUrl')}
            onProcessingChange={setProcessingImage}
          />
          <div>
            <p className="mb-1.5 text-sm font-semibold text-muted">Así se ve en el kiosco</p>
            <div className="max-w-48" aria-label="Vista previa de la tarjeta">
              <ProductCard product={preview} />
            </div>
          </div>
        </div>

        <TextField label="Nombre" value={values.name} onChange={(e) => set('name', e.target.value)} error={fieldErr('name')} maxLength={120} autoComplete="off" />
        <TextAreaField label="Descripción (opcional)" value={values.description} onChange={(e) => set('description', e.target.value)} error={fieldErr('description')} maxLength={1000} />

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Categoría" value={values.category} onChange={(e) => set('category', e.target.value as Category)} error={fieldErr('category')}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </SelectField>
          <TextField label="Precio" inputMode="decimal" value={values.price} onChange={(e) => set('price', e.target.value)} error={fieldErr('price')} suffix="ARS" placeholder="0" autoComplete="off" />
        </div>

        <TextField
          label="Costo (opcional)"
          inputMode="decimal"
          value={values.costPrice}
          onChange={(e) => set('costPrice', e.target.value)}
          error={fieldErr('costPrice')}
          suffix="ARS"
          placeholder="Sin costo cargado"
          hint={costHint ?? 'Es el precio de venta al personal. Sin costo, el producto no se puede vender al personal.'}
          autoComplete="off"
        />

        {isNew ? (
          <TextField
            label="Stock inicial"
            inputMode="numeric"
            value={values.stockQuantity}
            onChange={(e) => set('stockQuantity', e.target.value)}
            error={fieldErr('stockQuantity')}
            hint="Unidades que hay hoy. Después solo cambia por ventas o ajustes."
            autoComplete="off"
          />
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-ctl border-2 border-line bg-panel-2 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-muted">Stock actual (solo lectura)</p>
              <p className="tnum font-display text-3xl font-bold" data-testid="stock-readonly">
                {formatInt(editing.stockQuantity)}
              </p>
            </div>
            <Button onClick={() => onAdjustStock(editing)} disabled={busy}>
              Ajustar stock
            </Button>
          </div>
        )}

        <fieldset className="space-y-4 rounded-card border border-line p-4">
          <legend className="px-2 text-sm font-semibold uppercase tracking-[0.14em] text-muted">Valores nutricionales (opcional)</legend>
          <TextField label="Porción" value={values.servingSize} onChange={(e) => set('servingSize', e.target.value)} error={fieldErr('servingSize')} placeholder="Ej.: 1 barra (60 g)" maxLength={60} autoComplete="off" />
          <div className="grid grid-cols-2 gap-4">
            <TextField label="Calorías" inputMode="numeric" value={values.calories} onChange={(e) => set('calories', e.target.value)} error={fieldErr('calories')} suffix="kcal" autoComplete="off" />
            <TextField label="Proteína" inputMode="decimal" value={values.protein} onChange={(e) => set('protein', e.target.value)} error={fieldErr('protein')} suffix="g" autoComplete="off" />
            <TextField label="Carbohidratos" inputMode="decimal" value={values.carbs} onChange={(e) => set('carbs', e.target.value)} error={fieldErr('carbs')} suffix="g" autoComplete="off" />
            <TextField label="Grasas" inputMode="decimal" value={values.fats} onChange={(e) => set('fats', e.target.value)} error={fieldErr('fats')} suffix="g" autoComplete="off" />
          </div>
        </fieldset>
      </div>

      <div className="flex justify-end gap-3 border-t border-line bg-panel-2/60 px-5 py-3.5">
        <Button onClick={onClose} disabled={busy}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={busy} disabled={processingImage} className="min-w-40">
          {isNew ? 'Crear producto' : 'Guardar cambios'}
        </Button>
      </div>
    </form>
  )
}
