# Rol

Sos Senior Backend Engineer. Vas a implementar la capa de datos e infraestructura de una app de kiosco y stock para gimnasios (barras proteicas, bebidas energéticas, suplementos). Otro ingeniero construye la UI en paralelo contra el contrato definido más abajo: respetá nombres, firmas y tipos exactamente.

# Stack

- Next.js (App Router, TypeScript estricto), última versión estable. Antes de escribir código, verificá la versión instalada y usá sus convenciones actuales (por ejemplo, si el archivo de interceptación de requests es `proxy.ts` o `middleware.ts`, y si `cookies()` y `params` son asíncronos). No asumas APIs de versiones viejas.
- Supabase (Postgres, Auth, Storage) con `@supabase/ssr`. Usá el esquema de claves vigente del proyecto (publishable/secret o anon/service_role) y documentalo en `.env.example`.
- Zod para validación. Sin ORM.

# Prioridad del sistema

"Zero-fail": nunca stock negativo, nunca una venta duplicada, nunca una venta parcial, nunca una venta fuera de una caja. Ante la duda entre simplicidad y corrección transaccional, elegí corrección.

# Reglas de negocio

- Toda la app requiere sesión. Hay dos roles: `kiosk` (vende, abre y cierra caja) y `admin` (además gestiona productos, stock e historiales).
- Hay una sola caja abierta a la vez. Sin caja abierta no se puede vender.
- Cada cobro tiene un único medio de pago: efectivo, QR, transferencia o tarjeta.
- El precio de venta se lee de la base; nunca viene del cliente.
- El stock solo cambia por venta, por alta de producto (stock inicial) o por ajuste con motivo. La edición de un producto no modifica stock.
- Los productos no se borran: se archivan con `is_active`.

# Entregable 1: migración SQL (`supabase/migrations/0001_init.sql`)

## Tablas

`products`:
- id uuid pk default gen_random_uuid()
- name text not null, description text
- category text not null, check in ('bars','drinks','supplements','other')
- price numeric(10,2) not null check (price >= 0)
- stock_quantity integer not null default 0 check (stock_quantity >= 0)
- image_url text
- serving_size text
- calories integer, protein numeric(5,1), carbs numeric(5,1), fats numeric(5,1): todos nullable y con check >= 0, porque hay productos sin información nutricional
- is_active boolean not null default true
- created_at timestamptz not null default now()
- updated_at timestamptz not null default now(), mantenido por trigger

`cash_sessions`:
- id uuid pk default gen_random_uuid()
- status text not null, check in ('open','closed')
- opened_by uuid not null, opened_at timestamptz not null default now()
- opening_cash numeric(10,2) not null check (opening_cash >= 0)
- closed_by uuid, closed_at timestamptz
- expected_cash numeric(10,2), counted_cash numeric(10,2), difference numeric(10,2)
- notes text
- Índice único parcial que garantice una sola fila con status = 'open'

`sale_groups` (cabecera del cobro):
- id uuid pk: es el sale_group_id que envía el cliente; la idempotencia se apoya en esta pk
- cash_session_id uuid not null references cash_sessions(id)
- payment_method text not null, check in ('cash','qr','transfer','card')
- total numeric(10,2) not null
- sold_by uuid not null (auth.uid())
- sold_at timestamptz not null default now()

`sales` (una fila por línea de carrito):
- id uuid pk default gen_random_uuid()
- sale_group_id uuid not null references sale_groups(id)
- product_id uuid not null references products(id) on delete restrict
- quantity integer not null check (quantity > 0)
- unit_price numeric(10,2) not null (precio al momento de la venta)
- total_price numeric(10,2) not null
- sold_at timestamptz not null default now()
- unique (sale_group_id, product_id)

`stock_movements` (solo inserción):
- id uuid pk default gen_random_uuid()
- product_id uuid not null references products(id)
- delta integer not null check (delta <> 0)
- resulting_stock integer not null check (resulting_stock >= 0)
- reason text not null, check in ('initial','sale','restock','adjustment','loss')
- sale_group_id uuid references sale_groups(id), nullable
- note text
- created_by uuid not null, created_at timestamptz not null default now()
- Sin UPDATE ni DELETE para ningún rol

## Índices

- products(category) filtrado por is_active
- sales(sold_at desc), sales(product_id), sales(sale_group_id)
- sale_groups(cash_session_id), sale_groups(sold_at desc)
- stock_movements(product_id, created_at desc), stock_movements(created_at)

## Funciones

Todas transaccionales, con search_path fijo, EXECUTE revocado a public y anon y otorgado solo a authenticated. Cada una valida el rol internamente. Ante cualquier fallo abortan todo con un error estructurado que permita identificar el código y, cuando corresponda, el product_id y el stock disponible.

`register_sale(p_sale_group_id uuid, p_payment_method text, p_items jsonb)`:
- p_items es un array de { product_id, quantity }.
- Idempotencia: si ya existe un sale_group con ese id, devolvé el resultado existente sin volver a descontar stock.
- Exige una caja abierta; si no hay, error NO_OPEN_CASH_SESSION. Bloqueá la fila de la caja abierta de modo que una venta y un cierre simultáneos no se pisen: la venta entra antes del cierre o es rechazada, nunca queda fuera del resumen.
- Bloqueá las filas de products con SELECT ... FOR UPDATE en orden determinístico (por id) para evitar deadlocks.
- Validá: producto existente y activo (PRODUCT_NOT_FOUND), quantity entero > 0 (VALIDATION), stock suficiente (INSUFFICIENT_STOCK), medio de pago válido.
- Inserta la cabecera en sale_groups asociada a la caja abierta, las líneas en sales, descuenta stock y registra un stock_movement con reason 'sale' por cada línea.
- Devuelve sale_group_id, total y las líneas insertadas.
- Roles permitidos: kiosk y admin.

`adjust_stock(p_product_id uuid, p_delta integer, p_reason text, p_note text)`:
- Bloquea la fila, valida que el stock resultante no sea negativo, actualiza y registra el movimiento.
- Motivos permitidos: restock, adjustment, loss.
- Solo admin.

Alta de producto: si el stock inicial es mayor a 0, registra un movimiento 'initial' en la misma transacción. Resolvelo con una función o con un trigger, y explicá cuál elegiste.

`open_cash_session(p_opening_cash numeric)`:
- Falla con CASH_SESSION_ALREADY_OPEN si ya hay una abierta.
- Roles permitidos: kiosk y admin.

`close_cash_session(p_counted_cash numeric, p_notes text)`:
- Calcula expected_cash (opening_cash + ventas en efectivo de la sesión) y difference (counted_cash - expected_cash), guarda los valores como registro definitivo y cierra.
- Falla con NO_OPEN_CASH_SESSION si no hay caja abierta.
- Roles permitidos: kiosk y admin.

`cash_session_summary(p_session_id uuid)`:
- Devuelve cantidad de ventas, total por medio de pago, total general y efectivo esperado.
- Sin id, resume la caja abierta. El rol kiosk solo puede consultar la caja abierta; admin puede consultar cualquiera.

## Blindaje del stock

Ningún rol puede modificar products.stock_quantity con un UPDATE directo. Resolvelo con permisos por columna o con un mecanismo equivalente y explicá cuál elegiste. Las funciones que lo modifican corren con los privilegios necesarios.

# Entregable 2: Auth y RLS

- Rol en `app_metadata.role`: 'kiosk' o 'admin'. Leelo desde el JWT (app_metadata, nunca user_metadata).
- RLS habilitado en todas las tablas.
- products: SELECT para authenticated (kiosk ve solo is_active = true; admin ve todo). INSERT y UPDATE solo admin. Sin DELETE para nadie.
- sale_groups y sales: SELECT solo admin. Sin escrituras directas: las ventas entran exclusivamente por register_sale.
- cash_sessions: admin lee todas; kiosk lee solo la abierta. Sin escrituras directas.
- stock_movements: SELECT solo admin. Sin escrituras directas.
- El resumen de la caja abierta que necesita el rol kiosk se obtiene por la función, no por lectura directa de sale_groups.
- Incluí un script o instrucciones para crear los dos usuarios iniciales y asignarles el rol.

# Entregable 3: Storage

- Bucket `product-images`, lectura pública, límite 5 MB, MIME permitidos: image/jpeg, image/png, image/webp.
- Políticas: subir, reemplazar y borrar solo admin.
- Convención de ruta: `products/{product_id}/{uuid}.webp`.
- La subida la hace el navegador directo a Storage con el cliente autenticado; no pasa por server actions, por el límite de tamaño de cuerpo.
- Al reemplazar una imagen, la action que actualiza image_url debe borrar el archivo anterior.

# Entregable 4: código Next.js

- `src/lib/supabase/client.ts`, `server.ts` y `admin.ts` (este último server-only, con la clave secreta; usalo solo donde sea indispensable).
- Archivo de interceptación (proxy o middleware): refresca sesión, redirige a /login sin sesión y bloquea /admin/* si el rol no es admin.
- `src/types/database.ts` (tipos de Supabase) y `src/types/domain.ts` (tipos del contrato).
- `src/lib/validation.ts` con esquemas Zod compartidos con el frontend.
- Server actions en `src/actions/products.ts`, `sales.ts`, `stock.ts` y `cash.ts` según el contrato.

Reglas para las actions:
- Cada una valida con Zod y verifica el rol en el servidor.
- Nunca lanzan excepciones hacia el cliente: devuelven ActionResult con mensajes en español listos para mostrar.
- Llaman a revalidatePath sobre las rutas afectadas (/kiosk, /admin/inventory, /admin/stock-movements, /admin/cash, /admin/sales).
- El mapeo de snake_case de la base a camelCase se hace en un único lugar.
- adjustStock y registerSale delegan en las funciones SQL; no leen y luego escriben desde Node.
- updateProduct ignora o rechaza cualquier intento de modificar stock.

# Contrato (no modificar)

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

Permisos por action: getProducts, registerSale, getOpenCashSession, openCashSession, closeCashSession y getCashSummary de la caja abierta admiten kiosk y admin. Todas las demás son solo admin.

# Fuera de alcance

No construyas componentes de UI ni páginas, salvo un /login mínimo si lo necesitás para probar. No implementes anulación de ventas, retiros o gastos de caja durante el turno, pagos divididos, integración con pasarelas de pago, clientes ni reportes.

# Verificación antes de entregar

1. Dos llamadas concurrentes a register_sale por la última unidad: una sola tiene éxito.
2. La misma llamada repetida con igual sale_group_id no descuenta stock dos veces.
3. Un carrito con un ítem sin stock no registra ninguna línea ni cabecera.
4. Un usuario kiosk no puede leer sales ni sale_groups, editar products, leer stock_movements ni subir al bucket.
5. Vender sin caja abierta devuelve NO_OPEN_CASH_SESSION y no toca el stock.
6. Abrir una segunda caja falla con CASH_SESSION_ALREADY_OPEN.
7. Tras varias ventas con distintos medios, el resumen coincide con la suma manual y expected_cash considera solo efectivo.
8. Para cada producto, stock_quantity es igual a la suma de sus deltas en stock_movements. Entregá la consulta que lo comprueba.
9. Un UPDATE directo de stock_quantity con rol admin es rechazado.
10. Una venta concurrente con el cierre queda dentro del resumen o es rechazada.

Incluí los scripts o consultas SQL con los que probaste cada punto e informá qué ejecutaste realmente y qué no pudiste ejecutar.

# Formato de entrega

- Archivos completos con su ruta.
- `.env.example`.
- README corto con los pasos de setup: crear proyecto, correr la migración, crear usuarios, variables de entorno.
- Sección final "Observaciones" con los supuestos tomados. Si alguna parte del contrato te parece incorrecta, implementala igual y señalalo ahí.
