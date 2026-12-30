/**
 * Comprobaciones de las piezas puras (validación, mapeo de errores, mappers, rutas de Storage).
 *   npx tsx scripts/check-units.ts
 */
import assert from 'node:assert/strict'

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co'

async function main() {
  const v = await import('../src/lib/validation')
  const { fromDbError } = await import('../src/lib/errors')
  const m = await import('../src/lib/mappers')
  const s = await import('../src/lib/storage')

  // --- validación
  const base = { name: ' Barra ', description: '', category: 'bars', price: 19.99, costPrice: 12.5, stockQuantity: 5, imageUrl: null, servingSize: null, calories: null, protein: 20.5, carbs: null, fats: null }
  const ok = v.productInputSchema.safeParse(base)
  assert(ok.success && ok.data.name === 'Barra' && ok.data.description === null)
  for (const bad of [{ price: -1 }, { price: 1.234 }, { stockQuantity: -1 }, { stockQuantity: 1.5 }, { category: 'x' }, { protein: 1.25 }, { name: '  ' }, { price: Number.NaN }]) {
    assert(!v.productInputSchema.safeParse({ ...base, ...bad }).success, JSON.stringify(bad))
  }
  for (const bad of [{ costPrice: -1 }, { costPrice: 1.234 }, { costPrice: undefined }, { costPrice: '5' }]) {
    assert(!v.productInputSchema.safeParse({ ...base, ...bad }).success, 'costPrice ' + JSON.stringify(bad))
  }
  assert(v.productInputSchema.safeParse({ ...base, costPrice: null }).success && v.productInputSchema.safeParse({ ...base, costPrice: 0 }).success)
  assert(v.productUpdateSchema.safeParse({ costPrice: 7 }).success && v.productUpdateSchema.safeParse({ costPrice: null }).success)
  assert(v.productUpdateSchema.safeParse({ price: 10 }).success)
  assert(v.productUpdateSchema.safeParse({}).success)
  assert(!v.productUpdateSchema.safeParse({ stockQuantity: 5 }).success, 'update rechaza stockQuantity')
  assert(!v.productUpdateSchema.safeParse({ price: 10, foo: 1 }).success)
  assert(!v.adjustStockSchema.safeParse({ delta: 0, reason: 'restock' }).success)
  assert(!v.adjustStockSchema.safeParse({ delta: -3, reason: 'restock' }).success)
  assert(!v.adjustStockSchema.safeParse({ delta: 3, reason: 'loss' }).success)
  assert(!v.adjustStockSchema.safeParse({ delta: 3, reason: 'initial' }).success)
  assert(v.adjustStockSchema.safeParse({ delta: -3, reason: 'adjustment', note: 'conteo' }).success)
  const id = crypto.randomUUID()
  const R = { saleGroupId: id, saleType: 'regular', paymentMethod: 'transfer' }
  const it = [{ productId: id, quantity: 2 }]
  assert(v.registerSaleSchema.safeParse({ ...R, items: it }).success)
  assert(!v.registerSaleSchema.safeParse({ ...R, items: [] }).success)
  assert(!v.registerSaleSchema.safeParse({ ...R, items: [{ productId: id, quantity: 0 }] }).success)
  assert(!v.registerSaleSchema.safeParse({ ...R, items: [{ productId: id, quantity: 1, price: 1 }] }).success, 'no acepta precio del cliente')
  assert(!v.registerSaleSchema.safeParse({ ...R, saleGroupId: 'x', items: it }).success)
  // unión discriminada por saleType
  const S = { saleGroupId: id, saleType: 'staff', staffMemberId: id, items: it }
  assert(v.registerSaleSchema.safeParse(S).success)
  assert(!v.registerSaleSchema.safeParse({ ...S, staffMemberId: undefined }).success, 'staff exige empleado')
  assert(!v.registerSaleSchema.safeParse({ ...S, staffMemberId: 'x' }).success)
  assert(!v.registerSaleSchema.safeParse({ ...S, paymentMethod: 'cash' }).success, 'staff no lleva medio de pago')
  assert(!v.registerSaleSchema.safeParse({ ...R, items: it, staffMemberId: id }).success, 'regular no lleva empleado')
  assert(!v.registerSaleSchema.safeParse({ saleGroupId: id, saleType: 'regular', items: it }).success, 'regular exige medio de pago')
  for (const paymentMethod of ['qr', 'card']) assert(!v.registerSaleSchema.safeParse({ ...R, paymentMethod, items: it }).success, `ya no se cobra con ${paymentMethod}`)
  assert(!v.registerSaleSchema.safeParse({ saleGroupId: id, paymentMethod: 'transfer', items: it }).success, 'sin saleType')
  assert(!v.registerSaleSchema.safeParse({ ...S, saleType: 'otro' }).success)
  assert(!v.registerSaleSchema.safeParse({ ...S, items: [{ productId: id, quantity: 1, costPrice: 1 }] }).success, 'no acepta costo del cliente')
  // empleados, liquidaciones y filtros
  assert.equal(v.staffMemberInputSchema.parse({ fullName: '  Ana Pérez ' }).fullName, 'Ana Pérez')
  for (const bad of [{ fullName: '  ' }, { fullName: 'x'.repeat(121) }, {}, { fullName: 'A', isActive: true }]) assert(!v.staffMemberInputSchema.safeParse(bad).success, JSON.stringify(bad))
  assert(v.staffSettlementInputSchema.safeParse({ staffMemberId: id, amount: 1500.5 }).success)
  assert(v.staffSettlementInputSchema.safeParse({ staffMemberId: id, amount: 10, note: 'descuento de sueldo' }).success)
  for (const bad of [{ amount: 0 }, { amount: -5 }, { amount: 1.234 }, { amount: Number.NaN }, { staffMemberId: 'x' }, { note: 'x'.repeat(501) }, { foo: 1 }]) {
    assert(!v.staffSettlementInputSchema.safeParse({ staffMemberId: id, amount: 10, ...bad }).success, JSON.stringify(bad))
  }
  assert(v.salesFilterSchema.safeParse({ saleType: 'staff', staffMemberId: id, from: '2026-01-01T00:00:00Z' }).success)
  assert(v.salesFilterSchema.safeParse(undefined).success)
  assert(!v.salesFilterSchema.safeParse({ saleType: 'otro' }).success)
  assert(!v.salesFilterSchema.safeParse({ staffMemberId: 'x' }).success)
  assert(v.staffSettlementsFilterSchema.safeParse({ staffMemberId: id, to: '2026-02-01T00:00:00-03:00' }).success)
  assert(!v.staffSettlementsFilterSchema.safeParse({ from: 'ayer' }).success)
  assert(v.closeCashSchema.safeParse({ countedCash: 0 }).success)
  assert(!v.openCashSchema.safeParse({ openingCash: -5 }).success)
  assert(v.openCashSchema.safeParse({ openingCash: 5, staffMemberId: id }).success)
  assert(!v.closeCashSchema.safeParse({ countedCash: 5, staffMemberId: 'x' }).success)
  assert(v.dateRangeSchema.safeParse({ from: '2026-01-01T00:00:00Z', to: '2026-02-01T00:00:00-03:00' }).success)
  assert(!v.dateRangeSchema.safeParse({ from: 'ayer' }).success)

  // --- mapeo de errores de la base
  const stock = fromDbError({ code: 'P0001', message: 'INSUFFICIENT_STOCK', details: JSON.stringify({ code: 'INSUFFICIENT_STOCK', message: 'x', product_id: id, product_name: 'Whey', available_stock: 2 }) }, 't')
  assert(!stock.ok && stock.error.code === 'INSUFFICIENT_STOCK' && stock.error.productId === id && stock.error.availableStock === 2)
  assert.match(stock.error.message, /quedan 2/)
  const zero = fromDbError({ code: 'P0001', message: 'INSUFFICIENT_STOCK', details: JSON.stringify({ product_id: id, product_name: 'Whey', available_stock: 0 }) }, 't')
  assert.match((zero as { error: { message: string } }).error.message, /No hay stock/)
  assert.equal(fromDbError({ code: 'P0001', message: 'NO_OPEN_CASH_SESSION', details: JSON.stringify({ message: 'No hay una caja abierta.' }) }, 't').error.message, 'No hay una caja abierta.')
  const cost = fromDbError({ code: 'P0001', message: 'COST_NOT_SET', details: JSON.stringify({ message: 'El producto "Whey" no tiene costo cargado.', product_id: id, product_name: 'Whey' }) }, 't')
  assert(!cost.ok && cost.error.code === 'COST_NOT_SET' && cost.error.productId === id && /costo/.test(cost.error.message))
  const staffErr = fromDbError({ code: 'P0001', message: 'STAFF_NOT_FOUND', details: JSON.stringify({ message: 'El empleado no existe o está inactivo.' }) }, 't')
  assert(!staffErr.ok && staffErr.error.code === 'STAFF_NOT_FOUND' && staffErr.error.message === 'El empleado no existe o está inactivo.')
  const staffNoDetail = fromDbError({ code: 'P0001', message: 'STAFF_NOT_FOUND' }, 't')
  assert.equal(staffNoDetail.error.code, 'STAFF_NOT_FOUND')
  assert.match(staffNoDetail.error.message, /empleado/)
  assert.equal(fromDbError({ code: '42501', message: 'permission denied' }, 't').error.code, 'UNAUTHORIZED')
  assert.equal(fromDbError({ code: '23514', message: 'check' }, 't').error.code, 'VALIDATION')
  const silence = console.error
  console.error = () => {}
  assert.equal(fromDbError({ code: 'XX000', message: 'boom' }, 't').error.code, 'UNKNOWN')
  assert.equal(fromDbError({ message: 'INSUFFICIENT_STOCK_FAKE' }, 't').error.code, 'UNKNOWN')
  console.error = silence

  // --- mappers
  const p = m.mapProduct({ id, name: 'A', description: null, category: 'bars', price: 10.5, cost_price: 6.25, stock_quantity: 3, image_url: null, serving_size: null, calories: null, protein: 20.5, carbs: null, fats: null, is_active: true, created_at: '2026-11-15T22:05:40.123456+00:00' })
  assert.deepEqual(p, { id, name: 'A', description: null, category: 'bars', price: 10.5, costPrice: 6.25, stockQuantity: 3, imageUrl: null, servingSize: null, calories: null, protein: 20.5, carbs: null, fats: null, isActive: true, createdAt: '2026-11-15T22:05:40.123Z' })
  const sum = m.mapCashSummary({ sales_count: 2, totals_by_method: { cash: 10, qr: 0, transfer: '5.50', card: 0 }, total: 15.5, expected_cash: 1010, staff_sales_count: 3, staff_total: '420.75' })
  assert.deepEqual(sum, { salesCount: 2, totalsByMethod: { cash: 10, qr: 0, transfer: 5.5, card: 0 }, total: 15.5, expectedCash: 1010, staffSalesCount: 3, staffTotal: 420.75 })
  assert.throws(() => m.mapCashSummary({ nope: 1 }))
  const close = m.mapCloseResult({ session: { id, status: 'closed', opened_at: '2026-11-15T10:00:00+00:00', opening_cash: 100, closed_at: '2026-11-15T12:00:00+00:00', expected_cash: 110, counted_cash: 100, difference: -10, notes: null, opened_by: id, closed_by: id, opened_by_name: 'Ana', closed_by_name: null }, summary: { sales_count: 0, totals_by_method: { cash: 0, qr: 0, transfer: 0, card: 0 }, total: 0, expected_cash: 100, staff_sales_count: 0, staff_total: 0 } })
  assert.equal(close.session.difference, -10)
  assert.deepEqual([close.session.openedByName, close.session.closedByName], ['Ana', null])
  // ventas: línea regular y línea al personal
  const grp = (g: { sale_type: string; payment_method: string | null; staff_member_id: string | null; staff_members: { full_name: string } | null }) => ({ id, sale_group_id: id, product_id: id, quantity: 1, unit_price: '8.50', total_price: '8.50', sold_at: '2026-11-15T22:05:40+00:00', products: { name: 'A' }, sale_groups: g })
  const reg = m.mapSaleLine(grp({ sale_type: 'regular', payment_method: 'qr', staff_member_id: null, staff_members: null }))
  assert.deepEqual([reg.saleType, reg.paymentMethod, reg.staffMemberId, reg.staffMemberName, reg.unitPrice], ['regular', 'qr', null, null, 8.5])
  const stf = m.mapSaleLine(grp({ sale_type: 'staff', payment_method: null, staff_member_id: id, staff_members: { full_name: 'Ana' } }))
  assert.deepEqual([stf.saleType, stf.paymentMethod, stf.staffMemberId, stf.staffMemberName], ['staff', null, id, 'Ana'])
  assert.match(m.SALE_LINE_SELECT, /sale_groups!inner\(sale_type, payment_method, staff_member_id, staff_members\(full_name\)\)/)
  assert.match(m.PRODUCT_COLUMNS, /cost_price/)
  assert.equal(m.mapProduct({ id, name: 'A', description: null, category: 'bars', price: 1, cost_price: null, stock_quantity: 0, image_url: null, serving_size: null, calories: null, protein: null, carbs: null, fats: null, is_active: true, created_at: '2026-11-15T22:05:40+00:00' }).costPrice, null)
  // personal
  const member = { id, full_name: 'Ana Pérez', is_active: false, created_at: '2026-11-15T22:05:40.5+00:00' }
  assert.deepEqual(m.mapStaffMember(member), { id, fullName: 'Ana Pérez', isActive: false, createdAt: '2026-11-15T22:05:40.500Z' })
  const accs = m.mapStaffAccounts([{ ...member, consumed: '1200.50', settled: 200, balance: '1000.50' }])
  assert.deepEqual(accs, [{ staffMember: { id, fullName: 'Ana Pérez', isActive: false, createdAt: '2026-11-15T22:05:40.500Z' }, consumed: 1200.5, settled: 200, balance: 1000.5 }])
  assert.deepEqual(m.mapStaffAccounts([]), [])
  assert.throws(() => m.mapStaffAccounts([{ id }]))
  const setl = { id, staff_member_id: id, staff_member_name: 'Ana Pérez', amount: '300.00', note: null, created_at: '2026-11-15T22:05:40+00:00' }
  assert.deepEqual(m.mapStaffSettlementJson(setl), { id, staffMemberId: id, staffMemberName: 'Ana Pérez', amount: 300, note: null, createdAt: '2026-11-15T22:05:40.000Z' })
  assert.deepEqual(m.mapStaffSettlement({ id, staff_member_id: id, amount: '75.25', note: 'x', created_at: '2026-11-15T22:05:40+00:00', staff_members: { full_name: 'Ana' } }),
    { id, staffMemberId: id, staffMemberName: 'Ana', amount: 75.25, note: 'x', createdAt: '2026-11-15T22:05:40.000Z' })
  assert.throws(() => m.mapStaffSettlementJson({ id }))
  assert.deepEqual(m.mapSaleResult({ sale_group_id: id, sale_type: 'staff', payment_method: null, total: '42.5', lines: [] }), { saleGroupId: id, total: 42.5 })
  assert.deepEqual(m.mapSaleResult({ sale_group_id: id, total: 75, lines: [] }), { saleGroupId: id, total: 75 })

  // --- rutas de Storage
  const path = s.newProductImagePath(id)
  const url = s.productImagePublicUrl(path)
  assert.equal(s.parseProductImagePath(url), path)
  assert.equal(s.parseProductImagePath('https://evil.com/storage/v1/object/public/product-images/' + path), null)
  assert.equal(s.parseProductImagePath('https://abc.supabase.co/storage/v1/object/public/otro/' + path), null)
  assert.equal(s.parseProductImagePath('https://abc.supabase.co/storage/v1/object/public/product-images/products/x/y.webp'), null)
  assert.equal(s.parseProductImagePath('no es url'), null)

  console.log('check-units: OK')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
