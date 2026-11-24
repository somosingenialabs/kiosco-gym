/**
 * Pruebas de la lógica de la interfaz (carrito, cobro, vuelto, ajuste de stock, formularios).
 *   npm run test:ui
 */
import assert from 'node:assert/strict'

// localStorage mínimo ANTES de importar el store (zustand lo lee al crearse)
const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
} as Storage
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co'

let passed = 0
const test = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn()
    passed++
    console.log(`  ok  ${name}`)
  } catch (e) {
    console.error(`  FAIL ${name}`)
    throw e
  }
}

async function main() {
  const cl = await import('../src/lib/cart-logic')
  const sf = await import('../src/lib/sale-flow')
  const sl = await import('../src/lib/stock-logic')
  const pf = await import('../src/lib/product-form')
  const fm = await import('../src/lib/format')
  const dt = await import('../src/lib/dates')
  const im = await import('../src/lib/image')
  const st = await import('../src/stores/cart')
  const sg = await import('../src/lib/staff-logic')
  const { groupSales } = await import('../src/components/admin/SalesTable')

  const P = (id: string, o: Partial<import('../src/lib/cart-logic').KnownProduct> = {}) => ({
    id, name: `Prod ${id}`, price: 100, imageUrl: null, stockQuantity: 10, isActive: true, ...o,
  })

  console.log('carrito (lógica pura)')
  await test('total y cantidad sin errores de coma flotante', () => {
    const items = [
      { productId: 'a', quantity: 3, name: 'a', price: 0.1, imageUrl: null },
      { productId: 'b', quantity: 1, name: 'b', price: 1999.99, imageUrl: null },
    ]
    assert.equal(cl.cartTotal(items), 2000.29)
    assert.equal(cl.cartCount(items), 4)
  })
  await test('add respeta el stock conocido', () => {
    let items = cl.addToItems([], P('a'), 2)
    items = cl.addToItems(items, P('a'), 2)
    items = cl.addToItems(items, P('a'), 2)
    assert.equal(items[0].quantity, 2)
    assert.deepEqual(cl.addToItems([], P('z'), 0), [], 'sin stock no agrega')
  })
  await test('setItemQuantity: 0 quita la línea y se recorta al máximo', () => {
    const items = cl.addToItems([], P('a'), 10)
    assert.equal(cl.setItemQuantity(items, 'a', 99, 4)[0].quantity, 4)
    assert.equal(cl.setItemQuantity(items, 'a', 0).length, 0)
  })
  await test('reconciliación: quita inactivos/sin stock, recorta cantidades, actualiza precio', () => {
    const items = [
      { productId: 'gone', quantity: 1, name: 'Gone', price: 10, imageUrl: null },
      { productId: 'inactive', quantity: 1, name: 'Inactive', price: 10, imageUrl: null },
      { productId: 'zero', quantity: 1, name: 'Zero', price: 10, imageUrl: null },
      { productId: 'many', quantity: 8, name: 'Many', price: 10, imageUrl: null },
      { productId: 'price', quantity: 2, name: 'Price', price: 10, imageUrl: null },
      { productId: 'same', quantity: 1, name: 'Same', price: 10, imageUrl: null },
    ]
    const products = [
      P('inactive', { isActive: false }), P('zero', { stockQuantity: 0 }), P('many', { stockQuantity: 3, price: 10, name: 'Many' }),
      P('price', { price: 12.5, name: 'Price' }), P('same', { price: 10, name: 'Same' }),
    ]
    const r = cl.reconcileItems(items, products)
    assert.deepEqual(r.items.map((i) => [i.productId, i.quantity, i.price]), [['many', 3, 10], ['price', 2, 12.5], ['same', 1, 10]])
    assert.deepEqual(r.changes.map((c) => `${c.productId}:${c.kind}`), ['gone:removed', 'inactive:removed', 'zero:removed', 'many:reduced', 'price:price'])
    assert.equal(cl.reconcileItems(r.items, products).changes.length, 0, 'idempotente')
  })
  await test('INSUFFICIENT_STOCK: ajusta la línea afectada, quita si es 0 y no toca el resto', () => {
    const items = [
      { productId: 'a', quantity: 5, name: 'A', price: 10, imageUrl: null },
      { productId: 'b', quantity: 2, name: 'B', price: 20, imageUrl: null },
    ]
    const reduced = cl.applyInsufficientStock(items, 'a', 3)
    assert.equal(reduced.kind, 'reduced')
    assert.deepEqual(reduced.items.map((i) => [i.productId, i.quantity]), [['a', 3], ['b', 2]])
    const removed = cl.applyInsufficientStock(items, 'a', 0)
    assert.equal(removed.kind, 'removed')
    assert.deepEqual(removed.items.map((i) => i.productId), ['b'])
    assert.equal(cl.applyInsufficientStock(items, 'zzz', 1).kind, 'unchanged')
    assert.equal(cl.applyInsufficientStock(items, 'b', 9).kind, 'unchanged', 'no agranda')
  })

  console.log('vuelto ("Paga con")')
  await test('vuelto correcto y sin errores de centavos', () => {
    assert.deepEqual(cl.checkPaidWith(2750, 5000), { status: 'ok', change: 2250 })
    assert.deepEqual(cl.checkPaidWith(1999.99, 2000), { status: 'ok', change: 0.01 })
    assert.deepEqual(cl.checkPaidWith(100, 100), { status: 'ok', change: 0 })
    assert.deepEqual(cl.checkPaidWith(100, null), { status: 'empty' })
  })
  await test('no admite un monto menor al total', () => {
    const r = cl.checkPaidWith(2750, 2000)
    assert.equal(r.status, 'short')
    assert.equal(r.status === 'short' && r.missing, 750)
    assert.equal(cl.checkPaidWith(100, Number.NaN).status, 'invalid')
    assert.equal(cl.checkPaidWith(100, -5).status, 'invalid')
  })
  await test('accesos rápidos: "Justo" + billetes que alcanzan', () => {
    assert.deepEqual(cl.suggestBills(2750), [2750, 5000, 10000, 20000])
    assert.equal(cl.suggestBills(23000)[0], 23000)
    assert(cl.suggestBills(23000).slice(1).every((b) => b >= 23000))
  })

  console.log('ajuste de stock (conversión de signo)')
  await test('reposición suma, pérdida resta, ajuste admite ambos', () => {
    assert.equal(sl.toSignedDelta('restock', 5), 5)
    assert.equal(sl.toSignedDelta('restock', -5), 5)
    assert.equal(sl.toSignedDelta('loss', 5), -5)
    assert.equal(sl.toSignedDelta('adjustment', 5, 'add'), 5)
    assert.equal(sl.toSignedDelta('adjustment', 5, 'remove'), -5)
  })
  await test('el delta producido satisface el esquema del backend (adjustStockSchema)', async () => {
    const { adjustStockSchema } = await import('../src/lib/validation')
    for (const [kind, dir] of [['restock', 'add'], ['loss', 'add'], ['adjustment', 'add'], ['adjustment', 'remove']] as const) {
      const r = adjustStockSchema.safeParse({ delta: sl.toSignedDelta(kind, 7, dir), reason: kind })
      assert(r.success, `${kind}/${dir}`)
    }
  })
  await test('no permite stock negativo ni cantidades inválidas', () => {
    assert.equal(sl.checkAdjust({ kind: 'loss', direction: 'add', quantity: 11, currentStock: 10 }).ok, false)
    const ok = sl.checkAdjust({ kind: 'loss', direction: 'add', quantity: 10, currentStock: 10 })
    assert(ok.ok && ok.resulting === 0 && ok.delta === -10)
    assert.equal(sl.checkAdjust({ kind: 'adjustment', direction: 'remove', quantity: 4, currentStock: 3 }).ok, false)
    assert.equal(sl.checkAdjust({ kind: 'restock', direction: 'add', quantity: 0, currentStock: 3 }).ok, false)
    assert.equal(sl.checkAdjust({ kind: 'restock', direction: 'add', quantity: 1.5, currentStock: 3 }).ok, false)
    const empty = sl.checkAdjust({ kind: 'restock', direction: 'add', quantity: null, currentStock: 3 })
    assert(!empty.ok && empty.error === null)
    const r = sl.checkAdjust({ kind: 'restock', direction: 'add', quantity: 5, currentStock: 3 })
    assert(r.ok && r.resulting === 8)
  })

  console.log('cobro (sale-flow)')
  type SaleRes = Awaited<ReturnType<import('../src/lib/sale-flow').RegisterSaleFn>>
  const items = [{ productId: 'a', quantity: 2 }]
  await test('doble toque en "Cobrar": una sola llamada a registerSale', async () => {
    let calls = 0
    let release: (r: SaleRes) => void = () => {}
    const s = sf.createSaleSession({
      registerSale: () => { calls++; return new Promise<SaleRes>((res) => { release = res }) },
      newId: () => 'id-1',
    })
    s.begin()
    const first = s.submit(items, 'cash')
    const second = await s.submit(items, 'cash') // segundo toque inmediato
    const third = await s.submit(items, 'cash')
    assert.equal(second.kind, 'busy')
    assert.equal(third.kind, 'busy')
    release({ ok: true, data: { saleGroupId: 'id-1', total: 200 } })
    assert.deepEqual(await first, { kind: 'success', saleGroupId: 'id-1', total: 200 })
    assert.equal(calls, 1)
  })
  await test('el saleGroupId se reutiliza en los reintentos y se renueva solo tras el éxito', async () => {
    const ids: string[] = []
    let n = 0
    const responses: Array<() => SaleRes | Promise<SaleRes>> = [
      () => { throw new Error('network') },
      () => ({ ok: false, error: { code: 'UNKNOWN', message: 'Ocurrió un error inesperado.' } }),
      () => ({ ok: true, data: { saleGroupId: ids[ids.length - 1], total: 200 } }),
      () => ({ ok: true, data: { saleGroupId: ids[ids.length - 1], total: 50 } }),
    ]
    const s = sf.createSaleSession({
      registerSale: async (i) => { ids.push(i.saleGroupId); return responses.shift()!() },
      newId: () => `id-${++n}`,
    })
    s.begin()
    assert.equal((await s.submit(items, 'qr')).kind, 'retryable')
    assert.equal((await s.submit(items, 'qr')).kind, 'retryable')
    assert.equal((await s.submit(items, 'qr')).kind, 'success')
    assert.deepEqual(ids, ['id-1', 'id-1', 'id-1'], 'mismo id en los tres intentos')
    assert.equal(s.saleGroupId, null, 'se renueva después del éxito')
    s.begin()
    await s.submit(items, 'qr')
    assert.equal(ids[3], 'id-2', 'la venta siguiente usa un id nuevo')
  })
  await test('mapeo de errores: stock, sin caja, red, otros', async () => {
    const mk = (res: SaleRes | 'throw') => sf.createSaleSession({ registerSale: async () => { if (res === 'throw') throw new Error('x'); return res }, newId: () => 'x' })
    const stock = await mk({ ok: false, error: { code: 'INSUFFICIENT_STOCK', message: 'Stock insuficiente', productId: 'a', availableStock: 1 } }).submit(items, 'cash')
    assert.deepEqual(stock, { kind: 'insufficient_stock', productId: 'a', availableStock: 1, message: 'Stock insuficiente' })
    const none = await mk({ ok: false, error: { code: 'INSUFFICIENT_STOCK', message: 'No hay stock', productId: 'a', availableStock: 0 } }).submit(items, 'cash')
    assert(none.kind === 'insufficient_stock' && none.availableStock === 0)
    assert.equal((await mk({ ok: false, error: { code: 'NO_OPEN_CASH_SESSION', message: 'm' } }).submit(items, 'cash')).kind, 'no_cash_session')
    assert.equal((await mk('throw').submit(items, 'cash')).kind, 'retryable')
    assert.equal((await mk({ ok: false, error: { code: 'VALIDATION', message: 'v' } }).submit(items, 'cash')).kind, 'rejected')
    assert.equal((await mk({ ok: false, error: { code: 'PRODUCT_NOT_FOUND', message: 'p', productId: 'a' } }).submit(items, 'cash')).kind, 'insufficient_stock')
  })
  await test('flujo completo INSUFFICIENT_STOCK -> línea ajustada -> reintento exitoso con el mismo id', async () => {
    let call = 0
    const seen: string[] = []
    const s = sf.createSaleSession({
      registerSale: async (i) => {
        seen.push(i.saleGroupId)
        return ++call === 1
          ? { ok: false, error: { code: 'INSUFFICIENT_STOCK', message: 'm', productId: 'a', availableStock: 1 } }
          : { ok: true, data: { saleGroupId: i.saleGroupId, total: 100 } }
      },
      newId: () => 'sg',
    })
    s.begin()
    let cart: import('../src/lib/cart-logic').CartItem[] = [
      { productId: 'a', quantity: 3, name: 'A', price: 100, imageUrl: null },
      { productId: 'b', quantity: 1, name: 'B', price: 50, imageUrl: null },
    ]
    const o1 = await s.submit(cart.map((c) => ({ productId: c.productId, quantity: c.quantity })), 'cash')
    assert(o1.kind === 'insufficient_stock')
    const fix = cl.applyInsufficientStock(cart, o1.productId, o1.availableStock)
    cart = fix.items
    assert.deepEqual(cart.map((c) => [c.productId, c.quantity]), [['a', 1], ['b', 1]], 'el resto del carrito se conserva')
    s.begin()
    const o2 = await s.submit(cart.map((c) => ({ productId: c.productId, quantity: c.quantity })), 'cash')
    assert.equal(o2.kind, 'success')
    assert.deepEqual(seen, ['sg', 'sg'])
  })

  console.log('store del carrito (Zustand + persist)')
  await test('acciones, tope de stock, y persistencia sin medio de pago', async () => {
    const s = st.useCartStore
    await s.persist.rehydrate()
    assert.equal(s.persist.hasHydrated(), true)
    s.getState().clear()
    const prod = { id: 'p1', name: 'Barra', price: 1500, imageUrl: null }
    s.getState().add(prod, 2)
    s.getState().add(prod, 2)
    s.getState().add(prod, 2)
    assert.equal(s.getState().items[0].quantity, 2, 'add no supera el stock')
    s.getState().increment('p1', 2)
    assert.equal(s.getState().items[0].quantity, 2)
    s.getState().setQuantity('p1', 50, 2)
    assert.equal(s.getState().items[0].quantity, 2)
    s.getState().decrement('p1')
    assert.equal(s.getState().items[0].quantity, 1)
    assert.equal(st.selectTotal(s.getState()), 1500)
    assert.equal(st.selectCount(s.getState()), 1)
    const stored = JSON.parse(mem.get(st.CART_STORAGE_KEY)!)
    assert.deepEqual(Object.keys(stored.state), ['items'], 'solo se persisten las líneas')
    assert.deepEqual(stored.state.items[0], { productId: 'p1', quantity: 1, name: 'Barra', price: 1500, imageUrl: null })
    s.getState().decrement('p1')
    assert.equal(s.getState().items.length, 0, 'cantidad 0 quita la línea')
  })
  await test('recarga: el carrito se rehidrata desde localStorage; datos corruptos se descartan', async () => {
    const s = st.useCartStore
    s.getState().clear()
    s.getState().add({ id: 'p2', name: 'Agua', price: 800, imageUrl: 'https://x/y.webp' }, 5)
    s.getState().increment('p2', 5)
    const snapshot = mem.get(st.CART_STORAGE_KEY)!
    s.setState({ items: [] }) // simula página nueva (memoria vacía) sin tocar el storage
    mem.set(st.CART_STORAGE_KEY, snapshot)
    await s.persist.rehydrate()
    assert.deepEqual(s.getState().items.map((i) => [i.productId, i.quantity]), [['p2', 2]])
    mem.set(st.CART_STORAGE_KEY, JSON.stringify({ state: { items: [{ productId: 1 }, null, { productId: 'ok', quantity: 2, name: 'N', price: 5, imageUrl: null }, { productId: 'bad', quantity: -1, name: 'N', price: 5 }] }, version: 1 }))
    await s.persist.rehydrate()
    assert.deepEqual(s.getState().items.map((i) => i.productId), ['ok'])
  })
  await test('reconcile del store aplica los cambios y los informa', () => {
    const s = st.useCartStore
    s.getState().clear()
    s.getState().add({ id: 'q', name: 'Q', price: 10, imageUrl: null }, 9)
    s.getState().setQuantity('q', 5, 9)
    const changes = s.getState().reconcile([P('q', { stockQuantity: 2, price: 10, name: 'Q' })])
    assert.equal(changes[0].kind, 'reduced')
    assert.equal(s.getState().items[0].quantity, 2)
    assert.equal(s.getState().reconcile([]).length, 1, 'producto ausente -> se quita')
    assert.equal(s.getState().items.length, 0)
  })

  console.log('formulario de producto')
  await test('la edición NUNCA envía stockQuantity', () => {
    const v = { ...pf.emptyProductForm(), name: 'Barra', price: '1500', stockQuantity: '999', protein: '20' }
    const r = pf.parseUpdateForm(v)
    assert(r.ok)
    assert(!('stockQuantity' in r.data))
    assert.deepEqual(Object.keys(r.data).sort(), ['calories', 'carbs', 'category', 'costPrice', 'description', 'fats', 'name', 'price', 'protein', 'servingSize'])
    const withImg = pf.parseUpdateForm(v, 'https://abc.supabase.co/storage/v1/object/public/product-images/products/a/b.webp')
    assert(withImg.ok && 'imageUrl' in withImg.data && !('stockQuantity' in withImg.data))
    const noImg = pf.parseUpdateForm(v)
    assert(noImg.ok && !('imageUrl' in noImg.data), 'sin cambio de imagen no se envía imageUrl')
  })
  await test('errores por campo en español y decimales con coma', () => {
    const bad = pf.parseCreateForm({ ...pf.emptyProductForm(), name: '  ', price: '-3', protein: 'abc', stockQuantity: '1,5' })
    assert(!bad.ok)
    assert.equal(bad.errors.name, 'El nombre es obligatorio.')
    assert.equal(bad.errors.price, 'El precio no puede ser negativo.')
    assert.equal(bad.errors.protein, 'Las proteínas debe ser un número.')
    assert.equal(bad.errors.stockQuantity, 'El stock debe ser un entero.')
    const good = pf.parseCreateForm({ ...pf.emptyProductForm(), name: ' Barra ', price: '1.500,50', protein: '12,5', stockQuantity: '24', servingSize: '  ' })
    assert(good.ok)
    assert.deepEqual([good.data.name, good.data.price, good.data.protein, good.data.stockQuantity, good.data.servingSize, good.data.calories, good.data.imageUrl], ['Barra', 1500.5, 12.5, 24, null, null, null])
  })

  console.log('venta al personal')
  const SP = (id: string, price: number, costPrice: number | null) => ({ id, price, costPrice })
  const cartOf = (...l: Array<[string, number, number]>) => l.map(([productId, quantity, price]) => ({ productId, quantity, name: productId, price, imageUrl: null }))
  await test('total del carrito en modo personal calculado con costos', () => {
    const items = cartOf(['a', 2, 2200], ['b', 1, 3100])
    const prods = [SP('a', 2200, 1400), SP('b', 3100, 1900.5)]
    assert.equal(cl.cartTotal(sg.staffCartItems(items, prods)), 4700.5)
    assert.equal(cl.cartTotal(items), 7500, 'el carrito guardado conserva los precios de venta')
    assert.equal(sg.unitPriceFor('staff', prods[0]), 1400)
    assert.equal(sg.unitPriceFor('regular', prods[0]), 2200)
  })
  await test('producto sin costo: no se puede vender y al cambiar de modo se detecta el ítem a quitar', () => {
    const prods = [SP('a', 2200, 1400), SP('b', 3100, null)]
    assert.equal(sg.unitPriceFor('staff', prods[1]), null)
    const items = cartOf(['a', 1, 2200], ['b', 2, 3100], ['gone', 1, 100])
    assert.deepEqual(sg.itemsWithoutCost(items, prods).map((i) => i.productId), ['b', 'gone'])
    assert.deepEqual(sg.removeItems(items, ['b', 'gone']).map((i) => i.productId), ['a'])
  })
  const member = { id: '20000000-0000-4000-8000-000000000001', fullName: 'Marcos', isActive: true, createdAt: '2026-01-01T00:00:00Z' }
  await test('registerSale en modo personal lleva saleType staff y staffMemberId, sin paymentMethod', async () => {
    const calls: Record<string, unknown>[] = []
    const s = sf.createSaleSession({ registerSale: async (input) => { calls.push(input as Record<string, unknown>); return { ok: true, data: { saleGroupId: input.saleGroupId, total: 10 } } }, newId: () => 'g1' })
    const o = await s.submit([{ productId: 'a', quantity: 1 }], { staffMemberId: member.id })
    assert.equal(o.kind, 'success')
    assert.equal(calls[0].saleType, 'staff')
    assert.equal(calls[0].staffMemberId, member.id)
    assert(!('paymentMethod' in calls[0]), 'no lleva paymentMethod')
    assert(!('unitPrice' in calls[0]) && !('costPrice' in calls[0]), 'ni precios ni costos del cliente')
    await s.submit([{ productId: 'a', quantity: 1 }], 'cash')
    assert.equal(calls[1].saleType, 'regular')
    assert.equal(calls[1].paymentMethod, 'cash')
  })
  await test('errores COST_NOT_SET y STAFF_NOT_FOUND se traducen', async () => {
    const mk = (code: 'COST_NOT_SET' | 'STAFF_NOT_FOUND', productId?: string) => sf.createSaleSession({ registerSale: async () => ({ ok: false, error: { code, message: 'm', productId } }), newId: () => 'x' })
    const c = await mk('COST_NOT_SET', 'a').submit([{ productId: 'a', quantity: 1 }], { staffMemberId: member.id })
    assert.deepEqual([c.kind, c.kind === 'cost_not_set' && c.productId], ['cost_not_set', 'a'])
    assert.equal((await mk('STAFF_NOT_FOUND').submit([{ productId: 'a', quantity: 1 }], { staffMemberId: member.id })).kind, 'staff_not_found')
  })
  await test('tras una venta al personal exitosa el modo vuelve a Venta', () => {
    let state = sg.modeReducer(sg.INITIAL_MODE, { type: 'select', staff: member })
    assert.deepEqual([state.mode, state.staff?.id], ['staff', member.id])
    state = sg.modeReducer(state, { type: 'clear_staff' })
    assert.deepEqual([state.mode, state.staff], ['staff', null], 'empleado inexistente: sigue en personal, sin empleado')
    state = sg.modeReducer(sg.modeReducer(state, { type: 'select', staff: member }), { type: 'sale_done' })
    assert.deepEqual(state, sg.INITIAL_MODE)
    assert.equal(sg.modeReducer(sg.INITIAL_MODE, { type: 'clear_staff' }).mode, 'regular')
  })
  await test('margen de un producto', () => {
    assert.deepEqual(sg.productMargin(2200, 1400), { amount: 800, percent: 36.4 })
    assert.deepEqual(sg.productMargin(1000, 1200), { amount: -200, percent: -20 })
    assert.equal(sg.productMargin(1000, null), null)
  })
  await test('saldo resultante de una liquidación (incluye saldo a favor)', () => {
    assert.deepEqual(sg.settlementPreview(5000, 2000), { resulting: 3000, exceeds: false })
    assert.deepEqual(sg.settlementPreview(5000, 5000), { resulting: 0, exceeds: false })
    assert.deepEqual(sg.settlementPreview(1000, 1500.5), { resulting: -500.5, exceeds: true })
    assert.deepEqual([sg.balanceInfo(-400).tone, sg.balanceInfo(0).tone, sg.balanceInfo(10).tone], ['credit', 'zero', 'owes'])
  })
  await test('formulario de producto: costo opcional', () => {
    const base = { ...pf.emptyProductForm(), name: 'X', price: '1000', stockQuantity: '1' }
    const none = pf.parseCreateForm(base)
    assert(none.ok && none.data.costPrice === null)
    const withCost = pf.parseCreateForm({ ...base, costPrice: '650,5' })
    assert(withCost.ok && withCost.data.costPrice === 650.5)
    assert.equal(pf.parseCreateForm({ ...base, costPrice: 'abc' }).ok, false)
    assert.equal(pf.parseCreateForm({ ...base, costPrice: '-5' }).ok, false)
    const upd = pf.parseUpdateForm({ ...base, costPrice: '' })
    assert(upd.ok && upd.data.costPrice === null)
  })

  console.log('formato, fechas, imágenes, agrupación')
  await test('formato es-AR', () => {
    assert.equal(fm.formatCurrency(1500).replace(/\s/g, ' '), '$ 1.500')
    assert.equal(fm.formatCurrency(1500.5).replace(/\s/g, ' '), '$ 1.500,50')
    assert.equal(fm.parseDecimalInput('1.500'), 1500)
    assert.equal(fm.parseDecimalInput('12,5'), 12.5)
    assert.equal(fm.parseDecimalInput('12.5'), 12.5)
    assert.equal(fm.parseDecimalInput(''), null)
    assert(Number.isNaN(fm.parseDecimalInput('doce')!))
    assert.equal(fm.formatSignedInt(-3), '−3')
  })
  await test('rangos de fecha ISO inclusivos con offset de Argentina', async () => {
    assert.deepEqual(dt.toIsoRange('2026-03-01', '2026-03-31'), { from: '2026-03-01T00:00:00.000-03:00', to: '2026-03-31T23:59:59.999-03:00' })
    assert.deepEqual(dt.toIsoRange('basura', undefined), {})
    assert.equal(dt.isDateOnly('2026-02-30'), false)
    const { dateRangeSchema } = await import('../src/lib/validation')
    assert(dateRangeSchema.safeParse(dt.toIsoRange('2026-03-01', '2026-03-31')).success, 'lo acepta el backend')
  })
  await test('imágenes: rechaza no-imagen y > 5 MB; reduce a 800 px', () => {
    assert(im.validateImageFile({ type: 'application/pdf', size: 10 }))
    assert(im.validateImageFile({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 })?.includes('5 MB'))
    assert.equal(im.validateImageFile({ type: 'image/jpeg', size: 5 * 1024 * 1024 }), null)
    assert.deepEqual(im.fitWithin(4032, 3024), { width: 800, height: 600 })
    assert.deepEqual(im.fitWithin(3024, 4032), { width: 600, height: 800 })
    assert.deepEqual(im.fitWithin(500, 300), { width: 500, height: 300 }, 'no agranda')
  })
  await test('ventas agrupadas por cobro', () => {
    const line = (id: string, g: string, total: number, at: string) => ({ id, saleGroupId: g, productId: id, productName: id, quantity: 1, unitPrice: total, totalPrice: total, saleType: 'regular' as const, paymentMethod: 'qr' as const, staffMemberId: null, staffMemberName: null, soldAt: at })
    const groups = groupSales([line('1', 'g1', 100, '2026-01-02T10:00:00Z'), line('2', 'g1', 50.5, '2026-01-02T10:00:00Z'), line('3', 'g2', 70, '2026-01-03T10:00:00Z')])
    assert.deepEqual(groups.map((g) => [g.saleGroupId, g.lines.length, g.total]), [['g2', 1, 70], ['g1', 2, 150.5]])
  })

  console.log(`\n${passed} pruebas OK`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
