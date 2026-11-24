'use server'

import {
  fetchAll,
  getAuthContext,
  guarded,
  guardedRead,
  revalidate,
  ROUTES,
  unauthorized,
  validationFail,
} from '@/lib/action-utils'
import { fail, fromDbError, ok } from '@/lib/errors'
import { mapProduct, PRODUCT_COLUMNS } from '@/lib/mappers'
import { parseProductImagePath, PRODUCT_IMAGES_BUCKET } from '@/lib/storage'
import {
  adjustStockSchema,
  productInputSchema,
  productUpdateSchema,
  setActiveSchema,
  uuidSchema,
} from '@/lib/validation'
import type { Database } from '@/types/database'
import type { ActionResult, Product, ProductInput } from '@/types/domain'

// Tipo del patch: solo columnas editables; stock_quantity queda fuera a nivel de tipos.
type ProductPatch = Pick<
  Database['public']['Tables']['products']['Update'],
  'name' | 'description' | 'category' | 'price' | 'cost_price' | 'image_url' | 'serving_size' | 'calories' | 'protein' | 'carbs' | 'fats'
>

const IMAGE_ERROR = 'La imagen debe subirse al almacenamiento de la aplicación.'

/** Productos para el kiosco (activos) o el inventario (includeInactive, solo admin). Nunca lanza. */
export async function getProducts(opts?: { includeInactive?: boolean }): Promise<Product[]> {
  return guardedRead('getProducts', [], async () => {
    const auth = await getAuthContext(['kiosk', 'admin'])
    if (!auth) return []
    const onlyActive = !(opts?.includeInactive === true && auth.role === 'admin')
    const rows = await fetchAll((from, to) => {
      let q = auth.supabase.from('products').select(PRODUCT_COLUMNS).order('name').order('id')
      if (onlyActive) q = q.eq('is_active', true)
      return q.range(from, to)
    })
    return rows.map(mapProduct)
  })
}

export async function createProduct(input: ProductInput): Promise<ActionResult<Product>> {
  return guarded('createProduct', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const parsed = productInputSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)
    const v = parsed.data
    if (v.imageUrl !== null && !parseProductImagePath(v.imageUrl)) return fail('VALIDATION', IMAGE_ERROR)

    // Una sola función SQL: inserta el producto y, si hay stock inicial, su movimiento 'initial'.
    const { data, error } = await auth.supabase.rpc('create_product', {
      p_name: v.name,
      p_category: v.category,
      p_price: v.price,
      p_stock_quantity: v.stockQuantity,
      p_description: v.description,
      p_image_url: v.imageUrl,
      p_serving_size: v.servingSize,
      p_calories: v.calories,
      p_protein: v.protein,
      p_carbs: v.carbs,
      p_fats: v.fats,
      p_cost_price: v.costPrice,
    })
    if (error) return fromDbError(error, 'createProduct')

    revalidate(ROUTES.kiosk, ROUTES.inventory, ROUTES.movements)
    return ok(mapProduct(data))
  })
}

/** Edita datos del producto. El stock NO se puede tocar por acá: se rechaza con VALIDATION. */
export async function updateProduct(
  id: string,
  input: Partial<Omit<ProductInput, 'stockQuantity'>>,
): Promise<ActionResult<Product>> {
  return guarded('updateProduct', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const idParsed = uuidSchema.safeParse(id)
    if (!idParsed.success) return validationFail(idParsed.error)
    if (input !== null && typeof input === 'object' && 'stockQuantity' in input) {
      return fail('VALIDATION', 'El stock no se edita desde el producto: usá un ajuste de stock.')
    }
    const parsed = productUpdateSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)
    const v = parsed.data
    if (v.imageUrl != null && !parseProductImagePath(v.imageUrl)) return fail('VALIDATION', IMAGE_ERROR)

    // Lista explícita de columnas: stock_quantity jamás forma parte del patch.
    const patch: ProductPatch = {}
    if (v.name !== undefined) patch.name = v.name
    if (v.description !== undefined) patch.description = v.description
    if (v.category !== undefined) patch.category = v.category
    if (v.price !== undefined) patch.price = v.price
    if (v.costPrice !== undefined) patch.cost_price = v.costPrice
    if (v.imageUrl !== undefined) patch.image_url = v.imageUrl
    if (v.servingSize !== undefined) patch.serving_size = v.servingSize
    if (v.calories !== undefined) patch.calories = v.calories
    if (v.protein !== undefined) patch.protein = v.protein
    if (v.carbs !== undefined) patch.carbs = v.carbs
    if (v.fats !== undefined) patch.fats = v.fats

    if (Object.keys(patch).length === 0) {
      const cur = await auth.supabase.from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle()
      if (cur.error) return fromDbError(cur.error, 'updateProduct')
      if (!cur.data) return fail('PRODUCT_NOT_FOUND', 'El producto no existe.', { productId: id })
      return ok(mapProduct(cur.data))
    }

    let previousImage: string | null = null
    if (v.imageUrl !== undefined) {
      const prev = await auth.supabase.from('products').select('image_url').eq('id', id).maybeSingle()
      previousImage = prev.data?.image_url ?? null
    }

    const { data, error } = await auth.supabase
      .from('products')
      .update(patch)
      .eq('id', id)
      .select(PRODUCT_COLUMNS)
      .maybeSingle()
    if (error) return fromDbError(error, 'updateProduct')
    if (!data) return fail('PRODUCT_NOT_FOUND', 'El producto no existe.', { productId: id })

    // Al reemplazar o quitar la imagen, borrar el archivo anterior (best effort: no falla la action).
    if (v.imageUrl !== undefined && previousImage && previousImage !== v.imageUrl) {
      const oldPath = parseProductImagePath(previousImage)
      if (oldPath) {
        const { error: rmError } = await auth.supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([oldPath])
        if (rmError) console.error('[updateProduct] no se pudo borrar la imagen anterior', oldPath, rmError.message)
      }
    }

    revalidate(ROUTES.kiosk, ROUTES.inventory)
    return ok(mapProduct(data))
  })
}

/** Archiva (false) o reactiva (true) un producto. Los productos no se borran. */
export async function setProductActive(id: string, isActive: boolean): Promise<ActionResult<Product>> {
  return guarded('setProductActive', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const parsed = setActiveSchema.safeParse({ id, isActive })
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase
      .from('products')
      .update({ is_active: parsed.data.isActive })
      .eq('id', parsed.data.id)
      .select(PRODUCT_COLUMNS)
      .maybeSingle()
    if (error) return fromDbError(error, 'setProductActive')
    if (!data) return fail('PRODUCT_NOT_FOUND', 'El producto no existe.', { productId: id })

    revalidate(ROUTES.kiosk, ROUTES.inventory)
    return ok(mapProduct(data))
  })
}

/** Ajuste de stock con motivo. Delega íntegramente en la función SQL adjust_stock. */
export async function adjustStock(
  id: string,
  input: { delta: number; reason: 'restock' | 'adjustment' | 'loss'; note?: string },
): Promise<ActionResult<Product>> {
  return guarded('adjustStock', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const idParsed = uuidSchema.safeParse(id)
    if (!idParsed.success) return validationFail(idParsed.error)
    const parsed = adjustStockSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase.rpc('adjust_stock', {
      p_product_id: id,
      p_delta: parsed.data.delta,
      p_reason: parsed.data.reason,
      p_note: parsed.data.note ?? null,
    })
    if (error) return fromDbError(error, 'adjustStock')

    revalidate(ROUTES.kiosk, ROUTES.inventory, ROUTES.movements)
    return ok(mapProduct(data))
  })
}
