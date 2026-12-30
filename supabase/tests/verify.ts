/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Verificación de la migración contra un Postgres real (con Supabase simulado).
 * Ejecutar con supabase/tests/run.sh. Cubre los 10 puntos de "Verificación antes de entregar".
 *
 * Conexión por variables PG* (PGHOST, PGPORT, PGUSER=kiosk_owner, PGDATABASE).
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Pool, type PoolClient } from 'pg'

const pool = new Pool({ max: 60 })

type Who = { sub: string; appRole?: string | null; pgRole?: string; userMetaRole?: string }
const ADMIN: Who = { sub: randomUUID(), appRole: 'admin' }
const KIOSK_A: Who = { sub: randomUUID(), appRole: 'kiosk' }
const KIOSK_B: Who = { sub: randomUUID(), appRole: 'kiosk' }
const NOROLE: Who = { sub: randomUUID(), appRole: null }
const ANON: Who = { sub: '', pgRole: 'anon' }
const SERVICE: Who = { sub: '', pgRole: 'service_role' }

type AppErr = { code: string; productId?: string; availableStock?: number; pgCode?: string; message?: string }
type Res<T = any> = { ok: true; rows: T[]; rowCount: number } | { ok: false; err: AppErr }

async function begin(c: PoolClient, who: Who) {
  await c.query('begin')
  await c.query(`set local role ${who.pgRole ?? 'authenticated'}`)
  const claims: any = { role: who.pgRole ?? 'authenticated' }
  if (who.sub) claims.sub = who.sub
  if (who.appRole) claims.app_metadata = { role: who.appRole }
  if (who.userMetaRole) claims.user_metadata = { role: who.userMetaRole }
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
}

function toErr(e: any): AppErr {
  let d: any = {}
  try {
    d = e.detail ? JSON.parse(e.detail) : {}
  } catch {
    /* no JSON */
  }
  return {
    code: d.code ?? e.code,
    productId: d.product_id,
    availableStock: d.available_stock,
    pgCode: e.code,
    message: e.message,
  }
}

/** Ejecuta una consulta como `who` en su propia transacción (commit si ok, rollback si falla). */
async function q<T = any>(who: Who, sql: string, params: any[] = []): Promise<Res<T>> {
  const c = await pool.connect()
  try {
    await begin(c, who)
    const r = await c.query(sql, params)
    await c.query('commit')
    return { ok: true, rows: r.rows, rowCount: r.rowCount ?? 0 }
  } catch (e) {
    await c.query('rollback').catch(() => {})
    return { ok: false, err: toErr(e) }
  } finally {
    c.release()
  }
}

async function owner<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  return (await pool.query(sql, params)).rows
}

const sale = (who: Who, id: string, method: string, items: { product_id: string; quantity: any }[]) =>
  q(who, "select public.register_sale($1, 'regular', $2, null, $3::jsonb) as r", [id, method, JSON.stringify(items)])
const staffSale = (who: Who, id: string, staffId: string | null, items: { product_id: string; quantity: any }[]) =>
  q(who, "select public.register_sale($1, 'staff', null, $2, $3::jsonb) as r", [id, staffId, JSON.stringify(items)])
const mkStaff = async (name: string, active = true) => {
  const r = await q(ADMIN, 'insert into public.staff_members (full_name, is_active) values ($1, $2) returning id', [name, active])
  assert(r.ok, `alta de empleado falló: ${JSON.stringify(r)}`)
  return r.rows[0].id as string
}
const settle = (who: Who, staffId: string, amount: number, note: string | null = null) =>
  q(who, 'select public.register_staff_settlement($1, $2, $3) as r', [staffId, amount, note])
const accounts = (who: Who) => q(who, 'select public.staff_accounts() as r')
const openCash = (who: Who, amount: number) => q(who, 'select * from public.open_cash_session($1)', [amount])
const closeCash = (who: Who, counted: number, notes: string | null = null) =>
  q(who, 'select public.close_cash_session($1, $2) as r', [counted, notes])
const summary = (who: Who, id: string | null = null) => q(who, 'select public.cash_session_summary($1) as r', [id])
const mkProduct = async (name: string, price: number, stock: number, extra: { active?: boolean; cost?: number | null } = {}) => {
  const r = await q(ADMIN, 'select * from public.create_product($1, $2, $3, $4, p_cost_price => $5)', [name, 'bars', price, stock, extra.cost ?? null])
  assert(r.ok, `create_product falló: ${JSON.stringify(r)}`)
  const id = r.rows[0].id as string
  if (extra.active === false) await q(ADMIN, 'update public.products set is_active = false where id = $1', [id])
  return id
}
const stockOf = async (id: string) => Number((await owner('select stock_quantity from public.products where id = $1', [id]))[0].stock_quantity)
const closeOpenIfAny = async () => {
  const r = await owner("select id from public.cash_sessions where status = 'open'")
  if (r.length) assert((await closeCash(ADMIN, 0)).ok)
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const results: { name: string; ok: boolean; err?: string }[] = []
async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`PASS  ${name}`)
  } catch (e: any) {
    results.push({ name, ok: false, err: e?.message ?? String(e) })
    console.log(`FAIL  ${name}\n      ${String(e?.message ?? e).split('\n').join('\n      ')}`)
  }
}

async function main() {
  const P = await mkProduct('Barra base', 100, 10)

  // ---------------------------------------------------------------- 5
  await test('5. Vender sin caja abierta -> NO_OPEN_CASH_SESSION y no toca stock', async () => {
    const r = await sale(KIOSK_A, randomUUID(), 'cash', [{ product_id: P, quantity: 1 }])
    assert(!r.ok && r.err.code === 'NO_OPEN_CASH_SESSION', JSON.stringify(r))
    assert.equal(await stockOf(P), 10)
    assert.equal((await owner('select count(*)::int n from public.sale_groups'))[0].n, 0)
  })

  // ---------------------------------------------------------------- 6
  await test('6. Abrir una segunda caja -> CASH_SESSION_ALREADY_OPEN (secuencial y concurrente)', async () => {
    const [a, b] = await Promise.all([openCash(KIOSK_A, 500), openCash(KIOSK_B, 700)])
    const oks = [a, b].filter((x) => x.ok).length
    assert.equal(oks, 1, 'exactamente una apertura concurrente debe prosperar')
    const failed = [a, b].find((x) => !x.ok) as any
    assert.equal(failed.err.code, 'CASH_SESSION_ALREADY_OPEN')
    const again = await openCash(ADMIN, 100)
    assert(!again.ok && again.err.code === 'CASH_SESSION_ALREADY_OPEN')
    assert.equal((await owner("select count(*)::int n from public.cash_sessions where status='open'"))[0].n, 1)
    // cerrar y dejar lista una caja limpia para los demás tests
    assert((await closeCash(ADMIN, 500)).ok)
    assert((await openCash(KIOSK_A, 1000)).ok)
  })

  // ---------------------------------------------------------------- 1
  await test('1. Concurrencia por la última unidad: una sola venta prospera', async () => {
    for (let i = 0; i < 15; i++) {
      const p = await mkProduct(`Última ${i}`, 50, 1)
      const [a, b] = await Promise.all([
        sale(KIOSK_A, randomUUID(), 'cash', [{ product_id: p, quantity: 1 }]),
        sale(KIOSK_B, randomUUID(), 'qr', [{ product_id: p, quantity: 1 }]),
      ])
      assert.equal([a, b].filter((x) => x.ok).length, 1, `iteración ${i}: ${JSON.stringify([a, b])}`)
      const bad = [a, b].find((x) => !x.ok) as any
      assert.equal(bad.err.code, 'INSUFFICIENT_STOCK')
      assert.equal(bad.err.availableStock, 0)
      assert.equal(bad.err.productId, p)
      assert.equal(await stockOf(p), 0)
    }
    // 12 clientes por 5 unidades
    const p = await mkProduct('Cinco', 10, 5)
    const rs = await Promise.all(
      Array.from({ length: 12 }, (_, i) => sale(i % 2 ? KIOSK_A : KIOSK_B, randomUUID(), 'card', [{ product_id: p, quantity: 1 }])),
    )
    assert.equal(rs.filter((x) => x.ok).length, 5)
    assert.equal(await stockOf(p), 0)
    // carritos cruzados (orden inverso) no producen deadlock
    const x = await mkProduct('X', 10, 50)
    const y = await mkProduct('Y', 10, 50)
    const cross = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        sale(KIOSK_A, randomUUID(), 'cash', i % 2 ? [{ product_id: x, quantity: 1 }, { product_id: y, quantity: 1 }] : [{ product_id: y, quantity: 1 }, { product_id: x, quantity: 1 }]),
      ),
    )
    assert(cross.every((r) => r.ok), JSON.stringify(cross.find((r) => !r.ok)))
    assert.equal(await stockOf(x), 30)
  })

  // ---------------------------------------------------------------- 2
  await test('2. Mismo sale_group_id repetido (secuencial y concurrente) no descuenta dos veces', async () => {
    const p = await mkProduct('Idem', 25, 10)
    const id = randomUUID()
    const r1: any = await sale(KIOSK_A, id, 'cash', [{ product_id: p, quantity: 3 }])
    const r2: any = await sale(KIOSK_A, id, 'cash', [{ product_id: p, quantity: 3 }])
    assert(r1.ok && r2.ok)
    assert.equal(r1.rows[0].r.replayed, false)
    assert.equal(r2.rows[0].r.replayed, true)
    assert.equal(r1.rows[0].r.sale_group_id, r2.rows[0].r.sale_group_id)
    assert.equal(Number(r2.rows[0].r.total), 75)
    assert.equal(await stockOf(p), 7)
    // concurrente
    const id2 = randomUUID()
    const rs = await Promise.all(Array.from({ length: 6 }, () => sale(KIOSK_A, id2, 'cash', [{ product_id: p, quantity: 2 }])))
    assert(rs.every((r) => r.ok), JSON.stringify(rs))
    assert.equal(rs.filter((r: any) => r.rows[0].r.replayed === false).length, 1)
    assert.equal(await stockOf(p), 5)
    const n = await owner("select count(*)::int n from public.stock_movements where sale_group_id = $1", [id2])
    assert.equal(n[0].n, 1)
    // replay tras el cierre de la caja sigue devolviendo el resultado (no re-vende)
  })

  // ---------------------------------------------------------------- 3
  await test('3. Carrito con ítem sin stock no registra nada (ni cabecera, ni líneas, ni stock)', async () => {
    const ok = await mkProduct('Con stock', 10, 10)
    const sin = await mkProduct('Sin stock', 10, 1)
    const id = randomUUID()
    const r = await sale(KIOSK_A, id, 'cash', [
      { product_id: ok, quantity: 2 },
      { product_id: sin, quantity: 2 },
    ])
    assert(!r.ok && r.err.code === 'INSUFFICIENT_STOCK')
    assert.equal(r.err.productId, sin)
    assert.equal(r.err.availableStock, 1)
    assert.equal(await stockOf(ok), 10)
    assert.equal(await stockOf(sin), 1)
    assert.equal((await owner('select count(*)::int n from public.sale_groups where id=$1', [id]))[0].n, 0)
    assert.equal((await owner('select count(*)::int n from public.sales where sale_group_id=$1', [id]))[0].n, 0)
    assert.equal((await owner('select count(*)::int n from public.stock_movements where sale_group_id=$1', [id]))[0].n, 0)
  })

  await test('3b. Validaciones de register_sale (inactivo, inexistente, cantidades, medio de pago, duplicados)', async () => {
    const act = await mkProduct('Activo', 10, 10)
    const inact = await mkProduct('Archivado', 10, 10, { active: false })
    const code = async (items: any[], method = 'cash', id = randomUUID()) => {
      const r = await sale(KIOSK_A, id, method, items)
      return r.ok ? 'OK' : r.err.code
    }
    assert.equal(await code([{ product_id: inact, quantity: 1 }]), 'PRODUCT_NOT_FOUND')
    assert.equal(await code([{ product_id: randomUUID(), quantity: 1 }]), 'PRODUCT_NOT_FOUND')
    assert.equal(await code([{ product_id: act, quantity: 0 }]), 'VALIDATION')
    assert.equal(await code([{ product_id: act, quantity: -1 }]), 'VALIDATION')
    assert.equal(await code([{ product_id: act, quantity: 1.5 }]), 'VALIDATION')
    assert.equal(await code([{ product_id: act, quantity: '2' }]), 'VALIDATION')
    assert.equal(await code([{ product_id: 'no-uuid', quantity: 1 }]), 'VALIDATION')
    assert.equal(await code([]), 'VALIDATION')
    assert.equal(await code([{ product_id: act, quantity: 1 }], 'bitcoin'), 'VALIDATION')
    assert.equal(await code([{ product_id: act, quantity: 1 }], 'cash', null as any), 'VALIDATION')
    assert.equal(await stockOf(act), 10)
    // líneas repetidas se suman
    const r: any = await sale(KIOSK_A, randomUUID(), 'cash', [
      { product_id: act, quantity: 2 },
      { product_id: act, quantity: 3 },
    ])
    assert(r.ok)
    assert.equal(r.rows[0].r.lines.length, 1)
    assert.equal(r.rows[0].r.lines[0].quantity, 5)
    assert.equal(await stockOf(act), 5)
    // el precio sale de la base, no del cliente: un campo unit_price extra se ignora
    const r2: any = await sale(KIOSK_A, randomUUID(), 'cash', [{ product_id: act, quantity: 1, unit_price: 0.01 } as any])
    assert(r2.ok)
    assert.equal(Number(r2.rows[0].r.total), 10)
    // el precio al momento de la venta queda congelado aunque luego cambie
    await q(ADMIN, 'update public.products set price = 99 where id = $1', [act])
    const hist = await owner('select unit_price from public.sales where sale_group_id = $1', [r2.rows[0].r.sale_group_id])
    assert.equal(Number(hist[0].unit_price), 10)
  })

  // ---------------------------------------------------------------- 7
  await test('7. Resumen coincide con la suma manual; expected_cash solo cuenta efectivo; cierre guarda valores', async () => {
    await closeOpenIfAny()
    const o: any = await openCash(KIOSK_A, 1000)
    assert(o.ok)
    const sid = o.rows[0].id
    const p1 = await mkProduct('P1', 150.5, 100)
    const p2 = await mkProduct('P2', 20.25, 100)
    const plan: [string, { product_id: string; quantity: number }[], number][] = [
      ['cash', [{ product_id: p1, quantity: 2 }], 301],
      ['cash', [{ product_id: p2, quantity: 4 }], 81],
      ['qr', [{ product_id: p1, quantity: 1 }, { product_id: p2, quantity: 1 }], 170.75],
      ['transfer', [{ product_id: p2, quantity: 10 }], 202.5],
      ['card', [{ product_id: p1, quantity: 3 }], 451.5],
      ['card', [{ product_id: p2, quantity: 1 }], 20.25],
    ]
    for (const [m, items, total] of plan) {
      const r: any = await sale(KIOSK_B, randomUUID(), m, items)
      assert(r.ok)
      assert.equal(Number(r.rows[0].r.total), total)
    }
    const manual = { cash: 382, qr: 170.75, transfer: 202.5, card: 471.75 }
    const s: any = await summary(KIOSK_A)
    assert(s.ok)
    const sm = s.rows[0].r
    assert.equal(sm.sales_count, 6)
    for (const k of Object.keys(manual) as (keyof typeof manual)[]) assert.equal(Number(sm.totals_by_method[k]), manual[k], k)
    assert.equal(Number(sm.total), 1227)
    assert.equal(Number(sm.expected_cash), 1382) // 1000 + 382, sin QR/transfer/tarjeta
    // contra consulta independiente sobre las tablas
    const db = await owner(
      `select g.payment_method, sum(s.total_price)::float8 t from public.sales s join public.sale_groups g on g.id = s.sale_group_id
       where g.cash_session_id = $1 group by 1`,
      [sid],
    )
    for (const row of db) assert.equal(row.t, (manual as any)[row.payment_method])
    // cierre con faltante de 12.50
    const c: any = await closeCash(KIOSK_A, 1369.5, 'faltó cambio')
    assert(c.ok)
    const closed = c.rows[0].r.session
    assert.equal(closed.status, 'closed')
    assert.equal(Number(closed.expected_cash), 1382)
    assert.equal(Number(closed.counted_cash), 1369.5)
    assert.equal(Number(closed.difference), -12.5)
    assert.equal(closed.notes, 'faltó cambio')
    assert.equal(Number(c.rows[0].r.summary.total), 1227)
    // el admin ve el resumen histórico; el kiosk no
    const sa: any = await summary(ADMIN, sid)
    assert(sa.ok && Number(sa.rows[0].r.expected_cash) === 1382)
    const sk = await summary(KIOSK_A, sid)
    assert(!sk.ok && sk.err.code === 'UNAUTHORIZED')
    const none = await summary(KIOSK_A)
    assert(!none.ok && none.err.code === 'NO_OPEN_CASH_SESSION')
    // cerrar sin caja abierta
    const c2 = await closeCash(KIOSK_A, 0)
    assert(!c2.ok && c2.err.code === 'NO_OPEN_CASH_SESSION')
    // vender con caja cerrada
    const r = await sale(KIOSK_A, randomUUID(), 'cash', [{ product_id: p1, quantity: 1 }])
    assert(!r.ok && r.err.code === 'NO_OPEN_CASH_SESSION')
    // una caja abierta sin ventas: resumen en cero
    assert((await openCash(KIOSK_A, 250)).ok)
    const z: any = await summary(KIOSK_A)
    assert.equal(z.rows[0].r.sales_count, 0)
    assert.equal(Number(z.rows[0].r.expected_cash), 250)
    // validaciones de apertura/cierre
    assert.equal((await closeCash(KIOSK_A, -1) as any).err.code, 'VALIDATION')
    assert.equal((await closeCash(KIOSK_A, 1.234) as any).err.code, 'VALIDATION')
  })

  // ---------------------------------------------------------------- 10
  await test('10a. Venta en curso + cierre: el cierre espera y la venta queda dentro del resumen', async () => {
    await closeOpenIfAny()
    assert((await openCash(KIOSK_A, 100)).ok)
    const p = await mkProduct('Carrera A', 40, 10)
    const a = await pool.connect()
    const b = await pool.connect()
    try {
      await begin(a, KIOSK_A)
      const sid = randomUUID()
      await a.query("select public.register_sale($1,'regular',$2,null,$3::jsonb)", [sid, 'cash', JSON.stringify([{ product_id: p, quantity: 2 }])])
      await begin(b, KIOSK_B)
      let settled = false
      const closing = b.query('select public.close_cash_session($1, null) as r', [180]).then((r) => {
        settled = true
        return r
      })
      await sleep(400)
      assert.equal(settled, false, 'el cierre debía esperar a la venta en curso')
      await a.query('commit')
      const r = await closing
      await b.query('commit')
      const res = r.rows[0].r
      assert.equal(res.summary.sales_count, 1)
      assert.equal(Number(res.session.expected_cash), 180)
      assert.equal(Number(res.session.difference), 0)
    } finally {
      a.release()
      b.release()
    }
  })

  await test('10b. Cierre en curso + venta: la venta es rechazada y no toca stock', async () => {
    assert((await openCash(KIOSK_A, 100)).ok)
    const p = await mkProduct('Carrera B', 40, 10)
    const a = await pool.connect()
    const b = await pool.connect()
    try {
      await begin(b, KIOSK_B)
      await b.query('select public.close_cash_session($1, null)', [100])
      await begin(a, KIOSK_A)
      let settled = false
      const selling = a
        .query("select public.register_sale($1,'regular',$2,null,$3::jsonb)", [randomUUID(), 'cash', JSON.stringify([{ product_id: p, quantity: 2 }])])
        .then(
          () => ({ ok: true as const }),
          (e) => ({ ok: false as const, e: toErr(e) }),
        )
        .then((x) => {
          settled = true
          return x
        })
      await sleep(400)
      assert.equal(settled, false, 'la venta debía esperar al cierre')
      await b.query('commit')
      const r = await selling
      await a.query('rollback')
      assert(!r.ok && r.e.code === 'NO_OPEN_CASH_SESSION', JSON.stringify(r))
      assert.equal(await stockOf(p), 10)
    } finally {
      a.release()
      b.release()
    }
  })

  await test('10c. Estrés: ventas concurrentes con el cierre; todo lo aceptado queda dentro del resumen', async () => {
    for (let round = 0; round < 8; round++) {
      await closeOpenIfAny()
      const o: any = await openCash(KIOSK_A, 100)
      assert(o.ok)
      const sid = o.rows[0].id
      const p = await mkProduct(`Estrés ${round}`, 10, 1000)
      const jobs: Promise<any>[] = []
      for (let i = 0; i < 30; i++) {
        jobs.push((async () => { await sleep(Math.random() * 30); return { kind: 'sale', r: await sale(KIOSK_B, randomUUID(), 'cash', [{ product_id: p, quantity: 1 }]) } })())
        if (i === 15) jobs.push((async () => { await sleep(Math.random() * 30); return { kind: 'close', r: await closeCash(KIOSK_A, 0) } })())
      }
      const out = await Promise.all(jobs)
      const closeRes = out.find((x) => x.kind === 'close').r
      assert(closeRes.ok, JSON.stringify(closeRes))
      const okSales = out.filter((x) => x.kind === 'sale' && x.r.ok)
      const rejected = out.filter((x) => x.kind === 'sale' && !x.r.ok)
      assert(rejected.every((x) => x.r.err.code === 'NO_OPEN_CASH_SESSION'), JSON.stringify(rejected.find((x) => x.r.err.code !== 'NO_OPEN_CASH_SESSION')))
      const sess = closeRes.rows[0].r.session
      assert.equal(closeRes.rows[0].r.summary.sales_count, okSales.length)
      assert.equal(Number(sess.expected_cash), 100 + okSales.length * 10)
      const inDb = await owner('select count(*)::int n, coalesce(sum(total),0)::float8 t from public.sale_groups where cash_session_id = $1', [sid])
      assert.equal(inDb[0].n, okSales.length, 'ninguna venta aceptada puede quedar fuera de la caja')
      assert.equal(await stockOf(p), 1000 - okSales.length, 'el stock solo bajó por ventas aceptadas')
      const late = await owner(
        `select count(*)::int n from public.sale_groups g join public.cash_sessions c on c.id = g.cash_session_id
         where c.id = $1 and g.sold_at > c.closed_at`,
        [sid],
      )
      assert.equal(late[0].n, 0)
    }
  })

  // ---------------------------------------------------------------- 4
  await test('4. Permisos: kiosk no lee sales/sale_groups/stock_movements, no edita products, no sube a Storage', async () => {
    await closeOpenIfAny()
    assert((await openCash(KIOSK_A, 0)).ok)
    const p = await mkProduct('Permisos', 10, 10)
    const hidden = await mkProduct('Oculto', 10, 10, { active: false })
    assert((await sale(KIOSK_A, randomUUID(), 'cash', [{ product_id: p, quantity: 1 }])).ok)
    // datos existen (admin los ve)
    for (const t of ['sales', 'sale_groups', 'stock_movements']) {
      const adm: any = await q(ADMIN, `select count(*)::int n from public.${t}`)
      assert(adm.rows[0].n > 0, `admin debería ver ${t}`)
      const k: any = await q(KIOSK_A, `select count(*)::int n from public.${t}`)
      assert.equal(k.rows[0].n, 0, `kiosk no debe leer ${t}`)
    }
    // productos: kiosk solo activos
    const kp: any = await q(KIOSK_A, 'select id from public.products')
    assert(kp.rows.some((r: any) => r.id === p) && !kp.rows.some((r: any) => r.id === hidden))
    const ap: any = await q(ADMIN, 'select id from public.products')
    assert(ap.rows.some((r: any) => r.id === hidden))
    // kiosk no edita products: 0 filas afectadas, el precio no cambia
    const u: any = await q(KIOSK_A, 'update public.products set price = 1 where id = $1', [p])
    assert.equal(u.rowCount, 0)
    assert.equal(Number((await owner('select price from public.products where id=$1', [p]))[0].price), 10)
    // ni insertar ni borrar
    const ins = await q(KIOSK_A, "insert into public.products (name, category, price) values ('x','bars',1)")
    assert(!ins.ok, 'kiosk no inserta productos')
    const del = await q(ADMIN, 'delete from public.products where id = $1', [p])
    assert(!del.ok && del.err.pgCode === '42501', 'nadie borra productos')
    // escrituras directas en las demás tablas
    for (const [who, label] of [[KIOSK_A, 'kiosk'], [ADMIN, 'admin']] as const) {
      for (const sql of [
        "insert into public.cash_sessions (status, opened_by, opening_cash) values ('open', gen_random_uuid(), 0)",
        'update public.cash_sessions set notes = $1',
        'insert into public.sale_groups (id, cash_session_id, payment_method, total, sold_by) select gen_random_uuid(), id, $1, 1, gen_random_uuid() from public.cash_sessions limit 1',
        'update public.sales set quantity = 99 where $1::text is not null',
        'insert into public.stock_movements (product_id, delta, resulting_stock, reason, created_by) select id, 1, 1, $1, gen_random_uuid() from public.products limit 1',
      ]) {
        const r = await q(who, sql, sql.includes('$1') ? ['x'] : [])
        assert(!r.ok && r.err.pgCode === '42501', `${label} no debe poder: ${sql} -> ${JSON.stringify(r)}`)
      }
    }
    // kiosk ve solo la caja abierta; admin todas
    const kc: any = await q(KIOSK_A, 'select status from public.cash_sessions')
    assert(kc.rows.length === 1 && kc.rows[0].status === 'open')
    const ac: any = await q(ADMIN, 'select count(*)::int n from public.cash_sessions')
    assert(ac.rows[0].n > 1)
    // funciones de administración
    const f1 = await q(KIOSK_A, "select * from public.adjust_stock($1, 5, 'restock', null)", [p])
    assert(!f1.ok && f1.err.code === 'UNAUTHORIZED')
    const f2 = await q(KIOSK_A, "select * from public.create_product('x','bars',1,0)")
    assert(!f2.ok && f2.err.code === 'UNAUTHORIZED')
    // sin rol / rol en user_metadata (no vale) / anon / service_role
    const sinRol = await sale(NOROLE, randomUUID(), 'cash', [{ product_id: p, quantity: 1 }])
    assert(!sinRol.ok && sinRol.err.code === 'UNAUTHORIZED')
    const fake = await q({ sub: randomUUID(), appRole: null, userMetaRole: 'admin' }, "select * from public.adjust_stock($1, 5, 'restock', null)", [p])
    assert(!fake.ok && fake.err.code === 'UNAUTHORIZED', 'user_metadata.role no otorga permisos')
    const an = await q(ANON, "select public.register_sale($1,'regular',$2,null,$3::jsonb)", [randomUUID(), 'cash', '[]'])
    assert(!an.ok && an.err.pgCode === '42501', 'anon no ejecuta register_sale')
    const anRead = await q(ANON, 'select * from public.products')
    assert(!anRead.ok && anRead.err.pgCode === '42501', 'anon no lee products')
    const sv = await q(SERVICE, "select public.register_sale($1,'regular',$2,null,$3::jsonb)", [randomUUID(), 'cash', '[]'])
    assert(!sv.ok && sv.err.pgCode === '42501', 'service_role no ejecuta funciones de venta')
    const priv: any = await owner(
      `select has_function_privilege('public', 'public.register_sale(uuid,text,text,uuid,jsonb)', 'execute') a,
              has_function_privilege('anon', 'public.register_sale(uuid,text,text,uuid,jsonb)', 'execute') b,
              has_function_privilege('authenticated', 'public.register_sale(uuid,text,text,uuid,jsonb)', 'execute') c`,
    )
    assert.deepEqual(priv[0], { a: false, b: false, c: true })

    // Storage (políticas sobre storage.objects simulado)
    const bucket = (await owner("select public, file_size_limit::int8::text l, allowed_mime_types m from storage.buckets where id='product-images'"))[0]
    assert.equal(bucket.public, true)
    assert.equal(bucket.l, '5242880')
    assert.deepEqual(bucket.m, ['image/jpeg', 'image/png', 'image/webp'])
    const path = `products/${p}/${randomUUID()}.webp`
    const up = (who: Who, name: string, b = 'product-images') => q(who, 'insert into storage.objects (bucket_id, name) values ($1, $2)', [b, name])
    assert(!(await up(KIOSK_A, path)).ok, 'kiosk no sube')
    assert(!(await up(ANON, path)).ok, 'anon no sube')
    assert((await up(ADMIN, path)).ok, 'admin sube')
    assert(!(await up(ADMIN, 'products/x/y.webp')).ok, 'ruta fuera de convención')
    const kd: any = await q(KIOSK_A, 'delete from storage.objects where name = $1', [path])
    assert.equal(kd.rowCount ?? 0, 0, 'kiosk no borra')
    const ku: any = await q(KIOSK_A, "update storage.objects set name = name where name = $1", [path])
    assert.equal(ku.rowCount ?? 0, 0, 'kiosk no reemplaza')
    const ad: any = await q(ADMIN, 'delete from storage.objects where name = $1', [path])
    assert.equal(ad.rowCount, 1, 'admin borra')
  })

  // ---------------------------------------------------------------- 9
  await test('9. UPDATE directo de stock_quantity rechazado (admin, kiosk, service_role) e INSERT con stock', async () => {
    const p = await mkProduct('Blindado', 10, 5)
    const a = await q(ADMIN, 'update public.products set stock_quantity = 999 where id = $1', [p])
    assert(!a.ok && a.err.pgCode === '42501', JSON.stringify(a))
    const b = await q(ADMIN, 'update public.products set stock_quantity = stock_quantity where id = $1', [p])
    assert(!b.ok, 'ni siquiera un SET al mismo valor (privilegio por columna)')
    const k = await q(KIOSK_A, 'update public.products set stock_quantity = 999 where id = $1', [p])
    assert(!k.ok && k.err.pgCode === '42501')
    // service_role: bypassa RLS y tiene UPDATE de tabla por defecto en Supabase -> lo frena el trigger
    const s = await q(SERVICE, 'update public.products set stock_quantity = 999 where id = $1', [p])
    assert(!s.ok && s.err.pgCode === '42501', JSON.stringify(s))
    assert(/solo puede modificarse/.test(s.err.message ?? ''), 'lo rechazó el trigger')
    const ins = await q(ADMIN, "insert into public.products (name, category, price, stock_quantity) values ('x','bars',1,50)")
    assert(!ins.ok && ins.err.pgCode === '42501')
    const ins2 = await q(SERVICE, "insert into public.products (name, category, price, stock_quantity) values ('x','bars',1,50)")
    assert(!ins2.ok && ins2.err.pgCode === '42501')
    // editar otras columnas sí se puede y no toca el stock
    const ok = await q(ADMIN, "update public.products set name = 'Blindado 2', price = 12 where id = $1", [p])
    assert(ok.ok && ok.rowCount === 1)
    assert.equal(await stockOf(p), 5)
    // las funciones sí
    const f: any = await q(ADMIN, "select * from public.adjust_stock($1, 7, 'restock', 'lote 1')", [p])
    assert(f.ok && f.rows[0].stock_quantity === 12)
    assert.equal(await stockOf(p), 12)
    // updated_at se mantiene por trigger
    const ts = (await owner('select updated_at > created_at as u from public.products where id = $1', [p]))[0]
    assert.equal(ts.u, true)
  })

  await test('extra. adjust_stock / create_product / movimientos solo-inserción', async () => {
    const p = await mkProduct('Mov', 10, 4)
    const mv = await owner('select delta, resulting_stock, reason from public.stock_movements where product_id=$1 order by created_at', [p])
    assert.deepEqual(mv, [{ delta: 4, resulting_stock: 4, reason: 'initial' }])
    const z = await mkProduct('Cero', 10, 0)
    assert.equal((await owner('select count(*)::int n from public.stock_movements where product_id=$1', [z]))[0].n, 0, 'stock 0 no genera movimiento')
    const neg: any = await q(ADMIN, "select * from public.adjust_stock($1, -5, 'loss', null)", [p])
    assert(!neg.ok && neg.err.code === 'INSUFFICIENT_STOCK' && neg.err.availableStock === 4 && neg.err.productId === p)
    assert.equal(await stockOf(p), 4)
    const loss: any = await q(ADMIN, "select * from public.adjust_stock($1, -1, 'loss', 'vencida')", [p])
    assert(loss.ok && loss.rows[0].stock_quantity === 3)
    const adj: any = await q(ADMIN, "select * from public.adjust_stock($1, 2, 'adjustment', 'conteo')", [p])
    assert(adj.ok && adj.rows[0].stock_quantity === 5)
    for (const [d, r] of [[0, 'restock'], [5, 'initial'], [5, 'sale'], [-1, 'restock'], [1, 'loss'], [1.5, 'restock']] as const) {
      const x = await q(ADMIN, 'select * from public.adjust_stock($1, $2, $3, null)', [p, d, r])
      assert(!x.ok && (x.err.code === 'VALIDATION' || x.err.pgCode === '22P02'), `${d}/${r}: ${JSON.stringify(x)}`)
    }
    const nf = await q(ADMIN, "select * from public.adjust_stock($1, 1, 'restock', null)", [randomUUID()])
    assert(!nf.ok && nf.err.code === 'PRODUCT_NOT_FOUND')
    for (const who of [ADMIN, SERVICE]) {
      const u = await q(who, 'update public.stock_movements set note = $1', ['x'])
      assert(!u.ok, 'no UPDATE en movimientos')
      const d = await q(who, 'delete from public.stock_movements')
      assert(!d.ok, 'no DELETE en movimientos')
    }
    const tr = await owner('select 1').then(() => pool.query('truncate public.stock_movements').then(() => 'ok', (e) => e.code))
    assert.equal(tr, '42501', 'ni el dueño puede truncar movimientos')
    const upOwner = await pool.query('update public.stock_movements set note = $1', ['x']).then(() => 'ok', (e) => e.code)
    assert.equal(upOwner, '42501', 'ni el dueño puede actualizar movimientos')
    // alta con validaciones
    for (const args of [['', 'bars', 1, 0], ['n', 'otra', 1, 0], ['n', 'bars', -1, 0], ['n', 'bars', 1.234, 0], ['n', 'bars', 1, -1]] as const) {
      const x = await q(ADMIN, 'select * from public.create_product($1,$2,$3,$4)', [...args])
      assert(!x.ok && x.err.code === 'VALIDATION', JSON.stringify([args, x]))
    }
    const full: any = await q(ADMIN, "select * from public.create_product('Whey', 'supplements', 59999.99, 3, 'desc', null, '30 g', 120, 24.5, 3, 1.5)")
    assert(full.ok && full.rows[0].protein === '24.5')
  })


  // ---------------------------------------------------------------- personal 1
  await test('P1. Venta al personal: usa el costo, deja payment_method nulo, descuenta stock y registra movimiento', async () => {
    await closeOpenIfAny()
    const o: any = await openCash(KIOSK_A, 500)
    assert(o.ok)
    const prod = await mkProduct('Barra personal', 100, 10, { cost: 60 })
    const free = await mkProduct('Agua costo cero', 50, 5, { cost: 0 })
    const ana = await mkStaff('Ana Pérez')
    const id = randomUUID()
    const r: any = await staffSale(KIOSK_B, id, ana, [{ product_id: prod, quantity: 3 }, { product_id: free, quantity: 2 }])
    assert(r.ok, JSON.stringify(r))
    const res = r.rows[0].r
    assert.equal(Number(res.total), 180, 'total a costo (3 x 60 + 2 x 0), no a precio de venta')
    assert.equal(res.sale_type, 'staff')
    assert.equal(res.payment_method, null)
    assert.equal(res.staff_member_id, ana)
    assert.equal(res.staff_member_name, 'Ana Pérez')
    assert.deepEqual(res.lines.map((x: any) => [x.product_name, Number(x.unit_price), Number(x.total_price)]).sort(), [['Agua costo cero', 0, 0], ['Barra personal', 60, 180]])
    const g = (await owner('select * from public.sale_groups where id = $1', [id]))[0]
    assert.equal(g.sale_type, 'staff')
    assert.equal(g.payment_method, null)
    assert.equal(g.staff_member_id, ana)
    assert.equal(g.cash_session_id, o.rows[0].id, 'queda asociada a la caja abierta')
    assert.equal(Number(g.total), 180)
    assert.equal(await stockOf(prod), 7)
    assert.equal(await stockOf(free), 3)
    const mv = await owner("select delta, resulting_stock, reason, created_by from public.stock_movements where sale_group_id = $1 and product_id = $2", [id, prod])
    assert.equal(mv.length, 1)
    assert.deepEqual([mv[0].delta, mv[0].resulting_stock, mv[0].reason, mv[0].created_by], [-3, 7, 'sale', KIOSK_B.sub])
    // el admin también puede registrar ventas al personal
    assert((await staffSale(ADMIN, randomUUID(), ana, [{ product_id: prod, quantity: 1 }])).ok)
    // una venta común del mismo producto sigue usando el precio de venta
    const rg: any = await sale(KIOSK_A, randomUUID(), 'cash', [{ product_id: prod, quantity: 1 }])
    assert(rg.ok && Number(rg.rows[0].r.total) === 100 && rg.rows[0].r.sale_type === 'regular')
    assert.equal(await stockOf(prod), 5)
  })

  // ---------------------------------------------------------------- personal 2
  await test('P2. Producto sin costo: COST_NOT_SET con product_id y no se registra nada', async () => {
    await closeOpenIfAny()
    assert((await openCash(KIOSK_A, 0)).ok)
    const withCost = await mkProduct('Con costo', 100, 10, { cost: 40 })
    const noCost = await mkProduct('Sin costo', 100, 10)
    const ana = await mkStaff('Beto Gómez')
    const id = randomUUID()
    const r: any = await staffSale(KIOSK_A, id, ana, [{ product_id: withCost, quantity: 2 }, { product_id: noCost, quantity: 1 }])
    assert(!r.ok && r.err.code === 'COST_NOT_SET' && r.err.productId === noCost, JSON.stringify(r))
    assert.equal((await owner('select count(*)::int n from public.sale_groups where id = $1', [id]))[0].n, 0)
    assert.equal((await owner('select count(*)::int n from public.sales where sale_group_id = $1', [id]))[0].n, 0)
    assert.equal((await owner('select count(*)::int n from public.stock_movements where sale_group_id = $1', [id]))[0].n, 0)
    assert.equal(await stockOf(withCost), 10)
    assert.equal(await stockOf(noCost), 10)
    // el mismo producto sí se vende como venta común
    assert((await sale(KIOSK_A, randomUUID(), 'qr', [{ product_id: noCost, quantity: 1 }])).ok)
  })

  // ---------------------------------------------------------------- personal 3
  await test('P3. Empleado inexistente o inactivo: STAFF_NOT_FOUND; formas inválidas: VALIDATION', async () => {
    await closeOpenIfAny()
    assert((await openCash(KIOSK_A, 0)).ok)
    const p = await mkProduct('Para empleados', 100, 10, { cost: 40 })
    const inactive = await mkStaff('Inactivo Pérez', false)
    const active = await mkStaff('Activo Pérez')
    const items = [{ product_id: p, quantity: 1 }]
    for (const [label, sid] of [['inexistente', randomUUID()], ['inactivo', inactive]] as const) {
      const id = randomUUID()
      const r: any = await staffSale(KIOSK_A, id, sid, items)
      assert(!r.ok && r.err.code === 'STAFF_NOT_FOUND', `${label}: ${JSON.stringify(r)}`)
      assert.equal((await owner('select count(*)::int n from public.sale_groups where id = $1', [id]))[0].n, 0)
    }
    // desactivado después de haber vendido: ya no puede recibir ventas
    assert((await staffSale(KIOSK_A, randomUUID(), active, items)).ok)
    assert((await q(ADMIN, 'update public.staff_members set is_active = false where id = $1', [active])).ok)
    const r2: any = await staffSale(KIOSK_A, randomUUID(), active, items)
    assert(!r2.ok && r2.err.code === 'STAFF_NOT_FOUND')
    assert.equal(await stockOf(p), 9, 'solo la primera venta descontó')
    // formas inválidas
    const V = async (sql: string, params: any[]) => {
      const r: any = await q(KIOSK_A, sql, params)
      assert(!r.ok && r.err.code === 'VALIDATION', `${sql} -> ${JSON.stringify(r)}`)
    }
    const js = JSON.stringify(items)
    await V("select public.register_sale($1, 'staff', null, null, $2::jsonb)", [randomUUID(), js])
    await V("select public.register_sale($1, 'staff', 'cash', $2, $3::jsonb)", [randomUUID(), inactive, js])
    await V("select public.register_sale($1, 'regular', 'cash', $2, $3::jsonb)", [randomUUID(), inactive, js])
    await V("select public.register_sale($1, 'regular', null, null, $2::jsonb)", [randomUUID(), js])
    await V("select public.register_sale($1, 'otro', 'cash', null, $2::jsonb)", [randomUUID(), js])
    await V("select public.register_sale($1, null, 'cash', null, $2::jsonb)", [randomUUID(), js])
    assert.equal(await stockOf(p), 9)
  })

  // ---------------------------------------------------------------- personal 4
  await test('P4. Resumen de caja: las ventas al personal no entran en total, medios ni efectivo esperado; sí en staff_total', async () => {
    await closeOpenIfAny()
    const o: any = await openCash(KIOSK_A, 1000)
    assert(o.ok)
    const sid = o.rows[0].id
    const p = await mkProduct('Resumen personal', 100, 50, { cost: 30.5 })
    const st = await mkStaff('Carla Díaz')
    assert((await sale(KIOSK_B, randomUUID(), 'cash', [{ product_id: p, quantity: 2 }])).ok) // 200 efectivo
    assert((await sale(KIOSK_B, randomUUID(), 'qr', [{ product_id: p, quantity: 1 }])).ok) // 100 qr
    const before: any = await summary(KIOSK_A)
    assert((await staffSale(KIOSK_B, randomUUID(), st, [{ product_id: p, quantity: 4 }])).ok) // 122
    assert((await staffSale(KIOSK_A, randomUUID(), st, [{ product_id: p, quantity: 1 }])).ok) // 30.5
    const s: any = await summary(KIOSK_A)
    const sm = s.rows[0].r
    assert.equal(sm.sales_count, 2)
    assert.equal(Number(sm.total), 300)
    assert.deepEqual(Object.fromEntries(Object.entries(sm.totals_by_method).map(([k, v]) => [k, Number(v)])), { cash: 200, qr: 100, transfer: 0, card: 0 })
    assert.equal(Number(sm.expected_cash), 1200)
    assert.equal(sm.staff_sales_count, 2)
    assert.equal(Number(sm.staff_total), 152.5)
    // los valores "comunes" son idénticos a los de antes de las ventas al personal
    for (const k of ['sales_count', 'total', 'expected_cash']) assert.equal(Number(sm[k]), Number(before.rows[0].r[k]), k)
    assert.equal(before.rows[0].r.staff_sales_count, 0)
    // una liquidación no mueve la caja
    assert((await settle(ADMIN, st, 100)).ok)
    const s2: any = await summary(ADMIN, sid)
    assert.equal(Number(s2.rows[0].r.expected_cash), 1200)
    // cierre: expected_cash solo con efectivo de ventas regulares
    const c: any = await closeCash(KIOSK_A, 1200)
    assert(c.ok)
    assert.equal(Number(c.rows[0].r.session.expected_cash), 1200)
    assert.equal(Number(c.rows[0].r.session.difference), 0)
    assert.equal(Number(c.rows[0].r.summary.total), 300)
    assert.equal(Number(c.rows[0].r.summary.staff_total), 152.5)
    // sesión sin ventas: campos de personal en cero
    assert((await openCash(KIOSK_A, 250)).ok)
    const z: any = await summary(KIOSK_A)
    assert.equal(z.rows[0].r.staff_sales_count, 0)
    assert.equal(Number(z.rows[0].r.staff_total), 0)
    assert.equal(Number(z.rows[0].r.expected_cash), 250)
  })

  // ---------------------------------------------------------------- personal 5
  await test('P5. Saldos: consumed - settled coincide tras varias ventas y liquidaciones (incluye inactivos)', async () => {
    await closeOpenIfAny()
    assert((await openCash(KIOSK_A, 0)).ok)
    const p1 = await mkProduct('Saldo 1', 100, 100, { cost: 12.5 })
    const p2 = await mkProduct('Saldo 2', 100, 100, { cost: 33.33 })
    const x = await mkStaff('Xavier Saldo')
    const y = await mkStaff('Yolanda Saldo')
    const z = await mkStaff('Zoe Sin Consumo')
    assert((await staffSale(KIOSK_A, randomUUID(), x, [{ product_id: p1, quantity: 3 }])).ok) // 37.5
    assert((await staffSale(KIOSK_B, randomUUID(), x, [{ product_id: p2, quantity: 2 }, { product_id: p1, quantity: 1 }])).ok) // 79.16
    assert((await staffSale(KIOSK_A, randomUUID(), y, [{ product_id: p2, quantity: 1 }])).ok) // 33.33
    const s1: any = await settle(ADMIN, x, 50, 'descuento de sueldo')
    assert(s1.ok)
    assert.equal(s1.rows[0].r.staff_member_name, 'Xavier Saldo')
    assert.equal(Number(s1.rows[0].r.amount), 50)
    assert.equal(s1.rows[0].r.note, 'descuento de sueldo')
    assert((await settle(ADMIN, x, 30.25)).ok)
    // Yolanda se desactiva: conserva historial y saldo, y se puede liquidar
    assert((await q(ADMIN, 'update public.staff_members set is_active = false where id = $1', [y])).ok)
    assert((await settle(ADMIN, y, 3.33)).ok)
    const a: any = await accounts(ADMIN)
    assert(a.ok)
    const by = Object.fromEntries(a.rows[0].r.map((r: any) => [r.id, r]))
    const num = (r: any) => [Number(r.consumed), Number(r.settled), Number(r.balance)]
    assert.deepEqual(num(by[x]), [116.66, 80.25, 36.41])
    assert.deepEqual(num(by[y]), [33.33, 3.33, 30])
    assert.deepEqual(num(by[z]), [0, 0, 0])
    assert.equal(by[y].is_active, false)
    assert.equal(by[x].full_name, 'Xavier Saldo')
    // contra consulta independiente sobre las tablas, para todos los empleados
    const db = await owner(
      `select m.id,
              coalesce((select sum(total) from public.sale_groups g where g.staff_member_id = m.id and g.sale_type = 'staff'), 0)::float8 c,
              coalesce((select sum(amount) from public.staff_settlements t where t.staff_member_id = m.id), 0)::float8 s
       from public.staff_members m`,
    )
    assert.equal(db.length, a.rows[0].r.length, 'una fila por empleado, activo o no')
    for (const row of db) {
      const r = by[row.id]
      assert.equal(Number(r.consumed), row.c)
      assert.equal(Number(r.settled), row.s)
      assert.equal(Math.round(Number(r.balance) * 100), Math.round((row.c - row.s) * 100))
    }
    // validaciones de la liquidación
    const bad = async (id: string | null, amount: any, code: string) => {
      const r: any = await settle(ADMIN, id as string, amount)
      assert(!r.ok && r.err.code === code, `${id} ${amount}: ${JSON.stringify(r)}`)
    }
    await bad(x, 0, 'VALIDATION')
    await bad(x, -5, 'VALIDATION')
    await bad(x, 1.234, 'VALIDATION')
    await bad(x, null, 'VALIDATION')
    await bad(x, 100000000, 'VALIDATION')
    await bad(null, 10, 'VALIDATION')
    await bad(randomUUID(), 10, 'STAFF_NOT_FOUND')
    const longNote: any = await settle(ADMIN, x, 1, 'x'.repeat(501))
    assert(!longNote.ok && longNote.err.code === 'VALIDATION')
    assert.equal((await owner('select count(*)::int n from public.staff_settlements where staff_member_id = $1', [x]))[0].n, 2, 'las inválidas no registran nada')
  })

  // ---------------------------------------------------------------- personal 6
  await test('P6. Permisos del personal: kiosk no lee liquidaciones ni ejecuta funciones de admin ni ve inactivos', async () => {
    const act = await mkStaff('Visible Kiosk')
    const ina = await mkStaff('Oculto Kiosk', false)
    // staff_settlements: admin la ve, kiosk no
    const sa: any = await q(ADMIN, 'select count(*)::int n from public.staff_settlements')
    assert(sa.rows[0].n > 0, 'admin ve liquidaciones')
    const sk: any = await q(KIOSK_A, 'select count(*)::int n from public.staff_settlements')
    assert.equal(sk.rows[0].n, 0, 'kiosk no lee staff_settlements')
    // funciones de admin
    const acc = await accounts(KIOSK_A)
    assert(!acc.ok && acc.err.code === 'UNAUTHORIZED', 'kiosk no ejecuta staff_accounts')
    const st = await settle(KIOSK_A, act, 10)
    assert(!st.ok && st.err.code === 'UNAUTHORIZED', 'kiosk no registra liquidaciones')
    assert.equal((await settle(NOROLE, act, 10) as any).err.code, 'UNAUTHORIZED')
    assert.equal((await accounts(NOROLE) as any).err.code, 'UNAUTHORIZED')
    assert.equal((await settle({ sub: randomUUID(), appRole: null, userMetaRole: 'admin' }, act, 10) as any).err.code, 'UNAUTHORIZED', 'user_metadata no otorga permisos')
    assert.equal((await q(ANON, 'select public.staff_accounts()') as any).err.pgCode, '42501')
    assert.equal((await q(SERVICE, 'select public.staff_accounts()') as any).err.pgCode, '42501')
    assert.equal((await q(ANON, 'select public.register_staff_settlement($1, 1, null)', [act]) as any).err.pgCode, '42501')
    assert.equal((await q(SERVICE, 'select public.register_staff_settlement($1, 1, null)', [act]) as any).err.pgCode, '42501')
    const priv: any = await owner(
      `select has_function_privilege('anon', 'public.staff_accounts()', 'execute') a,
              has_function_privilege('authenticated', 'public.staff_accounts()', 'execute') b,
              has_function_privilege('public', 'public.register_staff_settlement(uuid,numeric,text)', 'execute') c,
              has_function_privilege('authenticated', 'public.register_staff_settlement(uuid,numeric,text)', 'execute') d`,
    )
    assert.deepEqual(priv[0], { a: false, b: true, c: false, d: true })
    // empleados: kiosk solo activos, admin todos
    const kv: any = await q(KIOSK_A, 'select id from public.staff_members')
    assert(kv.rows.some((r: any) => r.id === act) && !kv.rows.some((r: any) => r.id === ina), 'kiosk ve solo activos')
    const av: any = await q(ADMIN, 'select id from public.staff_members')
    assert(av.rows.some((r: any) => r.id === act) && av.rows.some((r: any) => r.id === ina), 'admin ve todos')
    assert((await q(ANON, 'select * from public.staff_members') as any).err.pgCode === '42501')
    // escrituras sobre staff_members: solo admin; nadie borra
    assert(!(await q(KIOSK_A, "insert into public.staff_members (full_name) values ('Intruso')")).ok, 'kiosk no da de alta')
    const ku: any = await q(KIOSK_A, "update public.staff_members set full_name = 'X' where id = $1", [act])
    assert.equal(ku.rowCount, 0, 'kiosk no edita')
    assert((await q(ADMIN, "update public.staff_members set full_name = 'Visible Kiosk' where id = $1", [act])).ok)
    assert((await q(ADMIN, 'delete from public.staff_members where id = $1', [act]) as any).err.pgCode === '42501', 'nadie borra empleados')
    assert(!(await q(ADMIN, "insert into public.staff_members (full_name) values ('   ')")).ok, 'nombre vacío rechazado')
    // staff_settlements: sin escrituras directas ni modificaciones, para nadie
    for (const [who, label] of [[KIOSK_A, 'kiosk'], [ADMIN, 'admin'], [SERVICE, 'service_role']] as const) {
      for (const sql of [
        'insert into public.staff_settlements (staff_member_id, amount, created_by) values ($1, 1, gen_random_uuid())',
        'update public.staff_settlements set amount = 1 where $1::text is not null',
        'delete from public.staff_settlements where $1::text is not null',
      ]) {
        // service_role conserva INSERT (como en stock_movements); update/delete/truncate están revocados y con trigger
        if (who === SERVICE && sql.startsWith('insert')) continue
        const r = await q(who, sql, [act])
        assert(!r.ok && r.err.pgCode === '42501', `${label} no debe poder: ${sql} -> ${JSON.stringify(r)}`)
      }
    }
    for (const sql of ['update public.staff_settlements set amount = 1', 'delete from public.staff_settlements', 'truncate public.staff_settlements']) {
      let code = ''
      try { await owner(sql) } catch (e: any) { code = e.code }
      assert.equal(code, '42501', `ni el dueño puede: ${sql}`)
    }
    // sale_groups: kiosk y admin no escriben ventas directas (incluye las del personal)
    for (const who of [KIOSK_A, ADMIN]) {
      const r = await q(who, "insert into public.sale_groups (id, cash_session_id, sale_type, staff_member_id, total, sold_by) select gen_random_uuid(), id, 'staff', $1, 1, gen_random_uuid() from public.cash_sessions limit 1", [act])
      assert(!r.ok && r.err.pgCode === '42501')
    }
    // costo: el kiosk lo lee pero no lo edita; el admin sí
    const pc = await mkProduct('Costo permisos', 100, 1, { cost: 25 })
    const kc: any = await q(KIOSK_A, 'select cost_price from public.products where id = $1', [pc])
    assert.equal(Number(kc.rows[0].cost_price), 25, 'kiosk lee el costo')
    const kcu: any = await q(KIOSK_A, 'update public.products set cost_price = 1 where id = $1', [pc])
    assert.equal(kcu.rowCount, 0)
    assert((await q(ADMIN, 'update public.products set cost_price = 26.5 where id = $1', [pc])).ok)
    assert.equal(Number((await owner('select cost_price from public.products where id = $1', [pc]))[0].cost_price), 26.5)
    assert(!(await q(ADMIN, 'update public.products set cost_price = -1 where id = $1', [pc])).ok, 'costo negativo rechazado')
    assert((await q(ADMIN, 'update public.products set cost_price = null where id = $1', [pc])).ok, 'el costo puede quedar sin cargar')
    // create_product: costo inválido
    const cp: any = await q(ADMIN, 'select * from public.create_product($1, $2, $3, $4, p_cost_price => $5)', ['Costo malo', 'bars', 10, 0, 1.234])
    assert(!cp.ok && cp.err.code === 'VALIDATION')
    // coherencia sale_type / payment_method / staff_member_id (restricción de la tabla)
    const sessionId = (await owner('select id from public.cash_sessions limit 1'))[0].id
    for (const [sale_type, pm, sm] of [['regular', null, null], ['regular', 'cash', act], ['staff', 'cash', act], ['staff', null, null], ['otro', 'cash', null]] as const) {
      let code = ''
      try {
        await owner('insert into public.sale_groups (id, cash_session_id, sale_type, payment_method, staff_member_id, total, sold_by) values ($1, $2, $3, $4, $5, 1, $6)', [randomUUID(), sessionId, sale_type, pm, sm, randomUUID()])
      } catch (e: any) { code = e.code }
      assert.equal(code, '23514', `incoherente ${sale_type}/${pm}/${sm}`)
    }
  })

  // ---------------------------------------------------------------- personal 7
  await test('C1. Empleado que abre y cierra la caja: se guarda con su nombre del momento', async () => {
    await closeOpenIfAny()
    const ana = await mkStaff('Ana Caja')
    const beto = await mkStaff('Beto Caja')
    const baja = await mkStaff('Inactivo Caja', false)
    const open = (who: Who, id: string | null) => q(who, 'select * from public.open_cash_session(p_opening_cash => 100, p_staff_member_id => $1)', [id])
    const close = (who: Who, id: string | null) => q(who, 'select public.close_cash_session(p_counted_cash => 100, p_notes => null, p_staff_member_id => $1) as r', [id])

    for (const id of [baja, randomUUID()]) {
      const r = await open(KIOSK_A, id)
      assert(!r.ok && r.err.code === 'STAFF_NOT_FOUND', JSON.stringify(r))
    }
    assert.equal((await owner("select 1 from public.cash_sessions where status = 'open'")).length, 0, 'un rechazo no abre la caja')

    const o = await open(KIOSK_A, ana)
    assert(o.ok, JSON.stringify(o))
    assert.equal(o.rows[0].opened_by_staff_id, ana)
    assert.equal(o.rows[0].opened_by_name, 'Ana Caja')
    assert.equal(o.rows[0].closed_by_name, null)

    const bad = await close(KIOSK_A, baja)
    assert(!bad.ok && bad.err.code === 'STAFF_NOT_FOUND', JSON.stringify(bad))
    assert.equal((await owner("select 1 from public.cash_sessions where status = 'open'")).length, 1, 'un rechazo no cierra la caja')

    const c = await close(KIOSK_B, beto)
    assert(c.ok, JSON.stringify(c))
    const s = c.rows[0].r.session
    assert.deepEqual([s.opened_by_name, s.closed_by_staff_id, s.closed_by_name], ['Ana Caja', beto, 'Beto Caja'])

    // Renombrar o desactivar después no cambia el historial
    assert((await q(ADMIN, "update public.staff_members set full_name = 'Otra', is_active = false where id = $1", [ana])).ok)
    const h = await q(ADMIN, 'select opened_by_name from public.cash_sessions where id = $1', [s.id])
    assert(h.ok && h.rows[0].opened_by_name === 'Ana Caja')

    // Sin empleado (versión anterior de la app): sigue funcionando
    const old = await openCash(KIOSK_A, 100)
    assert(old.ok && old.rows[0].opened_by_name === null)
    assert((await closeCash(KIOSK_A, 100)).ok)

    for (const who of [NOROLE, ANON, SERVICE]) assert(!(await open(who, beto)).ok, 'sin permiso para abrir')
    const helper = await q(KIOSK_A, 'select app_private.active_staff_name($1)', [beto])
    assert(!helper.ok, 'el helper es privado')
  })

  await test('P7. Idempotencia de la venta al personal con el mismo sale_group_id (secuencial y concurrente)', async () => {
    await closeOpenIfAny()
    assert((await openCash(KIOSK_A, 0)).ok)
    const p = await mkProduct('Idem personal', 100, 20, { cost: 10 })
    const st = await mkStaff('Idem Pérez')
    const id = randomUUID()
    const r1: any = await staffSale(KIOSK_A, id, st, [{ product_id: p, quantity: 3 }])
    const r2: any = await staffSale(KIOSK_A, id, st, [{ product_id: p, quantity: 3 }])
    assert(r1.ok && r2.ok)
    assert.equal(r1.rows[0].r.replayed, false)
    assert.equal(r2.rows[0].r.replayed, true)
    assert.equal(Number(r2.rows[0].r.total), 30)
    assert.equal(r2.rows[0].r.sale_type, 'staff')
    assert.equal(r2.rows[0].r.staff_member_name, 'Idem Pérez')
    assert.equal(await stockOf(p), 17)
    const id2 = randomUUID()
    const rs: any[] = await Promise.all(Array.from({ length: 6 }, () => staffSale(KIOSK_B, id2, st, [{ product_id: p, quantity: 2 }])))
    assert(rs.every((x) => x.ok), JSON.stringify(rs))
    assert.equal(rs.filter((x) => x.rows[0].r.replayed === false).length, 1, 'exactamente una escritura real')
    assert.equal(await stockOf(p), 15)
    assert.equal((await owner('select count(*)::int n from public.sale_groups where id = any($1)', [[id, id2]]))[0].n, 2)
    assert.equal((await owner("select count(*)::int n from public.stock_movements where sale_group_id = any($1) and reason = 'sale'", [[id, id2]]))[0].n, 2)
    const acc: any = await accounts(ADMIN)
    assert.equal(Number(acc.rows[0].r.find((r: any) => r.id === st).consumed), 50)
  })

  // ---------------------------------------------------------------- 8
  await test('8. stock_quantity = suma de deltas de stock_movements (todos los productos)', async () => {
    const bad = await owner(
      `select p.id, p.stock_quantity, coalesce(sum(m.delta),0)::int s from public.products p
       left join public.stock_movements m on m.product_id = p.id
       group by p.id, p.stock_quantity having p.stock_quantity <> coalesce(sum(m.delta),0)`,
    )
    assert.equal(bad.length, 0, JSON.stringify(bad))
    const nProducts = (await owner('select count(*)::int n from public.products'))[0].n
    const nMov = (await owner('select count(*)::int n from public.stock_movements'))[0].n
    console.log(`      (${nProducts} productos, ${nMov} movimientos verificados)`)
    const noneNeg = await owner('select count(*)::int n from public.products where stock_quantity < 0')
    assert.equal(noneNeg[0].n, 0)
    // cada línea vendida tiene su movimiento 'sale' con el mismo delta
    const mism = await owner(
      `select s.id from public.sales s left join public.stock_movements m
         on m.sale_group_id = s.sale_group_id and m.product_id = s.product_id and m.reason = 'sale'
       where m.id is null or m.delta <> -s.quantity`,
    )
    assert.equal(mism.length, 0)
    // total de cabecera = suma de líneas
    const hdr = await owner(
      `select g.id from public.sale_groups g join public.sales s on s.sale_group_id = g.id
       group by g.id, g.total having g.total <> sum(s.total_price)`,
    )
    assert.equal(hdr.length, 0)
  })

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} pruebas OK`)
  await pool.end()
  process.exit(failed.length ? 1 : 0)
}

main().catch(async (e) => {
  console.error(e)
  await pool.end().catch(() => {})
  process.exit(2)
})
