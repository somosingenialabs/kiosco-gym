/**
 * SOLO DESARROLLO. Revisión visual y de comportamiento con Chrome headless (playwright-core) sobre /dev/demo.
 * Requiere `next dev -p 3100` con NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 (lo atiende el mock de auth).
 *   npx tsx scripts/dev/visual-check.ts [captura|flujos]
 */
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core'
import { startMockAuth } from './mock-supabase-auth'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
export const VIEWPORTS = {
  'tablet-horizontal': { width: 1180, height: 820 },
  'tablet-vertical': { width: 820, height: 1180 },
  celular: { width: 390, height: 844 },
} as const

export async function launch(): Promise<{ browser: Browser; close: () => Promise<void>; ctx: (vp: { width: number; height: number }, opts?: { touch?: boolean }) => Promise<BrowserContext> }> {
  const mock = await startMockAuth()
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })
  const ck = mock.cookie('admin')
  return {
    browser,
    close: async () => {
      await browser.close()
      await mock.close()
    },
    ctx: async (vp, opts) => {
      const c = await browser.newContext({ viewport: vp, hasTouch: opts?.touch ?? false, isMobile: opts?.touch ?? false, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', deviceScaleFactor: 1 })
      await c.addCookies([{ name: ck.name, value: ck.value, url: BASE }])
      return c
    },
  }
}

export const demoUrl = (q: string) => `${BASE}/dev/demo?${q}`
export async function ready(page: Page) {
  await page.waitForFunction(() => window.__demo !== undefined, undefined, { timeout: 30000 })
  await page.waitForTimeout(400)
}

async function captura() {
  const l = await launch()
  try {
    for (const [name, vp] of Object.entries(VIEWPORTS)) {
      const c = await l.ctx(vp, { touch: name === 'celular' })
      const page = await c.newPage()
      page.on('pageerror', (e) => console.log('PAGEERROR', name, e.message))
      page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', name, m.text().slice(0, 200)))
      for (const view of ['kiosk', 'inventory', 'movements', 'cash', 'sales']) {
        await page.goto(demoUrl(`view=${view}`))
        await ready(page)
        await page.screenshot({ path: `/tmp/shots/${name}-${view}.png` })
      }
      await page.goto(demoUrl('view=kiosk'))
      await ready(page)
      await page.evaluate(() => localStorage.clear())
      await page.reload()
      await ready(page)
      await page.getByRole('button', { name: /^Agregar Barra Proteica/ }).click()
      await page.getByRole('button', { name: /^Agregar Barra Proteica/ }).click()
      await page.getByRole('button', { name: /^Agregar Energizante/ }).click()
      const toggle = page.getByRole('button', { name: /Carrito/ }).first()
      if (await toggle.isVisible() && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
      await page.waitForTimeout(300)
      await page.screenshot({ path: `/tmp/shots/${name}-carrito.png` })
      await page.getByRole('button', { name: 'Cobrar', exact: true }).click()
      await page.getByRole('radio', { name: 'Efectivo' }).click()
      await page.getByLabel(/Paga con/).fill('10000')
      await page.waitForTimeout(200)
      await page.screenshot({ path: `/tmp/shots/${name}-cobro.png` })
      await page.evaluate(() => localStorage.clear())
      await page.goto(demoUrl('view=kiosk&cash=closed'))
      await ready(page)
      await page.screenshot({ path: `/tmp/shots/${name}-abrir-caja.png` })
      await c.close()
    }
  } finally {
    await l.close()
  }
}

if (process.argv[1]?.endsWith('visual-check.ts') && (process.argv[2] ?? 'captura') === 'captura') captura().catch((e) => { console.error(e); process.exit(1) })

// ---------------------------------------------------------------- flujos
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

const results: Array<[string, 'OK' | 'FALLA', string?]> = []
let failShot: Page | null = null
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn()
    results.push([name, 'OK'])
    console.log('  OK    ', name)
  } catch (e) {
    results.push([name, 'FALLA', (e as Error).message])
    console.log('  FALLA ', name, '\n         ', (e as Error).message.split('\n').slice(0, 14).join('\n          '))
    await failShot?.screenshot({ path: `/tmp/shots/fallo-${results.length}.png` }).catch(() => {})
  }
}

const callsOf = (page: Page, name: string) => page.evaluate((n) => window.__demo!.calls.filter((c) => c.name === n), name) as Promise<Array<{ name: string; input: Record<string, unknown> }>>

async function flujos() {
  const l = await launch()
  try {
    const c = await l.ctx(VIEWPORTS['tablet-horizontal'])
    const page = await c.newPage()
    failShot = page
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    const card = (name: string) => page.getByRole('button', { name: new RegExp(`^Agregar ${name}`) })
    const cart = page.getByRole('complementary', { name: 'Carrito' })

    await page.goto(demoUrl('view=kiosk'))
    await ready(page)
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await ready(page)

    await check('1. carrito: agregar, cambiar cantidades, recargar -> persiste sin errores de hidratación', async () => {
      errors.length = 0
      await card('Barra Proteica').click()
      await card('Barra Proteica').click()
      await card('Energizante').click()
      await cart.getByRole('button', { name: /Sumar una unidad de Energizante/ }).click()
      await cart.getByRole('button', { name: /Quitar una unidad de Barra Proteica/ }).click()
      await page.reload()
      await ready(page)
      await cart.getByText('Energizante Volt').first().waitFor()
      assert.match(await cart.getByLabel(/Cantidad: /).first().innerText(), /\d/)
      const txt = await cart.innerText()
      assert.match(txt, /Barra Proteica/)
      assert.match(txt, /\$\s?8\.400/, 'total = 1×2.200 + 2×3.100')
      const hyd = errors.filter((e) => /hydrat|did not match|server rendered/i.test(e))
      assert.deepEqual(hyd, [], hyd.join('\n'))
    })

    await check('2. doble toque en Cobrar -> una sola llamada a registerSale', async () => {
      await page.evaluate(() => (window.__demo!.calls.length = 0))
      await cart.getByRole('button', { name: 'Cobrar', exact: true }).click()
      const dlg = page.getByRole('dialog', { name: 'Confirmar cobro' })
      await dlg.getByRole('radio', { name: 'Transferencia' }).click()
      const pay = dlg.getByRole('button', { name: /^Cobrar/ })
      await pay.dblclick()
      await pay.click({ force: true, noWaitAfter: true }).catch(() => {})
      await dlg.getByText('Venta registrada').waitFor()
      const sales = await callsOf(page, 'registerSale')
      assert.equal(sales.length, 1, `llamadas: ${sales.length}`)
      assert.match(await dlg.innerText(), /Transferencia/)
      assert.match(await dlg.innerText(), /\$\s?8\.400/)
      await dlg.getByRole('button', { name: 'Listo' }).click()
      await cart.getByText('Carrito vacío').waitFor()
      // grilla con stock actualizado: Energizante 36 -> 34, Barra 24 -> 23 (la UI ya no muestra 'Últimas')
      await page.screenshot({ path: '/tmp/shots/flujo-venta-ok.png' })
    })

    await check('3. INSUFFICIENT_STOCK -> la línea se ajusta sola, el resto se conserva, reintento con el mismo saleGroupId', async () => {
      await page.evaluate(() => (window.__demo!.calls.length = 0))
      await card('Agua con Gas').click()
      await card('Proteína Whey').click()
      await card('Proteína Whey').click()
      await card('Proteína Whey').click()
      await page.evaluate(() => window.__demo!.failNextSaleWithStock('00000000-0000-4000-8000-000000000005', 1))
      await cart.getByRole('button', { name: 'Cobrar', exact: true }).click()
      const dlg = page.getByRole('dialog', { name: 'Confirmar cobro' })
      await dlg.getByRole('radio', { name: 'Transferencia' }).click()
      await dlg.getByRole('button', { name: /^Cobrar/ }).click()
      await dlg.waitFor({ state: 'hidden' })
      const whey = cart.getByRole('listitem', { name: /Proteína Whey/ })
      await whey.getByText('Solo quedan 1').waitFor()
      assert.equal(await whey.getByLabel(/Cantidad:/).getAttribute('aria-label'), 'Cantidad: 1')
      assert.match(await cart.innerText(), /Agua con Gas/, 'el resto del carrito se conserva')
      assert.match(await cart.innerText(), /No se cobró nada/)
      await page.screenshot({ path: '/tmp/shots/flujo-insufficient-stock.png' })
      await cart.getByRole('button', { name: 'Cobrar', exact: true }).click()
      await dlg.getByRole('radio', { name: 'Efectivo' }).click()
      await dlg.getByRole('button', { name: /^Cobrar/ }).click()
      await dlg.getByText('Venta registrada').waitFor()
      const sales = await callsOf(page, 'registerSale')
      assert.equal(sales.length, 2)
      assert.equal(sales[0].input.saleGroupId, sales[1].input.saleGroupId, 'mismo id en el reintento')
      await dlg.getByRole('button', { name: 'Listo' }).click()
      // la siguiente venta renueva el id
      await card('Agua con Gas').click()
      await cart.getByRole('button', { name: 'Cobrar', exact: true }).click()
      await dlg.getByRole('radio', { name: 'Transferencia' }).click()
      await dlg.getByRole('button', { name: /^Cobrar/ }).click()
      await dlg.getByText('Venta registrada').waitFor()
      const s3 = await callsOf(page, 'registerSale')
      assert.notEqual(s3[2].input.saleGroupId, s3[1].input.saleGroupId, 'id renovado tras el éxito')
      await dlg.getByRole('button', { name: 'Listo' }).click()
    })

    await check('3b. error de red -> mensaje + reintento sin perder el carrito (mismo saleGroupId)', async () => {
      await page.evaluate(() => (window.__demo!.calls.length = 0))
      await card('Agua con Gas').click()
      await page.evaluate(() => window.__demo!.failNextSaleWithNetwork())
      await cart.getByRole('button', { name: 'Cobrar', exact: true }).click()
      const dlg = page.getByRole('dialog', { name: 'Confirmar cobro' })
      await dlg.getByRole('radio', { name: 'Transferencia' }).click()
      await dlg.getByRole('button', { name: /^Cobrar/ }).click()
      await dlg.getByText(/No pudimos conectar/).waitFor()
      await dlg.getByRole('button', { name: 'Reintentar', exact: true }).click()
      await dlg.getByText('Venta registrada').waitFor()
      const s = await callsOf(page, 'registerSale')
      assert.equal(s.length, 2)
      assert.equal(s[0].input.saleGroupId, s[1].input.saleGroupId)
      await dlg.getByRole('button', { name: 'Listo' }).click()
    })

    await check('4. producto sin imagen y sin datos nutricionales se ve correcto', async () => {
      const t = card('Toalla Microfibra')
      await t.scrollIntoViewIfNeeded()
      assert.equal(await t.getByLabel('Valores nutricionales').count(), 0, 'sin fila nutricional')
      assert.equal(await t.getByText(/por porción/).count(), 0)
      await t.getByRole('img', { name: /sin foto/ }).waitFor()
      await t.screenshot({ path: '/tmp/shots/flujo-card-sin-datos.png' })
    })

    await check('8/9. Cobrar deshabilitado sin medio; vuelto correcto; "Paga con" menor al total no se admite', async () => {
      await card('Barra Proteica').click() // 2.200
      await cart.getByRole('button', { name: 'Cobrar', exact: true }).click()
      const dlg = page.getByRole('dialog', { name: 'Confirmar cobro' })
      const pay = dlg.getByRole('button', { name: /^Cobrar/ })
      assert.equal(await pay.isDisabled(), true, 'sin medio de pago')
      await dlg.getByRole('radio', { name: 'Efectivo' }).click()
      assert.equal(await pay.isDisabled(), false)
      await dlg.getByLabel(/Paga con/).fill('1000')
      assert.match(await dlg.innerText(), /menor al total/)
      assert.equal(await pay.isDisabled(), true, 'monto menor al total')
      await dlg.getByLabel(/Paga con/).fill('5.000')
      assert.match(await dlg.getByText(/Vuelto:/).first().innerText(), /\$\s?2\.800/)
      assert.equal(await pay.isDisabled(), false)
      await dlg.getByRole('button', { name: '$ 10.000' }).click()
      assert.match(await dlg.getByText(/Vuelto:/).first().innerText(), /\$\s?7\.800/)
      await dlg.getByRole('button', { name: 'Justo' }).click()
      assert.match(await dlg.getByText(/Vuelto:/).first().innerText(), /\$\s?0/)
      await dlg.getByLabel(/Paga con/).fill('')
      await dlg.getByRole('radio', { name: 'Transferencia' }).click()
      assert.equal(await dlg.getByLabel(/Paga con/).count(), 0, 'solo para efectivo')
      await page.screenshot({ path: '/tmp/shots/flujo-checkout.png' })
      await dlg.getByRole('button', { name: 'Volver' }).click()
    })

    await check('cierre: carrito con ítems avisa; diferencia en vivo; confirmación; comprobante en una hoja', async () => {
      await page.getByRole('button', { name: /Cerrar caja/ }).click()
      const warn = page.getByRole('dialog', { name: 'Hay productos en el carrito' })
      await warn.waitFor()
      await warn.getByRole('button', { name: 'Cerrar caja igual' }).click()
      await page.getByRole('heading', { name: 'Cerrar caja' }).waitFor()
      await page.getByText('Cantidad de ventas').waitFor()
      const diff = page.getByTestId('cash-difference')
      const counted = page.getByLabel('Efectivo contado')
      // esperado = 10.000 (inicial) + 41.200 efectivo = 51.200
      await counted.fill('51200')
      assert.match(await diff.innerText(), /Sin diferencia/)
      await counted.fill('5120')
      assert.match(await diff.innerText(), /Faltante\s+\$\s?46\.080/)
      await counted.fill('51.500')
      assert.match(await diff.innerText(), /Sobrante\s+\$\s?300/)
      await counted.fill('51000')
      assert.match(await diff.innerText(), /Faltante\s+\$\s?200/)
      await page.screenshot({ path: '/tmp/shots/flujo-cierre.png' })
      await page.getByLabel(/Notas/).fill('Faltaron $200')
      await page.getByRole('button', { name: 'Cerrar caja', exact: true }).click()
      await page.getByText('Elegí quién cierra la caja.').waitFor()
      await page.getByLabel('Quién cierra la caja').selectOption({ label: 'Lucía Fernández' })
      await page.getByRole('button', { name: 'Cerrar caja', exact: true }).click()
      const conf = page.getByRole('dialog', { name: '¿Cerrar la caja?' })
      await conf.getByText(/no se puede deshacer/).waitFor()
      await conf.getByRole('button', { name: 'Sí, cerrar caja' }).click()
      await page.getByRole('heading', { name: 'Caja cerrada' }).waitFor()
      const rec = page.getByRole('article', { name: /Comprobante/ })
      const t = await rec.innerText()
      assert.match(t, /Faltante\s+\$\s?200,00/)
      assert.match(t, /118\.450,00/)
      assert.match(t, /Faltaron \$200/)
      assert.match(t, /Abrió\s+Marcos Peralta/)
      assert.match(t, /Cerró\s+Lucía Fernández/)
      await page.screenshot({ path: '/tmp/shots/flujo-comprobante.png' })
      // versión imprimible: una sola hoja
      await page.emulateMedia({ media: 'print' })
      try {
        const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true })
        writeFileSync('/tmp/shots/comprobante.pdf', pdf)
        const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length
        assert.equal(pages, 1, `páginas del PDF: ${pages}`)
      } finally {
        await page.emulateMedia({ media: 'screen' })
      }
      assert.equal(await callsOf(page, 'closeCashSession').then((x) => x.length), 1)
    })

    await check('7. sin caja abierta no se llega a la grilla ni a Cobrar; se abre con el teclado numérico', async () => {
      await page.getByRole('button', { name: 'Abrir próximo turno' }).click()
      await page.getByRole('heading', { name: 'Abrir caja' }).waitFor()
      assert.equal(await page.getByRole('button', { name: /^Agregar/ }).count(), 0)
      assert.equal(await page.getByRole('button', { name: 'Cobrar', exact: true }).count(), 0)
      const k = page.getByRole('group', { name: 'Teclado numérico' })
      await k.getByRole('button', { name: '5', exact: true }).click()
      await k.getByRole('button', { name: '0', exact: true }).click()
      await k.getByRole('button', { name: '0', exact: true }).click()
      await k.getByRole('button', { name: '0', exact: true }).click()
      assert.match(await page.getByTestId('opening-amount').innerText(), /\$\s?5\.000/)
      await page.getByRole('button', { name: /Abrir caja con/ }).click()
      await page.getByText('Elegí quién abre la caja.').waitFor()
      await page.getByLabel('Quién abre la caja').selectOption({ label: 'Darío Gómez' })
      await page.screenshot({ path: '/tmp/shots/flujo-abrir-caja.png' })
      await page.getByRole('button', { name: /Abrir caja con/ }).click()
      await card('Barra Proteica').waitFor()
      const o = await callsOf(page, 'openCashSession')
      assert.deepEqual(o[0].input, { openingCash: 5000, staffMemberId: '20000000-0000-4000-8000-000000000003' })
    })

    await check('NO_OPEN_CASH_SESSION: se conserva el carrito y se lleva a "Abrir caja"', async () => {
      await card('Agua con Gas').click()
      await page.evaluate(() => window.__demo!.failNextSaleWithNoCash())
      await cart.getByRole('button', { name: 'Cobrar', exact: true }).click()
      const dlg = page.getByRole('dialog', { name: 'Confirmar cobro' })
      await dlg.getByRole('radio', { name: 'Transferencia' }).click()
      await dlg.getByRole('button', { name: /^Cobrar/ }).click()
      await page.getByRole('heading', { name: 'Abrir caja' }).waitFor()
      await page.getByText(/se cerró desde otro dispositivo/).waitFor()
      await page.getByText(/sigue guardado/).waitFor()
      assert.match(await page.evaluate(() => localStorage.getItem('gym-kiosk-cart') ?? ''), /Agua con Gas/)
      await page.getByLabel('Quién abre la caja').selectOption({ label: 'Darío Gómez' })
      await page.getByRole('button', { name: /Abrir caja con/ }).click()
      await card('Agua con Gas').waitFor()
      assert.match(await cart.innerText(), /Agua con Gas/)
      await cart.getByRole('button', { name: 'Vaciar carrito' }).first().click()
      await page.getByRole('dialog', { name: 'Vaciar carrito' }).getByRole('button', { name: 'Sí, vaciar' }).click()
    })

    await check('inventario: edición sin stockQuantity; ajuste con signo correcto; archivar/reactivar', async () => {
      await page.getByRole('button', { name: 'Inventario' }).click()
      await page.getByRole('heading', { name: 'Inventario' }).waitFor()
      const stocks = await page.locator('tbody tr td:nth-child(7) .tnum.font-display').allInnerTexts()
      const nums = stocks.map((s) => Number(s.replace(/\./g, '')))
      assert.ok(nums.length > 1 && nums.every((n, i) => i === 0 || nums[i - 1]! <= n), `stock sin ordenar: ${nums.join(', ')}`)
      await page.getByRole('button', { name: 'Editar Barra Crunch Cookies & Cream' }).click()
      const panel = page.getByRole('dialog', { name: 'Editar producto' })
      assert.equal(await panel.getByLabel(/Stock inicial/).count(), 0, 'no hay campo de stock inicial al editar')
      assert.match(await panel.getByTestId('stock-readonly').innerText(), /\d/)
      await panel.getByLabel('Precio').fill('2400')
      await page.evaluate(() => (window.__demo!.calls.length = 0))
      await panel.getByRole('button', { name: 'Guardar cambios' }).click()
      await panel.waitFor({ state: 'hidden' })
      const up = await callsOf(page, 'updateProduct')
      assert.equal(up.length, 1)
      assert.equal('stockQuantity' in up[0].input, false, 'updateProduct NO incluye stockQuantity')
      assert.equal(up[0].input.price, 2400)

      // ajuste: Pérdida resta
      await page.getByRole('button', { name: 'Editar Barra Crunch Cookies & Cream' }).click()
      await panel.getByRole('button', { name: 'Ajustar stock' }).click()
      const adj = page.getByRole('dialog', { name: 'Ajustar stock' })
      await adj.getByRole('radio', { name: 'Pérdida o vencimiento' }).click()
      await adj.getByLabel('Cantidad de unidades').fill('9')
      assert.match(await adj.getByText(/No puede quedar stock negativo/).innerText(), /hay 4/)
      assert.equal(await adj.getByRole('button', { name: 'Aplicar ajuste' }).isDisabled(), true)
      await adj.getByLabel('Cantidad de unidades').fill('3')
      assert.match(await adj.getByTestId('stock-preview').innerText(), /4\s*−3\s*→\s*1/)
      await adj.getByRole('button', { name: 'Aplicar ajuste' }).click()
      await adj.waitFor({ state: 'hidden' })
      await panel.getByRole('button', { name: 'Cancelar' }).click()
      // ajuste que resta
      await page.getByRole('button', { name: 'Editar Barra Crunch Cookies & Cream' }).click()
      await panel.getByRole('button', { name: 'Ajustar stock' }).click()
      await adj.getByRole('radio', { name: 'Ajuste', exact: true }).click()
      await adj.getByRole('radio', { name: '− Restar' }).click()
      await adj.getByLabel('Cantidad de unidades').fill('1')
      await adj.getByRole('button', { name: 'Aplicar ajuste' }).click()
      await adj.waitFor({ state: 'hidden' })
      await panel.getByRole('button', { name: 'Cancelar' }).click()
      // reposición rápida desde la fila
      await page.getByRole('button', { name: 'Reponer Creatina Monohidrato 300 g' }).click()
      await page.getByRole('group', { name: /Reposición rápida de Creatina/ }).getByRole('button', { name: '+12' }).click()
      await page.getByText(/ahora hay 14/).waitFor()
      const adjCalls = await callsOf(page, 'adjustStock')
      assert.deepEqual(adjCalls.map((c) => [c.input.reason, c.input.delta]), [['loss', -3], ['adjustment', -1], ['restock', 12]])
      // archivar
      await page.getByRole('button', { name: 'Archivar Shaker 600 ml Negro' }).click()
      await page.getByRole('dialog', { name: 'Archivar producto' }).getByRole('button', { name: 'Archivar' }).click()
      await page.getByText(/se archivó/).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Archivar Shaker 600 ml Negro' }).count(), 0)
      await page.getByLabel('Ver archivados').check()
      await page.getByRole('button', { name: 'Reactivar Shaker 600 ml Negro' }).click()
      await page.getByRole('dialog', { name: 'Reactivar producto' }).getByRole('button', { name: 'Reactivar' }).click()
      await page.getByText(/se reactivó/).waitFor()
      // historial
      await page.getByRole('button', { name: 'Historial de Barra Crunch Cookies & Cream' }).click()
      const h = page.getByRole('dialog', { name: /Historial/ })
      await h.getByText('Pérdida o vencimiento').first().waitFor()
      await page.screenshot({ path: '/tmp/shots/flujo-historial.png' })
      await h.getByRole('button', { name: 'Cerrar' }).click()
    })

    await check('5. alta con foto grande de celular: se reduce a 800 px WebP y queda en la tarjeta', async () => {
      // foto sintética de 4032x3024 con ruido (JPEG) generada en el propio navegador
      const big = await page.evaluate(async () => {
        const c = document.createElement('canvas')
        c.width = 4032
        c.height = 3024
        const g = c.getContext('2d')!
        const grad = g.createLinearGradient(0, 0, 4032, 3024)
        grad.addColorStop(0, '#d4ff3a')
        grad.addColorStop(1, '#ff5a1f')
        g.fillStyle = grad
        g.fillRect(0, 0, 4032, 3024)
        for (let i = 0; i < 4000; i++) {
          g.fillStyle = `hsl(${Math.random() * 360} 80% 50% / .5)`
          g.fillRect(Math.random() * 4032, Math.random() * 3024, 60 + Math.random() * 200, 60 + Math.random() * 200)
        }
        const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.92))
        const buf = new Uint8Array(await blob.arrayBuffer())
        let s = ''
        for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
        return btoa(s)
      })
      const bytes = Buffer.from(big, 'base64')
      assert(bytes.length < 5 * 1024 * 1024 && bytes.length > 500_000, `JPEG de prueba: ${bytes.length}`)
      writeFileSync('/tmp/shots/foto-celular.jpg', bytes)
      writeFileSync('/tmp/shots/documento.pdf', Buffer.from('%PDF-1.4 not an image'))

      await page.getByRole('button', { name: 'Nuevo producto' }).click()
      const panel = page.getByRole('dialog', { name: 'Nuevo producto' })
      await panel.getByLabel('Nombre', { exact: true }).fill('Barra Test Foto')
      await panel.getByLabel('Precio').fill('1.999,50')
      await panel.getByLabel('Stock inicial').fill('12')
      await panel.getByLabel('Proteína').fill('15,5')
      // rechazo: no es imagen
      await panel.getByLabel('Elegir archivo de imagen').setInputFiles('/tmp/shots/documento.pdf')
      await panel.getByText(/no es una imagen/).waitFor()
      await panel.getByLabel('Elegir archivo de imagen').setInputFiles('/tmp/shots/foto-celular.jpg')
      await panel.getByRole('img', { name: 'Vista previa de la foto', exact: true }).waitFor()
      await panel.getByText(/no es una imagen/).waitFor({ state: 'hidden' }).catch(() => {})
      await page.screenshot({ path: '/tmp/shots/flujo-form-producto.png' })
      await page.evaluate(() => (window.__demo!.calls.length = 0))
      await panel.getByRole('button', { name: 'Crear producto' }).click()
      await panel.waitFor({ state: 'hidden' })
      const order = (await page.evaluate(() => window.__demo!.calls.map((c) => c.name)))
      assert.deepEqual(order, ['createProduct', 'uploadImage', 'updateProduct'], 'alta -> subir -> enlazar')
      const create = await callsOf(page, 'createProduct')
      assert.equal(create[0].input.imageUrl, null)
      assert.equal(create[0].input.stockQuantity, 12)
      assert.equal(create[0].input.price, 1999.5)
      const up = await page.evaluate(() => window.__demo!.lastUpload)
      assert.equal(up!.type, 'image/webp')
      assert.equal(Math.max(up!.width, up!.height), 800, `dimensiones ${up!.width}x${up!.height}`)
      assert(up!.bytes < bytes.length / 4, `reducida: ${up!.bytes} < ${bytes.length}`)
      const link = await callsOf(page, 'updateProduct')
      assert.match(String(link[0].input.imageUrl), /^blob:/)
      await page.getByText(/se creó con stock inicial 12/).waitFor()
      // y queda visible en el kiosco
      await page.getByRole('button', { name: 'Kiosco', exact: true }).click()
      const k = card('Barra Test Foto')
      await k.waitFor()
      await k.getByRole('img', { name: 'Barra Test Foto' }).waitFor()
      const nat = await k.getByRole('img', { name: 'Barra Test Foto' }).evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])
      assert.deepEqual(nat, [800, 600])
      await k.scrollIntoViewIfNeeded()
      await page.screenshot({ path: '/tmp/shots/flujo-kiosco-foto-nueva.png' })
    })

    await check('5b. imagen de más de 5 MB se rechaza con mensaje claro', async () => {
      const huge = await page.evaluate(async () => {
        const c = document.createElement('canvas')
        c.width = 5000
        c.height = 4000
        const g = c.getContext('2d')!
        const d = g.createImageData(5000, 4000)
        for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 256
        g.putImageData(d, 0, 0)
        const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'))
        return blob.size
      })
      assert(huge > 5 * 1024 * 1024)
      // la validación pura ya está probada en check-ui; acá se comprueba el mensaje en pantalla con un archivo sintético
      await page.getByRole('button', { name: 'Inventario' }).click()
      await page.getByRole('button', { name: 'Nuevo producto' }).click()
      const panel = page.getByRole('dialog', { name: 'Nuevo producto' })
      await panel.getByLabel('Elegir archivo de imagen').setInputFiles({ name: 'enorme.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(5 * 1024 * 1024 + 10, 1) })
      await panel.getByText(/el máximo es 5 MB/).waitFor()
      await panel.getByRole('button', { name: 'Cancelar' }).click()
    })

    await check('formulario: errores por campo en español', async () => {
      await page.getByRole('button', { name: 'Nuevo producto' }).click()
      const panel = page.getByRole('dialog', { name: 'Nuevo producto' })
      await panel.getByLabel('Precio').fill('-5')
      await panel.getByRole('button', { name: 'Crear producto' }).click()
      await panel.getByText('El nombre es obligatorio.').waitFor()
      await panel.getByText('El precio no puede ser negativo.').waitFor()
      await page.screenshot({ path: '/tmp/shots/flujo-form-errores.png' })
      await panel.getByRole('button', { name: 'Cancelar' }).click()
    })

    const real = errors.filter((e) => !/favicon|Failed to load resource/.test(e))
    console.log('\nerrores de consola/página durante los flujos:', real.length ? real.slice(0, 8) : 'ninguno')
  } finally {
    await l.close()
  }
  const failed = results.filter((r) => r[1] === 'FALLA')
  console.log(`\n${results.length - failed.length}/${results.length} comprobaciones OK`)
  if (failed.length) process.exit(1)
}

if (process.argv[1]?.endsWith('visual-check.ts') && process.argv[2] === 'flujos') flujos().catch((e) => { console.error(e); process.exit(1) })
