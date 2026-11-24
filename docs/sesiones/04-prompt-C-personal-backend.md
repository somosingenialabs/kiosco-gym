# Prompt C: venta al personal, backend

Sos Senior Backend Engineer. Vas a agregar la venta al personal a cuenta, a precio de costo, sobre un repositorio que ya funciona. Otro ingeniero hará la UI después contra el mismo contrato.

## Antes de empezar

Leé completo `03-contexto-sesiones.md` (está en la misma carpeta que este prompt). Su sección "Ampliación del contrato: venta al personal a cuenta" es tu especificación funcional y no se modifica. Respetá sus "Reglas de trabajo".

## Archivos a leer

- `supabase/migrations/0001_init.sql`: tablas `products`, `sale_groups` y `sales`; funciones `create_product`, `register_sale`, `cash_session_summary`, `app_private.cash_summary`, `app_private.sale_result`; el bloque de grants y RLS (desde la línea 700). El resto, solo si lo necesitás y por grep.
- `supabase/tests/verify.ts`: estructura y helpers, para sumar pruebas con el mismo estilo.
- `src/types/domain.ts`, `src/types/database.ts`, `src/lib/validation.ts`, `src/lib/mappers.ts`, `src/lib/errors.ts`.
- `src/actions/sales.ts`, `src/actions/products.ts`, `src/actions/cash.ts`.
- `src/lib/action-utils.ts`: solo `ROUTES` y `revalidate`.
- `scripts/check-units.ts`.

No leas ni toques `src/components/`, `src/app/`, `src/stores/` ni `src/proxy.ts`, con la excepción indicada en "Compatibilidad con la UI actual".

## Entregable 1: migración `supabase/migrations/0002_staff_sales.sql`

Migración nueva, aplicable sobre la 0001 con datos existentes. No edites la 0001.

Tablas y columnas:
- `products.cost_price numeric(10,2)`, nullable, check >= 0. Sumala a los grants por columna de INSERT y UPDATE de admin.
- `staff_members`: id uuid pk, full_name text not null (no vacío), is_active boolean not null default true, created_at timestamptz not null default now().
- `sale_groups.sale_type text not null default 'regular'`, check in ('regular','staff').
- `sale_groups.staff_member_id uuid` nullable, fk a staff_members.
- `sale_groups.payment_method` pasa a ser nullable.
- Check de coherencia en `sale_groups`: regular exige payment_method y staff_member_id nulo; staff exige staff_member_id y payment_method nulo.
- `staff_settlements`: id uuid pk, staff_member_id uuid not null fk, amount numeric(10,2) not null check > 0, note text, created_by uuid not null, created_at timestamptz not null default now(). Solo inserción.
- Índices: sale_groups(staff_member_id) filtrado por sale_type = 'staff'; staff_settlements(staff_member_id, created_at desc).

Funciones (mismo estilo que la 0001: transaccionales, search_path fijo, validación de rol interna, errores estructurados, EXECUTE solo a authenticated):
- `create_product`: nueva firma con `p_cost_price`. Eliminá la firma anterior.
- `register_sale(p_sale_group_id uuid, p_sale_type text, p_payment_method text, p_staff_member_id uuid, p_items jsonb)`: reemplaza a la de tres argumentos; eliminá la anterior. Conserva todo el comportamiento actual (idempotencia, bloqueo de caja y de productos, validaciones, movimientos de stock). Para `staff`: valida empleado existente y activo (STAFF_NOT_FOUND), exige costo cargado en cada producto (COST_NOT_SET con product_id), usa cost_price como unit_price y deja payment_method nulo.
- `app_private.cash_summary` y `cash_session_summary`: los totales actuales consideran solo ventas regulares; agregan `staff_sales_count` y `staff_total`. `close_cash_session` debe seguir calculando expected_cash solo con efectivo de ventas regulares.
- `register_staff_settlement(p_staff_member_id uuid, p_amount numeric, p_note text)`: solo admin. Valida que el empleado exista (puede estar inactivo). Devuelve la liquidación creada.
- `staff_accounts()`: solo admin. Por cada empleado, activo o no: consumed, settled y balance.

RLS y permisos:
- staff_members: kiosk lee solo activos; admin lee todos. INSERT y UPDATE solo admin. Sin DELETE.
- staff_settlements: SELECT solo admin. Sin escrituras directas.
- El blindaje de `stock_quantity` no se toca.

## Entregable 2: código

- `src/types/domain.ts` y `src/types/database.ts`: tipos del contrato ampliado.
- `src/lib/validation.ts`: `costPrice` en el producto; `registerSaleSchema` como unión discriminada por `saleType`; esquemas de empleado, liquidación y filtros nuevos.
- `src/lib/mappers.ts`: `costPrice`, campos nuevos de `SaleLine` y `CashSummary`, mapeos de `StaffMember`, `StaffAccount` y `StaffSettlement`.
- `src/lib/errors.ts`: códigos `COST_NOT_SET` y `STAFF_NOT_FOUND` con mensajes en español.
- `src/lib/action-utils.ts`: `ROUTES.staff = '/admin/staff'`.
- `src/actions/sales.ts`, `products.ts`, `cash.ts`: adaptados al contrato.
- `src/actions/staff.ts`: nuevo, con las siete actions del contrato. Revalida `/admin/staff` y, cuando corresponda, `/kiosk` y `/admin/sales`.

## Compatibilidad con la UI actual

Tu cambio rompe la firma de `registerSale` y el tipo `Product`. Para que el proyecto siga compilando hasta que llegue la sesión de frontend, hacé solo el ajuste mínimo en los archivos de UI que fallen en `tsc`: agregar `saleType: 'regular'` en la llamada existente, `costPrice: null` en datos de ejemplo y defaults equivalentes. No agregues funcionalidad de UI. Listá esos archivos en tu informe.

## Pruebas

Sumá a `supabase/tests/verify.ts`, con el estilo existente:
1. Venta al personal: usa el costo, deja payment_method nulo, descuenta stock y registra movimiento.
2. Producto sin costo: COST_NOT_SET y no se registra nada.
3. Empleado inexistente o inactivo: STAFF_NOT_FOUND.
4. El resumen de caja no incluye ventas al personal en total, por medio ni en efectivo esperado, y sí en staff_total.
5. Saldo: consumed - settled coincide tras varias ventas y liquidaciones.
6. Un usuario kiosk no puede leer staff_settlements, ni ejecutar staff_accounts o register_staff_settlement, ni ver empleados inactivos.
7. Idempotencia de una venta al personal repetida con el mismo sale_group_id.
8. Las pruebas existentes siguen pasando con la firma nueva.

Sumá a `scripts/check-units.ts` las validaciones Zod y mapeos nuevos.

Para correr `npm run test:db` necesitás un Postgres local: mirá cómo lo indica el README. Si no podés levantarlo, dejá las pruebas escritas y declaralo como no ejecutado.

## Verificación final

`npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:units`, `npm run test:ui` y, si hay Postgres, `npm run test:db`.

## Informe final

Según las reglas del contexto. Incluí cómo aplicar la migración 0002 en un proyecto que ya tenga la 0001.
