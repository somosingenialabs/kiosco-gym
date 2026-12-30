/**
 * Esquemas Zod compartidos entre servidor y frontend (sin dependencias de servidor).
 * Los mensajes están en español y listos para mostrar.
 */
import { z } from 'zod'
import type { Category, PaymentMethod, ProductInput, SaleType, StockReason } from '@/types/domain'

export const CATEGORIES = ['bars', 'drinks', 'supplements', 'other'] as const satisfies readonly Category[]
/** Medios que existen en la base: se usan para leer el historial. */
export const PAYMENT_METHODS = ['cash', 'qr', 'transfer', 'card'] as const satisfies readonly PaymentMethod[]
/** Medios con los que se puede cobrar hoy. QR y tarjeta quedan solo en ventas anteriores. */
export const CHECKOUT_METHODS = ['cash', 'transfer'] as const satisfies readonly PaymentMethod[]
export const SALE_TYPES = ['regular', 'staff'] as const satisfies readonly SaleType[]
export const STOCK_REASONS = ['initial', 'sale', 'restock', 'adjustment', 'loss'] as const satisfies readonly StockReason[]
export const ADJUSTMENT_REASONS = ['restock', 'adjustment', 'loss'] as const

export const MAX_MONEY = 99_999_999.99
export const MAX_STOCK = 100_000_000
export const MAX_ADJUST = 1_000_000
export const MAX_LINE_QUANTITY = 10_000
export const MAX_CART_LINES = 100

/** Redondeo a n decimales sin errores de punto flotante típicos. */
const hasAtMostDecimals = (v: number, n: number) => {
  const f = 10 ** n
  return Math.abs(Math.round(v * f) / f - v) < 1e-9
}

const money = (label: string) =>
  z
    .number({ error: `${label} debe ser un número.` })
    .finite(`${label} debe ser un número.`)
    .min(0, `${label} no puede ser negativo.`)
    .max(MAX_MONEY, `${label} es demasiado grande.`)
    .refine((v) => hasAtMostDecimals(v, 2), `${label} admite hasta 2 decimales.`)

const nutrient = (label: string) =>
  z
    .number({ error: `${label} debe ser un número.` })
    .finite(`${label} debe ser un número.`)
    .min(0, `${label} no puede ser negativo.`)
    .max(9999.9, `${label} es demasiado grande.`)
    .refine((v) => hasAtMostDecimals(v, 1), `${label} admite hasta 1 decimal.`)
    .nullable()

const optionalText = (label: string, max: number) =>
  z
    .string({ error: `${label} debe ser texto.` })
    .trim()
    .max(max, `${label} admite hasta ${max} caracteres.`)
    .nullable()
    .transform((v) => (v === '' ? null : v))

export const uuidSchema = z.uuid('Identificador inválido.')

export const categorySchema = z.enum(CATEGORIES, { error: 'Categoría inválida.' })
export const paymentMethodSchema = z.enum(CHECKOUT_METHODS, { error: 'Medio de pago inválido.' })
export const stockReasonSchema = z.enum(STOCK_REASONS, { error: 'Motivo inválido.' })

const productShape = {
  name: z
    .string({ error: 'El nombre es obligatorio.' })
    .trim()
    .min(1, 'El nombre es obligatorio.')
    .max(120, 'El nombre admite hasta 120 caracteres.'),
  description: optionalText('La descripción', 1000),
  category: categorySchema,
  price: money('El precio'),
  costPrice: money('El costo').nullable(),
  imageUrl: z
    .string({ error: 'La imagen debe ser una URL.' })
    .trim()
    .max(2048, 'La URL de la imagen es demasiado larga.')
    .url('La imagen debe ser una URL válida.')
    .nullable(),
  servingSize: optionalText('La porción', 60),
  calories: z
    .number({ error: 'Las calorías deben ser un número.' })
    .int('Las calorías deben ser un entero.')
    .min(0, 'Las calorías no pueden ser negativas.')
    .max(100_000, 'Las calorías son demasiado grandes.')
    .nullable(),
  protein: nutrient('Las proteínas'),
  carbs: nutrient('Los carbohidratos'),
  fats: nutrient('Las grasas'),
}

const stockQuantity = z
  .number({ error: 'El stock debe ser un número.' })
  .int('El stock debe ser un entero.')
  .min(0, 'El stock no puede ser negativo.')
  .max(MAX_STOCK, 'El stock es demasiado grande.')

/** Alta: stockQuantity es el stock inicial. */
export const productInputSchema = z.strictObject({ ...productShape, stockQuantity })

/**
 * Edición: acepta cualquier subconjunto de campos MENOS stockQuantity.
 * strictObject rechaza claves desconocidas (incluido stockQuantity) con error de validación.
 */
export const productUpdateSchema = z.strictObject(productShape).partial()

export const setActiveSchema = z.object({ id: uuidSchema, isActive: z.boolean({ error: 'Estado inválido.' }) })

export const adjustStockSchema = z
  .strictObject({
    delta: z
      .number({ error: 'La cantidad debe ser un número.' })
      .int('La cantidad debe ser un entero.')
      .refine((v) => v !== 0, 'La cantidad no puede ser cero.')
      .refine((v) => Math.abs(v) <= MAX_ADJUST, 'La cantidad es demasiado grande.'),
    reason: z.enum(ADJUSTMENT_REASONS, { error: 'Motivo inválido.' }),
    note: z.string().trim().max(500, 'La nota admite hasta 500 caracteres.').optional(),
  })
  .superRefine((v, ctx) => {
    if (v.reason === 'restock' && v.delta < 0)
      ctx.addIssue({ code: 'custom', path: ['delta'], message: 'Una reposición debe sumar stock.' })
    if (v.reason === 'loss' && v.delta > 0)
      ctx.addIssue({ code: 'custom', path: ['delta'], message: 'Una pérdida debe restar stock.' })
  })

const saleItemsSchema = z
    .array(
      z.strictObject({
        productId: uuidSchema,
        quantity: z
          .number({ error: 'La cantidad debe ser un número.' })
          .int('La cantidad debe ser un entero.')
          .min(1, 'La cantidad debe ser al menos 1.')
          .max(MAX_LINE_QUANTITY, 'La cantidad es demasiado grande.'),
      }),
      { error: 'El carrito es inválido.' },
    )
    .min(1, 'El carrito está vacío.')
    .max(MAX_CART_LINES, `El carrito admite hasta ${MAX_CART_LINES} líneas.`)

/** Unión discriminada por saleType. Ninguna variante acepta precio ni costo del cliente. */
export const registerSaleSchema = z.discriminatedUnion(
  'saleType',
  [
    z.strictObject({
      saleGroupId: uuidSchema,
      saleType: z.literal('regular'),
      paymentMethod: paymentMethodSchema,
      items: saleItemsSchema,
    }),
    z.strictObject({
      saleGroupId: uuidSchema,
      saleType: z.literal('staff'),
      staffMemberId: uuidSchema,
      items: saleItemsSchema,
    }),
  ],
  { error: 'Tipo de venta inválido.' },
)

export const openCashSchema = z.strictObject({
  openingCash: money('El monto inicial'),
  staffMemberId: uuidSchema.optional(),
})

export const closeCashSchema = z.strictObject({
  countedCash: money('El efectivo contado'),
  notes: z.string().trim().max(1000, 'Las notas admiten hasta 1000 caracteres.').optional(),
  staffMemberId: uuidSchema.optional(),
})

const isoDate = z.iso.datetime({ offset: true, error: 'Fecha inválida (usá formato ISO 8601).' })

export const dateRangeSchema = z
  .strictObject({ from: isoDate.optional(), to: isoDate.optional() })
  .optional()

export const salesFilterSchema = z
  .strictObject({
    from: isoDate.optional(),
    to: isoDate.optional(),
    saleType: z.enum(SALE_TYPES, { error: 'Tipo de venta inválido.' }).optional(),
    staffMemberId: uuidSchema.optional(),
  })
  .optional()

export const staffMemberInputSchema = z.strictObject({
  fullName: z
    .string({ error: 'El nombre es obligatorio.' })
    .trim()
    .min(1, 'El nombre es obligatorio.')
    .max(120, 'El nombre admite hasta 120 caracteres.'),
})

export const staffSettlementInputSchema = z.strictObject({
  staffMemberId: uuidSchema,
  amount: money('El monto').refine((v) => v > 0, 'El monto debe ser mayor a cero.'),
  note: z.string().trim().max(500, 'La nota admite hasta 500 caracteres.').optional(),
})

export const staffSettlementsFilterSchema = z
  .strictObject({ staffMemberId: uuidSchema.optional(), from: isoDate.optional(), to: isoDate.optional() })
  .optional()

export const stockMovementsFilterSchema = z
  .strictObject({
    productId: uuidSchema.optional(),
    reason: stockReasonSchema.optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .optional()

export const loginSchema = z.object({
  email: z.string().trim().email('Ingresá un email válido.'),
  password: z.string().min(1, 'Ingresá la contraseña.'),
})

// Chequeo de tipos: las entradas validadas deben ser asignables al contrato.
type _ProductInputCheck = z.infer<typeof productInputSchema> extends ProductInput ? true : never
const _check: _ProductInputCheck = true
void _check
