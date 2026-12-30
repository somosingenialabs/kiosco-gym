# Kiosco y stock para gimnasios

Next.js 16 (App Router, Cache Components) + Supabase (Postgres, Auth, Storage) + Zod + Tailwind.
Punto de venta y control de stock para el kiosco de One Wellness Club: kiosco con caja, venta al
personal a cuenta y administración de inventario, cajas, ventas y personal.

**Para entender la app y modificarla, empezá por [HANDOFF.md](HANDOFF.md)**: funcionamiento,
arquitectura, reglas que no se rompen y reglas de diseño. Para publicarla, ver
[docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Modo demostración

Para probar la interfaz sin Supabase:

```bash
npm install
npm run demo
```

Abrí <http://localhost:3000/dev/demo> (`?view=kiosk|inventory|movements|cash|sales&cash=open|closed`).

Límites: solo desarrollo (en producción la ruta da 404); los datos viven en memoria y se pierden al recargar; no
hay login ni base de datos real. `DEMO_MODE=1` solo habilita sin sesión las rutas `/dev/*`; `/kiosk` y `/admin/*`
siguen exigiendo sesión.

## Publicar en internet

Guía paso a paso (Netlify + Supabase, para no desarrolladores): [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md).

## Setup

1. **Crear el proyecto** en [supabase.com](https://supabase.com) (Project Settings > API Keys: copiá la
   URL, la clave *publishable* y la clave *secret*).
2. **Correr la migración**: pegá `supabase/migrations/0001_init.sql` en el SQL Editor y ejecutala, o con la CLI:
   `npx supabase link --project-ref <ref> && npx supabase db push`.
   Incluye tablas, funciones, RLS y el bucket `product-images` con sus políticas.
3. **Variables de entorno**: `cp .env.example .env.local` y completalas. Si faltan, el código falla con un
   mensaje que indica cuál.
4. **Crear los usuarios** (el rol vive en `app_metadata.role`, que el usuario no puede editar):

   ```bash
   ADMIN_EMAIL=admin@ejemplo.com ADMIN_PASSWORD='...' \
   KIOSK_EMAIL=kiosco@ejemplo.com KIOSK_PASSWORD='...' \
   npm run create-users
   ```

   Alternativa por SQL (después de crear el usuario en Authentication > Users):

   ```sql
   update auth.users
      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
    where email = 'admin@ejemplo.com';   -- y 'kiosk' para el otro
   ```

   El usuario debe volver a iniciar sesión para que el JWT incluya el rol.
5. `npm install && npm run dev`, e ingresar en `/login`.

## Catálogo de productos

El catálogo real (32 productos) está en `data/catalogo.csv`; `data/CATALOGO-REVISION.md` lista qué revisar de cada uno.

1. **Completar el CSV.** Abrilo con Excel y cargá `precio_venta`, `costo` y `stock_inicial` (números con coma decimal). Guardalo como CSV UTF-8 con el mismo nombre. Las filas sin `precio_venta` no se cargan.
2. **Descargar las fotos:** `npm run fotos:descargar` (en PowerShell: `npm.cmd run fotos:descargar`). Guarda cada foto en `data/fotos/<slug>.webp` reducida a 800 px; saltea las que ya existen e informa las que fallan. Se pueden poner a mano fotos propias con ese nombre.
3. **Cargar:** `npm run seed:products` hace una simulación (no escribe). Para cargar de verdad: `npm run seed:products -- --confirmar`. Pide el email y la contraseña de un usuario admin (no se guardan), usa la URL y la clave publicable de `.env.local`, y no duplica productos con el mismo nombre.

## Contrato para la UI

- Tipos: `src/types/domain.ts`. Esquemas Zod compartibles: `src/lib/validation.ts`.
- Actions: `src/actions/{products,sales,stock,cash}.ts` (firmas exactas del contrato) y `src/actions/auth.ts`
  (`signIn`, `signOut`).
- Las mutaciones devuelven `ActionResult` y nunca lanzan. Los `get*` nunca lanzan: ante error o falta de
  permiso devuelven `[]` / `null` y registran el error en el log del servidor.
- Imágenes: el navegador sube directo a Storage con `createClient()` de `src/lib/supabase/client.ts`, a la
  ruta `newProductImagePath(productId)` (`products/{product_id}/{uuid}.webp`), y luego llama a
  `updateProduct(id, { imageUrl: productImagePublicUrl(path) })`, que borra el archivo anterior.
  Para un producto nuevo: `createProduct` (con `imageUrl: null`), subir la imagen y `updateProduct`.
- Cache Components está activo (valor por defecto de Next 16): todo componente que lea datos de sesión
  (`getProducts`, `cookies()`, `searchParams`…) debe renderizarse dentro de `<Suspense>`.

## Pruebas

```bash
npm run lint && npm run typecheck
npm run test:ui             # carrito, cobro, vuelto, formularios
npm run test:units          # validación, mapeo de errores, mappers, rutas de Storage
PGHOST=/tmp PGPORT=5432 PGUSER=<superusuario> npm run test:db
```

En cada pull request y en `main`, GitHub Actions (`.github/workflows/ci.yml`) corre lint, tipos, `test:units`,
`test:ui`, el build y `test:db` contra un Postgres descartable. No usa claves ni toca el proyecto real de Supabase.

`test:db` crea una base `gymkiosk_test`, simula lo mínimo de Supabase (`supabase/tests/00_mock_supabase.sql`),
aplica la migración real y ejecuta `supabase/tests/verify.ts` (los 10 puntos de verificación, con concurrencia
real entre conexiones). Requiere un Postgres local; no toca ningún proyecto de Supabase.
La consulta del punto 8 está en `supabase/tests/invariants.sql`.

## Decisiones

- **Blindaje de `stock_quantity`**: (1) privilegios por columna: `authenticated` solo tiene `INSERT`/`UPDATE`
  sobre columnas distintas de `stock_quantity`; (2) un trigger rechaza cualquier cambio de stock hecho por un
  rol distinto del dueño de la tabla, lo que también frena a `service_role` (que en Supabase tiene `UPDATE` de
  tabla y saltea RLS). Solo las funciones `SECURITY DEFINER` (que corren como dueño) pueden cambiarlo.
- **Movimiento `initial`**: función `create_product` (no trigger). Valida los datos con errores estructurados,
  inserta producto y movimiento en la misma transacción y deja un único camino de alta con stock; un `INSERT`
  directo con stock distinto de 0 es rechazado por el trigger de blindaje.
- **Caja vs. venta**: la venta toma la fila de la caja abierta con `FOR SHARE` (ventas en paralelo) y el cierre
  con `FOR UPDATE` (espera a las ventas en curso; las nuevas ven la caja cerrada y son rechazadas).
- **Idempotencia**: `pg_advisory_xact_lock` sobre el `sale_group_id` + chequeo de existencia; la PK de
  `sale_groups` es la última barrera.
- **Errores**: `RAISE` con SQLSTATE `P0001`, `MESSAGE` = código y `DETAIL` = JSON con `product_id` y
  `available_stock`; `src/lib/errors.ts` los convierte en `ActionResult` con mensajes en español.
- `src/lib/supabase/admin.ts` (clave secreta, `server-only`) existe pero ninguna action lo usa: las funciones
  SQL ya validan el rol.

## Observaciones

Supuestos tomados y objeciones al contrato (el contrato se implementó tal cual).

1. **`adjust_stock` exige signo coherente con el motivo**: `restock` > 0 y `loss` < 0 (`adjustment` admite ambos).
   El contrato no lo dice; se agregó para evitar movimientos absurdos. Si la UI prefiere "cantidad + motivo",
   debe convertir el signo antes de llamar.
2. **`cantidad de ventas` del resumen** (`salesCount`) cuenta cobros (`sale_groups`), no líneas.
3. **Líneas repetidas** del mismo producto en un carrito se suman (la restricción `unique(sale_group_id, product_id)`
   exige una fila por producto).
4. **Idempotencia**: reintentar un `saleGroupId` ya registrado devuelve el resultado original aunque la caja ya
   se haya cerrado, y no compara el contenido del carrito.
5. **Creación de producto con imagen**: la ruta de Storage lleva el `product_id`, que no existe hasta el alta;
   por eso la imagen se sube después de `createProduct` y se enlaza con `updateProduct`. `imageUrl` solo
   acepta URLs públicas del bucket del propio proyecto.
6. **Filtros `from`/`to`**: ISO 8601, ambos extremos inclusivos; `getCashSessions` filtra por `opened_at`.
   Los `get*` paginan internamente para superar el máximo de 1000 filas de PostgREST (tope 20 000).
7. **Rol sin asignar**: el usuario es enviado a `/login?error=norole`.
8. **Tipos `database.ts`** escritos a mano (no hay proyecto para generarlos); regenerar con la CLI cuando exista.
9. **Los `get*` no lanzan** (el contrato los tipa sin `ActionResult`): un error de base se ve como lista vacía.
   Si la UI prefiere un error visible, puede envolver la lectura y cambiar `guardedRead`.
