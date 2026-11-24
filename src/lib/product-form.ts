/**
 * Formulario de producto: de texto a los tipos del contrato, validado con los esquemas de @/lib/validation.
 * Los errores se devuelven por campo y en español.
 */
import type { Category, Product, ProductInput } from '@/types/domain'
import { productInputSchema, productUpdateSchema } from '@/lib/validation'
import { parseDecimalInput } from '@/lib/format'

export type ProductFormValues = {
  name: string
  description: string
  category: Category
  price: string
  costPrice: string // opcional; vacío = sin costo (no se puede vender al personal)
  stockQuantity: string // solo se usa en el alta (stock inicial)
  servingSize: string
  calories: string
  protein: string
  carbs: string
  fats: string
}

export type FormField = keyof ProductFormValues | 'imageUrl'
export type FieldErrors = Partial<Record<FormField, string>>

export const emptyProductForm = (): ProductFormValues => ({
  name: '',
  description: '',
  category: 'bars',
  price: '',
  costPrice: '',
  stockQuantity: '0',
  servingSize: '',
  calories: '',
  protein: '',
  carbs: '',
  fats: '',
})

const numToText = (n: number | null) => (n === null ? '' : String(n).replace('.', ','))

export function formFromProduct(p: Product): ProductFormValues {
  return {
    name: p.name,
    description: p.description ?? '',
    category: p.category,
    price: numToText(p.price),
    costPrice: numToText(p.costPrice),
    stockQuantity: String(p.stockQuantity),
    servingSize: p.servingSize ?? '',
    calories: numToText(p.calories),
    protein: numToText(p.protein),
    carbs: numToText(p.carbs),
    fats: numToText(p.fats),
  }
}

const FIELDS: ReadonlySet<string> = new Set([
  'name', 'description', 'category', 'price', 'costPrice', 'stockQuantity', 'servingSize', 'calories', 'protein', 'carbs', 'fats', 'imageUrl',
])

function collectErrors(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '')
    const field = (FIELDS.has(key) ? key : 'name') as FormField
    if (!errors[field]) errors[field] = issue.message
  }
  return errors
}

/** Valores numéricos tipeados ("12,5") -> número; vacío -> null (obligatorio o no lo decide el esquema). */
function editableFields(v: ProductFormValues) {
  return {
    name: v.name,
    description: v.description,
    category: v.category,
    price: parseDecimalInput(v.price),
    costPrice: parseDecimalInput(v.costPrice), // vacío -> null: sin costo
    servingSize: v.servingSize,
    calories: parseDecimalInput(v.calories),
    protein: parseDecimalInput(v.protein),
    carbs: parseDecimalInput(v.carbs),
    fats: parseDecimalInput(v.fats),
  }
}

export type CreateParse = { ok: true; data: ProductInput } | { ok: false; errors: FieldErrors }
export type UpdateParse =
  | { ok: true; data: Partial<Omit<ProductInput, 'stockQuantity'>> }
  | { ok: false; errors: FieldErrors }

/** Alta: `imageUrl` siempre null; la imagen se sube después de crear (la ruta lleva el id del producto). */
export function parseCreateForm(v: ProductFormValues): CreateParse {
  const parsed = productInputSchema.safeParse({
    ...editableFields(v),
    stockQuantity: parseDecimalInput(v.stockQuantity),
    imageUrl: null,
  })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, errors: collectErrors(parsed.error.issues) }
}

/**
 * Edición: NUNCA incluye stockQuantity (el stock solo cambia por venta o ajuste con motivo).
 * `imageUrl` se incluye solo si cambió (string = imagen nueva, null = quitar imagen).
 */
export function parseUpdateForm(v: ProductFormValues, imageUrl?: string | null): UpdateParse {
  const candidate: Record<string, unknown> = { ...editableFields(v) }
  if (imageUrl !== undefined) candidate.imageUrl = imageUrl
  const parsed = productUpdateSchema.safeParse(candidate)
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, errors: collectErrors(parsed.error.issues) }
}
