# Handoff: Kiosco One Wellness Club

Guía para que cualquier socio entienda la app y pueda modificarla sin romper lo que ya funciona. Si vas a cambiar algo, leé primero las secciones "Reglas que no se rompen" y "Cómo hacer los cambios más comunes".

## 1. Qué es

Punto de venta y control de stock para el kiosco del gimnasio One Wellness Club (Mar del Plata). Se usa en una tablet de mostrador y en celulares del personal. Vende bebidas, snacks y suplementos, con foto y valores nutricionales para ayudar a vender.

El requisito central es **cero fallas**: nunca stock negativo, nunca una venta duplicada, nunca una venta a medias, nunca una venta fuera de una caja abierta.

## 2. Qué hace

**Kiosco (`/kiosk`)**
- **Caja:** sin caja abierta no se puede vender. Se abre con un monto inicial de efectivo y se cierra contando el efectivo; el sistema calcula el esperado y la diferencia, y emite un comprobante imprimible. Se elige qué empleado la abre y cuál la cierra (obligatorio si hay empleados activos); queda en el comprobante y en el historial con el nombre de ese momento. Después del comprobante se elige entre abrir el próximo turno o terminar por hoy (la caja queda cerrada y no se pide abrir otra).
- **Venta:** grilla de productos por categoría con buscador, carrito lateral y cobro con un único medio de pago por venta (efectivo o transferencia; QR y tarjeta quedan solo en el historial de ventas anteriores). En efectivo calcula el vuelto.
- **Venta al personal:** modo aparte, marcado con una banda celeste fija. Se elige el empleado de una lista, se cobra a precio de costo y se anota a su cuenta. No entra dinero a la caja: el cierre lo muestra en una línea aparte. Después de cada venta al personal, el kiosco vuelve solo al modo normal.

**Administración (`/admin`, solo rol admin)**
- **Inventario:** lista ordenada por stock, de menor a mayor; alta y edición de productos con foto (incluida la cámara del celular), nutrición, precio y costo. El stock no se edita: se ajusta con motivo (reposición, ajuste, pérdida o vencimiento). Los productos no se borran: se archivan.
- **Movimientos de stock:** historial de cada cambio de stock, con su motivo.
- **Cajas:** historial de aperturas y cierres, con desglose por medio de pago.
- **Ventas:** historial agrupado por cobro, con filtro por tipo (venta o personal).
- **Personal:** empleados, consumo, liquidaciones y saldo de cada uno. Una liquidación es un registro administrativo y no mueve la caja.

**Roles**
- `kiosk`: vende, abre y cierra caja.
- `admin`: además gestiona productos, stock, personal e historiales.

## 3. Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router, server actions, Cache Components activado) |
| UI | React 19, Tailwind CSS 4 (tokens en CSS, sin `tailwind.config`) |
| Base de datos y auth | Supabase: Postgres con funciones SQL y RLS, Auth por email y contraseña, Storage para fotos |
| Estado del carrito | Zustand con persistencia en `localStorage` |
| Validación | Zod 4 |
| Despliegue | Netlify Free + Supabase Free, ambos en Ohio, `us-east-2` (ver `docs/DESPLIEGUE.md`) |
| Celulares | PWA instalable, sin service worker |

**Atención:** Next.js 16 cambia convenciones respecto de versiones anteriores. El control de acceso vive en `src/proxy.ts` (antes `middleware.ts`), y `cookies()`, `params` y `searchParams` son asíncronos. Ante la duda, consultá la documentación que viene en `node_modules/next/dist/docs/`.

## 4. Arquitectura

```
Navegador (tablet / celular)
   │  Server Components leen datos · Client Components llaman server actions
   ▼
Next.js (Netlify)
   ├─ src/proxy.ts ............ sesión y permisos por ruta
   ├─ src/actions/*.ts ........ server actions: validan con Zod, verifican rol, nunca lanzan
   └─ src/lib/supabase/* ...... clientes de Supabase (navegador, servidor, admin)
   ▼
Supabase
   ├─ Funciones SQL ........... toda escritura de ventas, stock y caja pasa por acá
   ├─ RLS ..................... permisos por rol leídos del JWT (app_metadata.role)
   └─ Storage ................. bucket público product-images
```

### Por qué así

- **La lógica crítica está en la base, no en Node.** `register_sale` es una sola transacción que bloquea la caja abierta y las filas de productos, valida stock, toma el precio de la base y registra los movimientos. Dos toques simultáneos o un reintento por red no pueden sobrevender ni duplicar.
- **Idempotencia:** el cliente genera un `saleGroupId` por intento de cobro y lo reutiliza en los reintentos. Si la venta ya se registró, la base devuelve el resultado original.
- **El precio nunca viene del cliente:** el total del carrito es informativo; el servidor calcula el definitivo.
- **El stock está blindado:** ningún rol puede hacer `UPDATE` directo sobre `products.stock_quantity`. Solo cambian el stock las funciones `create_product`, `adjust_stock` y `register_sale`, y cada cambio queda en `stock_movements`.

### Modelo de datos

| Tabla | Contenido |
|---|---|
| `products` | Nombre, categoría, precio, costo, stock, foto, porción, kcal, proteína, carbohidratos, grasas, activo |
| `cash_sessions` | Cajas: apertura, cierre, efectivo inicial, esperado, contado y diferencia. Solo una abierta a la vez |
| `sale_groups` | Cabecera de cada cobro: tipo (`regular` o `staff`), medio de pago o empleado, total, caja |
| `sales` | Líneas de cada cobro, con precio unitario histórico |
| `stock_movements` | Registro de solo inserción de cada cambio de stock y su motivo |
| `staff_members` | Empleados (se desactivan, no se borran) |
| `staff_settlements` | Liquidaciones de saldo de empleados, solo inserción |

Funciones SQL principales: `create_product`, `adjust_stock`, `register_sale`, `open_cash_session`, `close_cash_session`, `cash_session_summary`, `register_staff_settlement`, `staff_accounts`.

## 5. Mapa del repositorio

| Ruta | Qué hay |
|---|---|
| `supabase/migrations/` | `0001_init.sql` (base), `0002_staff_sales.sql` (venta al personal) y `0003_cash_staff.sql` (empleado que abre y cierra la caja). Se aplican en orden |
| `supabase/tests/` | Pruebas contra un Postgres real, incluidas pruebas de concurrencia |
| `src/types/domain.ts` | **Contrato** de tipos entre backend y frontend |
| `src/lib/validation.ts` | Esquemas Zod compartidos |
| `src/lib/mappers.ts` | Único lugar donde se traduce snake_case de la base a camelCase |
| `src/lib/errors.ts` | Códigos de error y mensajes en español |
| `src/lib/action-utils.ts` | Sesión, guardas de rol, rutas y revalidación |
| `src/lib/format.ts` | Etiquetas en pantalla y formato de moneda y fechas (es-AR) |
| `src/lib/cart-logic.ts`, `sale-flow.ts`, `staff-logic.ts`, `stock-logic.ts` | Lógica pura, probada por separado |
| `src/actions/` | Server actions: `products`, `sales`, `stock`, `cash`, `staff`, `auth` |
| `src/stores/cart.ts` | Store del carrito |
| `src/components/kiosk/` | Pantallas del kiosco |
| `src/components/admin/` | Pantallas de administración |
| `src/components/ui/` | Componentes base: botón, diálogo, campos, badges, marca |
| `src/components/dev/` | Modo demostración con datos en memoria (solo desarrollo) |
| `src/app/globals.css` | **Todos los tokens de diseño** |
| `data/` | Catálogo inicial (`catalogo.csv`), revisión pendiente y fotos |
| `scripts/` | Pruebas, creación de usuarios, carga del catálogo, fotos, backups e íconos |
| `docs/DESPLIEGUE.md` | Guía paso a paso para publicar |
| `netlify.toml` | Build de Netlify y adaptador de Next.js. Sin el adaptador, todas las rutas dan 404 |
| `docs/sesiones/` | Documentos de arquitectura y prompts con los que se construyó la app |

## 6. Cómo correrla

Requiere Node 20.9 o superior. En PowerShell de Windows usá `npm.cmd` en lugar de `npm`.

| Comando | Para qué |
|---|---|
| `npm install` | Instalar dependencias |
| `npm run demo` | Ver la app sin Supabase, con datos de ejemplo, en `http://localhost:3000/dev/demo` |
| `npm run dev` | Desarrollo contra Supabase real (requiere `.env.local`, ver `.env.example`) |
| `npm run build` | Compilación de producción |
| `npm run lint` | Lint |
| `npm run test:units` | Validaciones y mappers |
| `npm run test:ui` | Lógica de carrito, cobro, stock y personal |
| `npm run test:db` | Funciones SQL y permisos contra un Postgres local (ver README) |
| `npm run create-users` | Crear los usuarios kiosk y admin en Supabase |
| `npm run seed:products` | Cargar el catálogo de `data/` (simula salvo que agregues `--confirmar`) |
| `npm run fotos:descargar` | Descargar y normalizar las fotos del catálogo |
| `npm run backup:images` | Respaldar las fotos del bucket (los backups de Supabase no las incluyen) |

El modo demostración vive en `/dev/demo`, funciona solo en desarrollo con `npm run demo` y responde 404 en producción.

## 7. Reglas que no se rompen

**Datos y seguridad**
1. **No edites migraciones ya aplicadas.** Todo cambio de base va en una migración nueva (`0004_...sql`), aplicable sobre datos existentes.
2. **Las ventas, el stock y la caja solo cambian por funciones SQL.** No escribas directo en `sale_groups`, `sales`, `cash_sessions`, `stock_movements` ni `products.stock_quantity`.
3. **El precio y el costo se leen de la base**, nunca del cliente.
4. **El rol se lee de `app_metadata`** del JWT, nunca de `user_metadata`.
5. **La clave secreta de Supabase no llega al navegador:** nada con `'use client'` ni con prefijo `NEXT_PUBLIC_` la usa. No se carga en Netlify; solo la usan los scripts locales.
6. **Nada se borra:** productos y empleados se archivan o desactivan.

**Código**
7. **Las server actions nunca lanzan:** devuelven `ActionResult` con un mensaje en español. Los `get*` devuelven `[]` o `null` ante error.
8. **El contrato es `src/types/domain.ts`.** Si cambiás una firma, actualizá tipos, validación, mappers, actions, UI y demo en el mismo cambio.
9. **La UI recibe las actions por inyección** (`KioskActions`, `InventoryActions`, `StaffActions`). Toda action nueva que use la UI se suma a esos objetos y tiene su versión en memoria en `src/components/dev/DemoHarness.tsx`, para que el demo siga funcionando.
10. **Cache Components:** todo lo que lea sesión o datos dinámicos va dentro de `<Suspense>`.
11. **Sin recursos remotos en el build:** las fuentes vienen de paquetes `@fontsource`.
12. **Sin service worker que guarde datos:** en una caja, mostrar precios o stock viejos es peor que mostrar un error. Sin conexión, la app lo avisa y no deja cobrar.

**Antes de subir un cambio:** `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:units` y `npm run test:ui`. Si tocaste SQL, también `npm run test:db`.

## 8. Reglas de diseño

La identidad sigue la marca One Wellness Club: monocromática, sobria y premium. El detalle está en `docs/sesiones/06-marca-one-wellness.md`.

**Tokens** (todos en `@theme` de `src/app/globals.css`; no escribas colores hexadecimales en los componentes)

| Token | Valor | Uso |
|---|---|---|
| `ink` | `#0c0c0c` | Fondo |
| `panel`, `panel-2`, `panel-3` | `#1a1a1a`, `#232323`, `#2f2f2f` | Superficies |
| `line` | `#3d3d3d` | Bordes decorativos |
| `edge` | `#707070` | Bordes de campos de formulario |
| `fg` | `#ededed` | Texto principal |
| `muted` | `#a6a6a6` | Texto secundario |
| `volt` / `volt-ink` | `#f2f2f2` / `#0c0c0c` | Acción principal: botón claro con texto negro |
| `flame` | `#d9a441` | Avisos (últimas unidades, diferencias) |
| `danger` | `#e0807a` | Errores |
| `staff` / `staff-ink` | `#8db6d0` / `#0a1218` | Exclusivo del modo venta al personal |

Los nombres `volt` y `volt-ink` son históricos (antes eran verde eléctrico). No los renombres: se usan en todo el proyecto.

**Tipografía**
- **Playfair Display:** títulos, precios y montos, sin itálica y nunca por debajo de 18 px. Las cifras usan números alineados.
- **Montserrat:** texto, rótulos, botones y pestañas; rótulos en mayúsculas chicas con interletrado amplio.

**Forma**
- Botones, campos y pestañas en píldora (`rounded-full`).
- Tarjetas con radio moderado y borde fino, sin sombras de color.

**Marca**
- Firma de texto "ONE / WELLNESS CLUB" y monograma "O" como marca de agua, en `src/components/ui/Brand.tsx`.
- No hay logo en archivo: no dibujes ni imites un isotipo.

**Fotos de producto**
- Lienzo blanco 5:4 de 800×640, producto recortado y centrado. El script `fotos:descargar` las deja así.

**Legibilidad (el kiosco se usa de pie y con apuro)**
- Contraste AA como mínimo.
- Controles táctiles de 44 px como mínimo (token `touch`).
- Escala: todo va en `rem`. Con mouse la raíz baja a 13 px (14,5 px desde 1760 px de ancho) para que entre más en PC; en pantallas táctiles queda en 16 px. Se ajusta solo en `html`, en `globals.css`.
- Precio y total son lo más grande de la pantalla.
- Foco visible y respeto de `prefers-reduced-motion`.

**Seguridad visual**
- El modo venta al personal tiene que ser inconfundible: color `staff` más banda fija, ícono, borde punteado y rótulo. No lo simplifiques.
- Los estados (sin stock, últimas unidades, medio de pago elegido) no dependen solo del color.

## 9. Cómo hacer los cambios más comunes

| Cambio | Dónde |
|---|---|
| Un color, radio o fuente | Token en `src/app/globals.css` |
| Un texto o etiqueta en pantalla | Componente correspondiente, o `src/lib/format.ts` para categorías, medios de pago y motivos |
| Un campo nuevo en productos | Migración nueva, `domain.ts`, `database.ts`, `validation.ts`, `mappers.ts`, actions, formulario de admin, tarjeta del kiosco, `demo-data.ts` |
| Una pantalla nueva de admin | `src/app/admin/<ruta>/` con `page`, `loading` y `error`, entrada en `ROUTES` y en `AdminNav` |
| Una regla de negocio de ventas o stock | Función SQL en una migración nueva, con su prueba en `supabase/tests/verify.ts` |
| Cargar productos en cantidad | Completar `data/catalogo.csv` y correr `npm run seed:products` |

## 10. Estado y pendientes

**Hecho:** toda la funcionalidad descrita, la marca, la PWA, la guía de despliegue y las pruebas (base de datos con Postgres real, lógica de UI y recorridos en el modo demostración).

**Publicado para pruebas (14/12/2026)**
- **Sitio:** <https://kiosco-gym.netlify.app>. Es privado: Netlify pide la cuenta del equipo antes de mostrar el login de la app.
- **Repositorio:** es **público**, porque Netlify Free bloquea los commits de quien no es miembro del equipo si es privado. No subas claves, contraseñas, ventas ni datos de empleados.
- **Base:** proyecto `kiosco-gym` de Supabase, con las migraciones `0001` y `0002` aplicadas (la `0003` se aplica antes de publicar la versión que registra el empleado de la caja) y el registro público desactivado.
- **Región:** Netlify Free ejecuta el servidor en Ohio, y por eso la base está ahí: cada acción hace varias consultas seguidas. Si el servidor se muda a São Paulo, hay que mudar también la base, con un proyecto nuevo y migración de datos.
- **Datos de prueba:** un usuario por rol, 17 productos del catálogo con precio, costo y stock **ficticios**, y tres empleados de prueba. Las contraseñas no están en el repositorio.
- **Comprobado contra Supabase real:** `create-users`, ingreso y rol de ambos usuarios, `seed:products` y carga de fotos desde el script.

**Pendiente**
- **Antes de usarla en el gimnasio:** vaciar los datos de prueba, cargar los reales, cambiar las contraseñas, hacer público el sitio y resolver los backups (Supabase Free no los incluye y pausa el proyecto tras una semana sin actividad).
- **Sin probar en el sitio publicado:** ingreso desde la pantalla de login, caja, ventas, venta al personal, subida de fotos desde la app y `backup:images`.
- **Sin probar en dispositivos reales:** instalación en Android e iPhone, márgenes de pantalla completa y cámara.
- **Catálogo incompleto:** solo 9 de 32 productos tienen tabla nutricional completa y 17 tienen foto. Faltan precios, costos y stock reales. Ver `data/CATALOGO-REVISION.md`; lo más rápido es fotografiar frente y rótulo de cada envase.
- **Marca:** colores y tipografías aproximados a partir del Instagram; falta el logo oficial.
- **Dependencias:** `npm audit` reporta vulnerabilidades sin revisar.
- **Fuera de alcance por ahora:** anulación de ventas, retiros de efectivo durante el turno, pagos divididos, integración con pasarelas de pago y modo sin conexión.

## 11. Cómo se construyó

La app se armó con sesiones de IA guiadas por documentos. En `docs/sesiones/` están la arquitectura (`00`), los prompts de cada etapa (`01` a `11`) y `03-contexto-sesiones.md`, que resume reglas y mapa del repositorio para trabajar con pocas lecturas. Para un cambio grande, lo más eficiente es escribir un prompt nuevo siguiendo ese formato.
