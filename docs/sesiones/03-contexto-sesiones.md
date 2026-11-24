# Contexto común para sesiones de modificación

Leé este archivo completo antes de tu prompt. Reemplaza la exploración del repositorio: no recorras carpetas ni abras archivos que no figuren en tu prompt o en el mapa de abajo.

## Proyecto

App de kiosco y stock para el gimnasio One Wellness Club. Next.js 16 (App Router, `src/proxy.ts`, Cache Components activado), React 19, Tailwind 4 (tokens en CSS), Supabase (`@supabase/ssr`), Zod 4, Zustand 5. Interfaz en español (Argentina), moneda ARS.

Ya funciona: productos con foto y nutrición, venta con medio de pago, apertura y cierre de caja, movimientos de stock, historiales de admin y un modo demostración sin backend (`npm run demo`, ruta `/dev/demo`).

## Reglas de trabajo (para gastar pocos tokens)

1. Leé solo los archivos que tu prompt lista en "Archivos a leer". Si necesitás otro, buscá con grep el símbolo puntual en lugar de abrir el archivo entero.
2. Editá con cambios puntuales. No reescribas archivos completos ni reformatees código que no tocás.
3. No refactorices, no renombres y no "mejores" nada fuera del alcance.
4. Corré `npx tsc --noEmit` mientras trabajás. Corré lint, build y tests una sola vez al final, y otra vez solo si fallaron.
5. No instales dependencias salvo las que tu prompt indique.
6. Escribí los archivos en disco; no los imprimas en la respuesta.
7. Informe final de 25 líneas como máximo: archivos tocados, qué verificaste realmente con su resultado, qué no pudiste verificar, y observaciones. No afirmes que algo fue probado si no lo corriste.

## Reglas técnicas del repositorio

- Todo lo que lea sesión o datos dinámicos va dentro de `<Suspense>` (Cache Components).
- Sin recursos remotos en el build: fuentes solo por paquetes `@fontsource*`.
- Las server actions nunca lanzan: devuelven `ActionResult`. Los `get*` devuelven `[]` o `null` ante error.
- El mapeo snake_case a camelCase vive solo en `src/lib/mappers.ts`.
- La UI no importa las actions directo: las recibe por los objetos `KioskActions` (`src/components/kiosk/actions.ts`) e `InventoryActions` (`src/components/admin/actions.ts`). El modo demo inyecta versiones en memoria desde `src/components/dev/DemoHarness.tsx`. Toda action nueva que use la UI debe sumarse a esos objetos y tener su versión demo.
- El stock solo cambia por funciones SQL. Ninguna escritura directa a `sale_groups`, `sales`, `cash_sessions` ni `stock_movements`.
- La migración `supabase/migrations/0001_init.sql` no se edita: los cambios de base van en una migración nueva.
- No hay proyecto Supabase real ni credenciales. No inventes claves.

## Mapa del repositorio

| Ruta | Contenido |
|---|---|
| `supabase/migrations/0001_init.sql` | 820 líneas. Tablas `products`, `cash_sessions`, `sale_groups`, `sales`, `stock_movements`; funciones públicas `create_product`, `adjust_stock`, `register_sale(uuid, text, jsonb)`, `open_cash_session`, `close_cash_session`, `cash_session_summary`; auxiliares en el esquema `app_private` (`app_role`, `require_role`, `raise_error`, `cash_summary`, `sale_result`, `guard_product_stock`, `deny_modification`); grants por columna; RLS; bucket `product-images` |
| `supabase/tests/` | `00_mock_supabase.sql` (simula roles y `auth`), `verify.ts` (pruebas con Postgres real), `invariants.sql`, `run.sh`. Se corre con `npm run test:db` y requiere un Postgres local |
| `src/types/domain.ts` | Tipos del contrato (90 líneas) |
| `src/types/database.ts` | Tipos de la base, escritos a mano |
| `src/lib/validation.ts` | Esquemas Zod y constantes (`CATEGORIES`, `PAYMENT_METHODS`, `registerSaleSchema`, `productInputSchema`, etc.) |
| `src/lib/mappers.ts` | `PRODUCT_COLUMNS`, `mapProduct`, `mapCashSummary`, `mapSaleLine`, `SALE_LINE_SELECT`, etc. |
| `src/lib/errors.ts` | `ok`, `fail`, `fromDbError` (traduce errores estructurados de la base a `ErrorCode`) |
| `src/lib/action-utils.ts` | `getAuthContext`, `guarded`, `guardedRead`, `ROUTES`, `revalidate`, `fetchAll` |
| `src/lib/format.ts` | Etiquetas (`CATEGORY_LABELS`, `PAYMENT_LABELS`, `REASON_LABELS`) y formato de moneda, números y fechas |
| `src/lib/cart-logic.ts` | Lógica pura del carrito: totales, tope por stock, reconciliación, vuelto |
| `src/lib/sale-flow.ts` | Flujo de cobro: `saleGroupId` por intento, reintentos, guarda de doble toque |
| `src/lib/product-form.ts` | Valores y parseo del formulario de producto |
| `src/actions/` | `products.ts`, `sales.ts`, `stock.ts`, `cash.ts`, `auth.ts` |
| `src/stores/cart.ts` | Store Zustand del carrito con persistencia |
| `src/components/kiosk/` | `KioskApp` (orquesta), `KioskHeader`, `ProductGrid`, `ProductCard`, `NutritionBadges`, `CategoryTabs`, `CartPanel`, `CheckoutDialog`, `PaymentMethodPicker`, `OpenCashScreen`, `CloseCashScreen`, `CashReceipt`, `CashBreakdown`, `actions.ts` |
| `src/components/admin/` | `AdminShell`, `AdminNav`, `InventoryClient`, `ProductFormPanel`, `ImageUploader`, `StockAdjustDialog`, `ProductHistoryDialog`, `StockMovementsTable`, `CashSessionsTable`, `SalesTable`, `FilterBar`, `actions.ts` |
| `src/components/ui/` | `Button`, `Dialog`, `ConfirmDialog`, `Field`, `Notice`, `Numpad`, `ProductImage`, `Badge`, `Skeleton`, `Spinner`, `icons` |
| `src/components/dev/` | `DemoHarness` (acciones en memoria), `demo-data`, `UserMenuDemo`. Solo desarrollo |
| `src/app/` | `kiosk/`, `admin/{inventory,stock-movements,cash,sales}/`, `login/`, `dev/demo/`, `layout.tsx`, `globals.css` (tokens de diseño en `@theme`) |
| `scripts/` | `check-units.ts` (`npm run test:units`), `check-ui.ts` (`npm run test:ui`), `create-users.ts`, `dev/demo.mjs` (`npm run demo`) |

## Contrato vigente (resumen)

Está completo en `src/types/domain.ts`. Lo esencial:

    type Category = 'bars' | 'drinks' | 'supplements' | 'other'
    type PaymentMethod = 'cash' | 'qr' | 'transfer' | 'card'
    type ActionResult<T> = { ok: true; data: T }
      | { ok: false; error: { code: ErrorCode; message: string; productId?: string; availableStock?: number } }

    registerSale({ saleGroupId, paymentMethod, items: { productId, quantity }[] })
    getProducts, createProduct, updateProduct, setProductActive, adjustStock
    getSales, getStockMovements
    getOpenCashSession, openCashSession, getCashSummary, closeCashSession, getCashSessions

## Ampliación del contrato: venta al personal a cuenta

Esta sección es la fuente de verdad para los prompts C y D. No se modifica.

### Reglas de negocio

- El personal consume productos a precio de costo. La venta no se cobra en el momento: se anota a cuenta del empleado.
- Cada venta al personal identifica a un empleado de una lista que administra el admin.
- Cada producto tiene un costo opcional. Un producto sin costo cargado no puede venderse al personal.
- El precio de costo se lee de la base al registrar la venta; nunca viene del cliente.
- La venta al personal descuenta stock y registra movimientos igual que una venta común.
- Exige caja abierta y queda asociada a ella, pero no suma al total vendido, a los totales por medio de pago ni al efectivo esperado. El resumen de caja la informa aparte.
- El saldo de un empleado es lo consumido menos lo saldado. El admin registra las liquidaciones (descuento de sueldo o pago). Una liquidación es un registro administrativo: no mueve la caja.
- Los empleados no se borran: se desactivan. Un empleado inactivo no aparece para vender, pero conserva historial y saldo.
- Roles: kiosk y admin pueden registrar ventas al personal y ver empleados activos. Solo admin gestiona empleados, ve saldos y registra liquidaciones.
- El rol kiosk puede ver el costo de los productos; es necesario para mostrar el precio de la venta al personal.

### Tipos y firmas

    type SaleType = 'regular' | 'staff'

    type Product = { ...campos actuales; costPrice: number | null }
    // ProductInput incluye costPrice. updateProduct puede modificarlo.

    type ErrorCode = ...actuales | 'COST_NOT_SET' | 'STAFF_NOT_FOUND'
    // COST_NOT_SET incluye productId. STAFF_NOT_FOUND cubre inexistente o inactivo.

    type StaffMember = { id: string; fullName: string; isActive: boolean; createdAt: string }

    type StaffAccount = {
      staffMember: StaffMember
      consumed: number      // suma de ventas al personal
      settled: number       // suma de liquidaciones
      balance: number       // consumed - settled
    }

    type StaffSettlement = {
      id: string; staffMemberId: string; staffMemberName: string
      amount: number; note: string | null; createdAt: string
    }

    type SaleLine = { ...campos actuales;
      saleType: SaleType
      paymentMethod: PaymentMethod | null     // null en ventas al personal
      staffMemberId: string | null; staffMemberName: string | null
    }

    type CashSummary = { ...campos actuales (solo ventas comunes);
      staffSalesCount: number                 // cobros al personal
      staffTotal: number                      // total a costo, no ingresa a caja
    }

    // src/actions/sales.ts (reemplaza la firma actual)
    type RegisterSaleInput =
      | { saleGroupId: string; saleType: 'regular'; paymentMethod: PaymentMethod;
          items: { productId: string; quantity: number }[] }
      | { saleGroupId: string; saleType: 'staff'; staffMemberId: string;
          items: { productId: string; quantity: number }[] }
    registerSale(input: RegisterSaleInput): Promise<ActionResult<{ saleGroupId: string; total: number }>>
    getSales(opts?: { from?: string; to?: string; saleType?: SaleType; staffMemberId?: string }): Promise<SaleLine[]>

    // src/actions/staff.ts (nuevo)
    getStaffMembers(opts?: { includeInactive?: boolean }): Promise<StaffMember[]>
    createStaffMember(input: { fullName: string }): Promise<ActionResult<StaffMember>>
    updateStaffMember(id: string, input: { fullName: string }): Promise<ActionResult<StaffMember>>
    setStaffMemberActive(id: string, isActive: boolean): Promise<ActionResult<StaffMember>>
    getStaffAccounts(): Promise<StaffAccount[]>                               // solo admin, incluye inactivos
    getStaffSettlements(opts?: { staffMemberId?: string; from?: string; to?: string }): Promise<StaffSettlement[]>
    registerStaffSettlement(input: { staffMemberId: string; amount: number; note?: string })
      : Promise<ActionResult<StaffSettlement>>

Permisos: `getStaffMembers` sin `includeInactive` y `registerSale` admiten kiosk y admin. El resto de `staff.ts` es solo admin.

Ruta nueva: `/admin/staff`, que se suma a `ROUTES` como `staff`.

Etiquetas: regular = Venta, staff = Personal. En pantalla el término es "Venta al personal" y "A cuenta".

### Fuera de alcance

Pago en el momento a precio de costo, topes de consumo por empleado, precios de personal distintos del costo, liquidaciones que muevan la caja, anulación de ventas.
