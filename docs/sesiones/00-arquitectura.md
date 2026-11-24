# Kiosco y stock para gimnasios: arquitectura

Aplicación web de punto de venta y control de stock para productos de gimnasio (barras proteicas, bebidas energéticas, suplementos). Stack: Next.js (App Router), React, Tailwind CSS y Supabase.

## Archivos de esta carpeta

| Archivo | Uso |
|---|---|
| `00-arquitectura.md` | Este documento: decisiones, esquema, estructura y contrato |
| `01-prompt-A-backend.md` | Prompt completo para Sonnet 5.5: base de datos, seguridad, Storage y server actions |
| `02-prompt-B-frontend.md` | Prompt completo para Sonnet 5.5: interfaz del kiosco y del administrador |

## Orden de ejecución

1. Pegar el contenido completo de `01-prompt-A-backend.md` en una sesión de Sonnet 5.5 y correr la migración resultante en Supabase.
2. Pegar el contenido completo de `02-prompt-B-frontend.md` en otra sesión, sobre el mismo repositorio, para que use las actions reales en lugar de stubs.
3. Revisar la sección "Observaciones" de ambas salidas: ahí aparece cualquier desajuste con el contrato.

## Decisiones de diseño

| Tema | Decisión | Motivo |
|---|---|---|
| Acceso | Toda la app detrás de login de Supabase Auth, con rol `kiosk` (vende, abre y cierra caja) y `admin` (además gestiona) | Un kiosco anónimo permitiría registrar ventas falsas con la clave pública |
| Venta | Una única función Postgres transaccional (`register_sale`) con bloqueo de filas | Evita sobreventa y stock negativo con dos toques simultáneos |
| Precio | Se calcula en el servidor y nunca se toma del cliente | Evita manipulación y precios desactualizados en el carrito |
| Reintentos | El cliente genera un `sale_group_id` por intento de cobro | Un doble toque o un reintento por red no duplica la venta |
| Medio de pago | Tabla `sale_groups` como cabecera del cobro; un solo medio por cobro | El medio pertenece al cobro, no a cada línea |
| Caja | Tabla `cash_sessions`; una sola caja abierta a la vez; no se vende sin caja abierta | Todo cobro queda asociado a un cierre |
| Stock | Tabla `stock_movements` de solo inserción; el stock cambia únicamente por funciones SQL | Trazabilidad completa y stock siempre reconstruible |
| Baja de productos | Archivado con `is_active`, sin borrado físico | Las ventas referencian al producto y el historial debe conservarse |
| Imágenes | Subida directa del navegador a Storage, redimensionada a WebP | Las server actions limitan el cuerpo a 1 MB por defecto |

## Esquema de base de datos

```sql
-- products
id uuid pk, name text, description text,
category text,                                   -- bars | drinks | supplements | other
price numeric(10,2) >= 0, stock_quantity int >= 0, image_url text,
serving_size text, calories int, protein numeric(5,1),
carbs numeric(5,1), fats numeric(5,1),           -- nutrición nullable
is_active boolean default true, created_at timestamptz, updated_at timestamptz

-- cash_sessions
id uuid pk, status text,                         -- open | closed
opened_by uuid, opened_at timestamptz, opening_cash numeric(10,2),
closed_by uuid, closed_at timestamptz,
expected_cash numeric(10,2), counted_cash numeric(10,2), difference numeric(10,2),
notes text
-- índice único parcial: una sola fila con status = 'open'

-- sale_groups (cabecera; su id es el sale_group_id que genera el cliente)
id uuid pk, cash_session_id uuid fk -> cash_sessions,
payment_method text,                             -- cash | qr | transfer | card
total numeric(10,2), sold_by uuid, sold_at timestamptz

-- sales (una fila por línea de carrito)
id uuid pk, sale_group_id uuid fk -> sale_groups, product_id uuid fk -> products,
quantity int > 0, unit_price numeric(10,2), total_price numeric(10,2),
sold_at timestamptz,
unique (sale_group_id, product_id)

-- stock_movements (append-only)
id uuid pk, product_id uuid fk -> products, delta int <> 0, resulting_stock int >= 0,
reason text,                                     -- initial | sale | restock | adjustment | loss
sale_group_id uuid null, note text, created_by uuid, created_at timestamptz
```

Funciones SQL: `register_sale`, `adjust_stock`, `open_cash_session`, `close_cash_session`, `cash_session_summary`.

## Estructura de directorios

```text
supabase/migrations/0001_init.sql
src/
  proxy.ts | middleware.ts        # según versión de Next.js: sesión + protección de rutas
  app/
    layout.tsx
    page.tsx                      # redirect a /kiosk
    login/page.tsx
    kiosk/page.tsx                # POS, apertura y cierre de caja
    admin/
      layout.tsx                  # exige rol admin
      inventory/page.tsx          # CRUD + imágenes + ajuste de stock
      stock-movements/page.tsx    # historial de movimientos
      cash/page.tsx               # historial de cajas
      sales/page.tsx              # historial de ventas
  actions/
    products.ts
    sales.ts
    stock.ts
    cash.ts
  components/
    kiosk/   ProductGrid, ProductCard, NutritionBadges, CategoryTabs, CartSidebar,
             CheckoutDialog, PaymentMethodPicker, OpenCashScreen, CloseCashScreen
    admin/   ProductTable, ProductForm, ImageUploader, StockAdjustDialog,
             StockMovementsTable, CashSessionsTable
    ui/      primitivas compartidas
  lib/
    supabase/ client.ts, server.ts, admin.ts
    validation.ts                 # esquemas Zod
    format.ts                     # moneda y números es-AR
  stores/cart.ts
  types/database.ts, types/domain.ts
```

## Estado del carrito

- **Carrito:** store de Zustand con `persist` en `localStorage`, para que una recarga del kiosco no pierda la venta en curso. Guarda `productId`, `quantity` y una copia de nombre, precio e imagen solo para mostrar. El medio de pago no se persiste: se elige en cada cobro.
- **Datos del servidor:** productos y caja abierta se cargan en Server Components y se refrescan con `revalidatePath` después de cada venta, ajuste o cierre. No se duplican en el store.
- **Fuente de verdad:** el servidor. El carrito limita la cantidad al stock conocido, pero la validación real ocurre en `register_sale`. Si falla por stock, la respuesta indica qué producto y cuánto queda, y la UI ajusta esa línea.
- **Cobro:** el `sale_group_id` se genera al abrir el checkout y se reutiliza en los reintentos; se renueva recién cuando la venta se confirma.

## Contrato entre backend y frontend

Es el mismo bloque que figura dentro de los dos prompts. Si se modifica, hay que modificarlo en ambos.

```ts
type Category = 'bars' | 'drinks' | 'supplements' | 'other'
type PaymentMethod = 'cash' | 'qr' | 'transfer' | 'card'
type StockReason = 'initial' | 'sale' | 'restock' | 'adjustment' | 'loss'

type Product = {
  id: string; name: string; description: string | null; category: Category
  price: number; stockQuantity: number; imageUrl: string | null
  servingSize: string | null
  calories: number | null; protein: number | null
  carbs: number | null; fats: number | null
  isActive: boolean; createdAt: string
}

// Product sin id, createdAt ni isActive. En el alta, stockQuantity es el stock inicial.
type ProductInput = Omit<Product, 'id' | 'createdAt' | 'isActive'>

type ErrorCode = 'INSUFFICIENT_STOCK' | 'PRODUCT_NOT_FOUND' | 'VALIDATION'
               | 'UNAUTHORIZED' | 'NO_OPEN_CASH_SESSION'
               | 'CASH_SESSION_ALREADY_OPEN' | 'UNKNOWN'

type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string;
                          productId?: string; availableStock?: number } }

type SaleLine = {
  id: string; saleGroupId: string; productId: string; productName: string
  quantity: number; unitPrice: number; totalPrice: number
  paymentMethod: PaymentMethod; soldAt: string
}

type CashSummary = {
  salesCount: number
  totalsByMethod: Record<PaymentMethod, number>
  total: number
  expectedCash: number          // openingCash + ventas en efectivo
}

type CashSession = {
  id: string; status: 'open' | 'closed'
  openedAt: string; openingCash: number
  closedAt: string | null
  expectedCash: number | null; countedCash: number | null
  difference: number | null; notes: string | null
}

type StockMovement = {
  id: string; productId: string; productName: string
  delta: number; resultingStock: number; reason: StockReason
  saleGroupId: string | null; note: string | null; createdAt: string
}

// src/actions/products.ts
getProducts(opts?: { includeInactive?: boolean }): Promise<Product[]>
createProduct(input: ProductInput): Promise<ActionResult<Product>>
updateProduct(id: string, input: Partial<Omit<ProductInput, 'stockQuantity'>>)
  : Promise<ActionResult<Product>>
setProductActive(id: string, isActive: boolean): Promise<ActionResult<Product>>
adjustStock(id: string, input: { delta: number;
            reason: 'restock' | 'adjustment' | 'loss'; note?: string })
  : Promise<ActionResult<Product>>

// src/actions/sales.ts
registerSale(input: { saleGroupId: string; paymentMethod: PaymentMethod;
                      items: { productId: string; quantity: number }[] })
  : Promise<ActionResult<{ saleGroupId: string; total: number }>>
getSales(opts?: { from?: string; to?: string }): Promise<SaleLine[]>

// src/actions/stock.ts
getStockMovements(opts?: { productId?: string; reason?: StockReason;
                           from?: string; to?: string }): Promise<StockMovement[]>

// src/actions/cash.ts
getOpenCashSession(): Promise<CashSession | null>
openCashSession(input: { openingCash: number }): Promise<ActionResult<CashSession>>
getCashSummary(sessionId?: string): Promise<ActionResult<CashSummary>>   // sin id: la abierta
closeCashSession(input: { countedCash: number; notes?: string })
  : Promise<ActionResult<{ session: CashSession; summary: CashSummary }>>
getCashSessions(opts?: { from?: string; to?: string }): Promise<CashSession[]>
```

## Fuera de alcance

- Anulación de ventas.
- Retiros o gastos de caja durante el turno.
- Pagos divididos entre dos medios.
- Integración con pasarelas de pago.

Sin los dos primeros, un cobro mal cargado o un pago a un proveedor desde la caja aparecen como diferencia en el cierre y deben aclararse en las notas.
