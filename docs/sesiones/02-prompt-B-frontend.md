# Rol

Sos Senior Frontend Engineer. Vas a construir la UI de una app de kiosco y stock para gimnasios (barras proteicas, bebidas energéticas, suplementos). El backend (Supabase y server actions) lo implementa otro ingeniero contra el contrato definido más abajo. No lo reescribas: importá las actions desde `@/actions/*` y los tipos desde `@/types/domain`. Si todavía no existen, creá stubs con datos de ejemplo que respeten las firmas exactas, en archivos claramente marcados como temporales.

# Stack

- Next.js (App Router, TypeScript estricto), última versión estable. Verificá la versión instalada y usá sus convenciones actuales.
- Tailwind CSS en la versión instalada; respetá su forma de configuración.
- Zustand con persist para el carrito.
- Zod para formularios, con los esquemas de `@/lib/validation`.
- Sin librerías de componentes pesadas. Primitivas propias en `src/components/ui`.

# Contexto de uso

Pantalla táctil o tablet en el mostrador de un gimnasio, operada de pie y con apuro. Idioma de toda la interfaz: español (Argentina). Moneda: pesos argentinos, formateados con Intl y locale es-AR. El objetivo comercial es que la foto y los valores nutricionales vendan el producto.

# Reglas de negocio

- Toda la app requiere sesión. Hay dos roles: `kiosk` (vende, abre y cierra caja) y `admin` (además gestiona productos, stock e historiales).
- Hay una sola caja abierta a la vez. Sin caja abierta no se puede vender.
- Cada cobro tiene un único medio de pago.
- El total que muestra el carrito es informativo; el servidor calcula el definitivo.
- El stock solo cambia por venta, por alta de producto (stock inicial) o por ajuste con motivo. La edición de un producto no modifica stock.
- Los productos no se borran: se archivan y se reactivan.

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

Etiquetas en la interfaz:
- Categorías: bars = Barras, drinks = Bebidas, supplements = Suplementos, other = Otros.
- Medios de pago: cash = Efectivo, qr = QR, transfer = Transferencia, card = Tarjeta.
- Motivos de stock: initial = Stock inicial, sale = Venta, restock = Reposición, adjustment = Ajuste, loss = Pérdida o vencimiento.

Imágenes: bucket público `product-images`, ruta `products/{product_id}/{uuid}.webp`.

# Vista 1: Kiosco POS (`/kiosk`)

## Caja

- Al entrar, consultá getOpenCashSession. Si no hay caja abierta, en lugar de la grilla mostrá una pantalla "Abrir caja" con el monto inicial de efectivo (teclado numérico grande) y confirmación.
- Con caja abierta, un indicador discreto muestra la hora de apertura y da acceso a "Cerrar caja".
- Cierre: pantalla con el resumen de getCashSummary (cantidad de ventas, total por medio de pago, total general, efectivo esperado), un campo para el efectivo contado, la diferencia calculada en vivo (sobrante o faltante, con color), notas opcionales y confirmación explícita, porque es irreversible. Si hay ítems en el carrito, avisá antes de cerrar.
- Después de cerrar: comprobante del cierre con todos los valores y una versión imprimible con estilos de impresión. Luego vuelve a "Abrir caja".
- Si registerSale devuelve NO_OPEN_CASH_SESSION (otra persona cerró la caja), conservá el carrito y llevá a "Abrir caja".

## Grilla de productos

Layout de dos zonas: grilla de productos y carrito lateral fijo a la derecha. En pantallas angostas, el carrito es un panel inferior desplegable.

- Pestañas de categoría más "Todos", y un buscador por nombre.
- Tarjeta de producto: foto grande con relación de aspecto fija (placeholder cuidado si no hay imagen), nombre, precio destacado y badges nutricionales: kcal, proteína, carbohidratos y grasas, con la porción como referencia.
- La proteína es el badge de mayor jerarquía visual. Si un valor es null, no se muestra ese badge; si los cuatro son null, se omite la fila sin dejar hueco.
- Toda la tarjeta es el área táctil para agregar. Mínimo 44 px en cualquier control. Feedback inmediato al tocar.
- Estados de stock: "Últimas N" cuando quedan 5 o menos; "Sin stock" con la tarjeta deshabilitada y atenuada cuando es 0.
- Usá next/image con tamaños correctos y configurá el dominio de Supabase.

## Carrito

- Líneas con miniatura, nombre, precio unitario, controles +/- grandes, subtotal y quitar. La cantidad no puede superar el stock conocido.
- Total siempre visible y botón "Cobrar" dominante. Botón para vaciar, con confirmación.

## Checkout

- Diálogo de confirmación con el resumen del carrito.
- Medio de pago obligatorio, con cuatro botones grandes: Efectivo, QR, Transferencia, Tarjeta. "Cobrar" queda deshabilitado hasta elegir.
- Para efectivo, campo opcional "Paga con" con accesos rápidos a billetes habituales y cálculo del vuelto. No admite un monto menor al total. Es una ayuda visual: no se envía al servidor.
- Al abrir el diálogo se genera un saleGroupId (crypto.randomUUID) que se reutiliza en cada reintento y se renueva solo después de una venta exitosa.
- El botón se deshabilita mientras la venta está en curso.
- Éxito: confirmación clara con total y medio de pago, carrito vacío y grilla con stock actualizado.
- Error INSUFFICIENT_STOCK: marcar la línea afectada, ajustar su cantidad a availableStock (o quitarla si es 0) y explicar qué cambió. El resto del carrito se conserva.
- Error de red o UNKNOWN: mensaje con opción de reintentar, sin perder el carrito.

# Estado

- `src/stores/cart.ts`: Zustand con persist en localStorage. Cada ítem guarda productId, quantity y una copia de name, price e imageUrl solo para mostrar. Acciones: add, increment, decrement, setQuantity, remove, clear. Selectores para total y cantidad de ítems.
- El store no persiste el medio de pago: se elige en cada cobro.
- Evitá errores de hidratación: el carrito se renderiza recién cuando el store terminó de rehidratar.
- Los productos y la caja abierta vienen de Server Components y se pasan por props. No los copies al store.
- Al montar, reconciliá el carrito contra los productos actuales: quitar inactivos, recortar cantidades y actualizar el precio mostrado.

# Vista 2: Admin Inventario (`/admin/inventory`)

## Tabla

- Columnas: miniatura, nombre, categoría, precio, stock, estado y acciones.
- Búsqueda, filtro por categoría y opción para ver archivados. Stock bajo resaltado.
- Ajuste rápido desde la fila, limitado a Reposición (sumar unidades).
- Cada producto tiene acceso a su historial de movimientos.
- Archivar y reactivar con setProductActive, con confirmación. No hay borrado.

## Alta y edición

- Panel lateral o diálogo con formulario validado por Zod: nombre, descripción, categoría, precio, porción, calorías, proteína, carbohidratos, grasas. Errores por campo, en español.
- En el alta, el campo de stock se llama "Stock inicial".
- En la edición, el stock es un dato de solo lectura con un acceso a "Ajustar stock". El formulario no envía stockQuantity.
- Vista previa de cómo queda la tarjeta en el kiosco mientras se edita.

## Imagen

- Selector con arrastrar y soltar, y captura desde cámara en móviles. Vista previa.
- Redimensionado en el navegador a un máximo de 800 px y conversión a WebP antes de subir.
- Subida directa a Supabase Storage con el cliente autenticado, con estado de progreso.
- Se rechazan archivos que no sean imagen o que superen 5 MB, con mensaje claro.
- Al guardar se envía la URL resultante en imageUrl.

## Ajustar stock

- Diálogo con tipo, cantidad, nota opcional y vista previa del stock resultante.
- Tipos: Reposición suma; Pérdida o vencimiento resta; Ajuste admite ambos signos.
- No permite dejar el stock negativo.

# Otras pantallas de Admin

- `/admin/stock-movements`: tabla con fecha, producto, motivo, variación (con signo y color), stock resultante y nota. Filtros por producto, motivo y rango de fechas.
- `/admin/cash`: historial de cajas con apertura, cierre, total vendido, efectivo esperado, contado y diferencia resaltada cuando no es cero. El detalle de cada caja muestra el desglose por medio de pago.
- `/admin/sales`: historial de ventas agrupado por cobro, con fecha, medio de pago, líneas y total. Filtro por rango de fechas.

# Pantallas generales

- `/login`: email y contraseña con Supabase Auth, y redirección según rol (kiosk a /kiosk; admin puede ir a ambas áreas).
- Navegación: desde el kiosco, un acceso discreto a Admin visible solo para rol admin; en Admin, menú con Inventario, Movimientos de stock, Cajas y Ventas, y un botón para volver al kiosco.
- `loading.tsx` y `error.tsx` en cada ruta, con skeletons para la grilla y las tablas.

# Dirección visual

Diseño propio y con intención, no una plantilla genérica. Buscá una estética deportiva y energética, con una paleta acotada, tipografía con carácter para precios y títulos, y alto contraste para leer a distancia. Definí los tokens (colores, radios, espaciados) en un único lugar. Las fotos de producto son las protagonistas. Animaciones breves y solo donde aporten feedback. Respetá prefers-reduced-motion, foco visible y contraste AA.

# Fuera de alcance

No escribas SQL, políticas RLS ni la lógica interna de las server actions. No implementes anulación de ventas, retiros o gastos de caja durante el turno, pagos divididos, integración con pasarelas de pago, clientes ni reportes.

# Verificación antes de entregar

1. Agregar, modificar cantidades, recargar la página y comprobar que el carrito persiste sin errores de hidratación.
2. Doble toque en "Cobrar" produce una sola llamada a registerSale.
3. Simular INSUFFICIENT_STOCK y comprobar que la línea se ajusta sola.
4. Producto sin imagen y sin datos nutricionales se ve correcto.
5. Subida de una foto grande de celular: se reduce y queda visible en la tarjeta.
6. Layout correcto en tablet horizontal, tablet vertical y celular.
7. Sin caja abierta no se puede llegar a la grilla ni cobrar.
8. No se puede cobrar sin elegir medio de pago.
9. El vuelto se calcula bien y no admite un "Paga con" menor al total.
10. La diferencia del cierre se actualiza al tipear y el comprobante se imprime en una sola hoja.
11. El formulario de edición no envía stockQuantity.

Informá qué probaste realmente y qué quedó sin probar.

# Formato de entrega

- Archivos completos con su ruta, agrupados por carpeta.
- Sección final "Observaciones" con los supuestos tomados y cualquier desajuste detectado con el contrato.
