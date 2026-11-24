-- =============================================================================
-- 0001_init.sql : kiosco y stock para gimnasios
--
-- Prioridad: "zero-fail". Nunca stock negativo, venta duplicada, venta parcial
-- ni venta fuera de una caja.
--
-- Decisiones de diseño (ver README, sección "Decisiones"):
--  * Todas las escrituras de negocio pasan por funciones SECURITY DEFINER con
--    search_path vacío. Las tablas no tienen privilegios de escritura para
--    anon/authenticated, salvo products (INSERT/UPDATE por columnas, sin
--    stock_quantity).
--  * Blindaje de stock en dos capas: (1) privilegios por columna, (2) trigger
--    que rechaza cualquier cambio de stock_quantity hecho por un rol distinto
--    del dueño de la tabla (cubre también a service_role y a cualquier GRANT
--    futuro por error). Solo las funciones (que corren como dueño) lo pasan.
--  * Alta de producto con stock inicial: función create_product (no trigger).
--  * Errores estructurados: RAISE con SQLSTATE P0001, MESSAGE = código y
--    DETAIL = JSON {"code","message","product_id","available_stock",...}.
--  * El rol sale de auth.jwt() -> app_metadata -> role (nunca user_metadata).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Esquema privado para helpers (no expuesto por la API de Supabase)
-- -----------------------------------------------------------------------------
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

-- -----------------------------------------------------------------------------
-- Tablas
-- -----------------------------------------------------------------------------
create table public.products (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  description   text,
  category      text not null check (category in ('bars','drinks','supplements','other')),
  price         numeric(10,2) not null check (price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_url     text,
  serving_size  text,
  calories      integer       check (calories >= 0),
  protein       numeric(5,1)  check (protein >= 0),
  carbs         numeric(5,1)  check (carbs >= 0),
  fats          numeric(5,1)  check (fats >= 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.cash_sessions (
  id            uuid primary key default gen_random_uuid(),
  status        text not null check (status in ('open','closed')),
  opened_by     uuid not null,
  opened_at     timestamptz not null default now(),
  opening_cash  numeric(10,2) not null check (opening_cash >= 0),
  closed_by     uuid,
  closed_at     timestamptz,
  expected_cash numeric(10,2),
  counted_cash  numeric(10,2),
  difference    numeric(10,2),
  notes         text,
  -- coherencia: una caja cerrada tiene todos sus datos de cierre
  constraint cash_sessions_closed_fields check (
    status = 'open'
    or (closed_by is not null and closed_at is not null and expected_cash is not null
        and counted_cash is not null and difference is not null)
  )
);

-- Una sola caja abierta a la vez
create unique index cash_sessions_single_open_idx
  on public.cash_sessions ((status)) where status = 'open';

create table public.sale_groups (
  id              uuid primary key,  -- = sale_group_id enviado por el cliente (idempotencia)
  cash_session_id uuid not null references public.cash_sessions(id),
  payment_method  text not null check (payment_method in ('cash','qr','transfer','card')),
  total           numeric(10,2) not null check (total >= 0),
  sold_by         uuid not null,
  sold_at         timestamptz not null default now()
);

create table public.sales (
  id            uuid primary key default gen_random_uuid(),
  sale_group_id uuid not null references public.sale_groups(id),
  product_id    uuid not null references public.products(id) on delete restrict,
  quantity      integer not null check (quantity > 0),
  unit_price    numeric(10,2) not null check (unit_price >= 0),
  total_price   numeric(10,2) not null check (total_price >= 0),
  sold_at       timestamptz not null default now(),
  unique (sale_group_id, product_id)
);

create table public.stock_movements (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products(id),
  delta          integer not null check (delta <> 0),
  resulting_stock integer not null check (resulting_stock >= 0),
  reason         text not null check (reason in ('initial','sale','restock','adjustment','loss')),
  sale_group_id  uuid references public.sale_groups(id),
  note           text,
  created_by     uuid not null,
  created_at     timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Índices
-- -----------------------------------------------------------------------------
create index products_category_active_idx on public.products (category) where is_active;
create index sales_sold_at_idx            on public.sales (sold_at desc);
create index sales_product_id_idx         on public.sales (product_id);
create index sales_sale_group_id_idx      on public.sales (sale_group_id);
create index sale_groups_session_idx      on public.sale_groups (cash_session_id);
create index sale_groups_sold_at_idx      on public.sale_groups (sold_at desc);
create index stock_movements_product_idx  on public.stock_movements (product_id, created_at desc);
create index stock_movements_created_idx  on public.stock_movements (created_at);

-- -----------------------------------------------------------------------------
-- Helpers privados
-- -----------------------------------------------------------------------------

-- Rol de aplicación, leído SOLO de app_metadata del JWT.
create function app_private.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'role', '')
$$;

-- Error estructurado. Siempre lanza.
create function app_private.raise_error(p_code text, p_message text, p_extra jsonb default '{}'::jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail  = (jsonb_build_object('code', p_code, 'message', p_message)
               || coalesce(p_extra, '{}'::jsonb))::text;
end;
$$;

-- Exige sesión y rol permitido. Devuelve auth.uid().
create function app_private.require_role(p_roles text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_role text := app_private.app_role();
begin
  if v_uid is null or v_role is null or not (v_role = any (p_roles)) then
    perform app_private.raise_error('UNAUTHORIZED', 'No tenés permisos para realizar esta operación.');
  end if;
  return v_uid;
end;
$$;

-- updated_at
create function app_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger products_touch_updated_at
  before update on public.products
  for each row execute function app_private.touch_updated_at();

-- Blindaje de stock (capa 2): solo el dueño de la tabla (es decir, las funciones
-- SECURITY DEFINER) puede insertar con stock != 0 o cambiar stock_quantity.
-- current_user dentro de una función SECURITY DEFINER es su dueño.
create function app_private.guard_product_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_owner name;
begin
  select pg_catalog.pg_get_userbyid(c.relowner) into v_owner
  from pg_catalog.pg_class c where c.oid = tg_relid;

  if current_user::name is distinct from v_owner then
    if tg_op = 'INSERT' and new.stock_quantity <> 0 then
      raise exception 'stock_quantity solo puede definirse mediante create_product'
        using errcode = '42501';
    elsif tg_op = 'UPDATE' and new.stock_quantity is distinct from old.stock_quantity then
      raise exception 'stock_quantity solo puede modificarse mediante register_sale o adjust_stock'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger products_guard_stock
  before insert or update on public.products
  for each row execute function app_private.guard_product_stock();

-- stock_movements: solo inserción, para cualquier rol.
create function app_private.deny_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'La tabla % es de solo inserción', tg_table_name using errcode = '42501';
end;
$$;

create trigger stock_movements_no_update_delete
  before update or delete on public.stock_movements
  for each row execute function app_private.deny_modification();

create trigger stock_movements_no_truncate
  before truncate on public.stock_movements
  for each statement execute function app_private.deny_modification();

-- Resumen de una caja (sin chequeo de rol; lo hacen quienes lo llaman).
create function app_private.cash_summary(p_session_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sales_count', count(g.id),
    'totals_by_method', jsonb_build_object(
      'cash',     coalesce(sum(g.total) filter (where g.payment_method = 'cash'), 0),
      'qr',       coalesce(sum(g.total) filter (where g.payment_method = 'qr'), 0),
      'transfer', coalesce(sum(g.total) filter (where g.payment_method = 'transfer'), 0),
      'card',     coalesce(sum(g.total) filter (where g.payment_method = 'card'), 0)
    ),
    'total', coalesce(sum(g.total), 0),
    'expected_cash', s.opening_cash + coalesce(sum(g.total) filter (where g.payment_method = 'cash'), 0)
  )
  from public.cash_sessions s
  left join public.sale_groups g on g.cash_session_id = s.id
  where s.id = p_session_id
  group by s.id, s.opening_cash
$$;

-- Resultado de una venta (también para respuestas idempotentes).
create function app_private.sale_result(p_sale_group_id uuid, p_replayed boolean)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sale_group_id', g.id,
    'total', g.total,
    'payment_method', g.payment_method,
    'cash_session_id', g.cash_session_id,
    'sold_at', g.sold_at,
    'replayed', p_replayed,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id,
               'product_id', s.product_id,
               'product_name', p.name,
               'quantity', s.quantity,
               'unit_price', s.unit_price,
               'total_price', s.total_price
             ) order by p.name, s.id)
      from public.sales s
      join public.products p on p.id = s.product_id
      where s.sale_group_id = g.id
    ), '[]'::jsonb)
  )
  from public.sale_groups g
  where g.id = p_sale_group_id
$$;

-- -----------------------------------------------------------------------------
-- Funciones públicas (RPC)
-- -----------------------------------------------------------------------------

-- Alta de producto + movimiento 'initial' en la misma transacción.
create function public.create_product(
  p_name           text,
  p_category       text,
  p_price          numeric,
  p_stock_quantity integer default 0,
  p_description    text default null,
  p_image_url      text default null,
  p_serving_size   text default null,
  p_calories       integer default null,
  p_protein        numeric default null,
  p_carbs          numeric default null,
  p_fats           numeric default null
)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_row  public.products;
begin
  v_user := app_private.require_role(array['admin']);

  if p_name is null or btrim(p_name) = '' or char_length(p_name) > 120 then
    perform app_private.raise_error('VALIDATION', 'El nombre es obligatorio (máximo 120 caracteres).');
  end if;
  if p_category is null or p_category not in ('bars','drinks','supplements','other') then
    perform app_private.raise_error('VALIDATION', 'Categoría inválida.');
  end if;
  if p_price is null or p_price < 0 or p_price > 99999999.99 or p_price <> round(p_price, 2) then
    perform app_private.raise_error('VALIDATION', 'Precio inválido.');
  end if;
  if p_stock_quantity is null or p_stock_quantity < 0 or p_stock_quantity > 100000000 then
    perform app_private.raise_error('VALIDATION', 'Stock inicial inválido.');
  end if;
  if p_calories < 0 or p_calories > 100000 or p_protein < 0 or p_protein > 9999.9
     or p_carbs < 0 or p_carbs > 9999.9 or p_fats < 0 or p_fats > 9999.9
     or p_protein <> round(p_protein, 1) or p_carbs <> round(p_carbs, 1) or p_fats <> round(p_fats, 1) then
    perform app_private.raise_error('VALIDATION', 'Información nutricional inválida.');
  end if;

  insert into public.products (name, description, category, price, stock_quantity, image_url,
                               serving_size, calories, protein, carbs, fats)
  values (btrim(p_name), nullif(btrim(p_description), ''), p_category, p_price, p_stock_quantity,
          nullif(btrim(p_image_url), ''), nullif(btrim(p_serving_size), ''),
          p_calories, p_protein, p_carbs, p_fats)
  returning * into v_row;

  if p_stock_quantity > 0 then
    insert into public.stock_movements (product_id, delta, resulting_stock, reason, note, created_by, created_at)
    values (v_row.id, p_stock_quantity, p_stock_quantity, 'initial', null, v_user, clock_timestamp());
  end if;

  return v_row;
end;
$$;

-- Ajuste de stock con motivo.
create function public.adjust_stock(
  p_product_id uuid,
  p_delta      integer,
  p_reason     text,
  p_note       text default null
)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_row  public.products;
  v_new  bigint;
begin
  v_user := app_private.require_role(array['admin']);

  if p_product_id is null then
    perform app_private.raise_error('VALIDATION', 'Producto inválido.');
  end if;
  if p_reason is null or p_reason not in ('restock','adjustment','loss') then
    perform app_private.raise_error('VALIDATION', 'Motivo inválido.');
  end if;
  if p_delta is null or p_delta = 0 or abs(p_delta::bigint) > 1000000 then
    perform app_private.raise_error('VALIDATION', 'La cantidad debe ser un entero distinto de cero (máximo 1.000.000).');
  end if;
  if (p_reason = 'restock' and p_delta < 0) or (p_reason = 'loss' and p_delta > 0) then
    perform app_private.raise_error('VALIDATION',
      case p_reason when 'restock' then 'Una reposición debe sumar stock.' else 'Una pérdida debe restar stock.' end);
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    perform app_private.raise_error('VALIDATION', 'La nota es demasiado larga (máximo 500 caracteres).');
  end if;

  select * into v_row from public.products where id = p_product_id for update;
  if not found then
    perform app_private.raise_error('PRODUCT_NOT_FOUND', 'El producto no existe.',
      jsonb_build_object('product_id', p_product_id));
  end if;

  v_new := v_row.stock_quantity::bigint + p_delta;
  if v_new < 0 then
    perform app_private.raise_error('INSUFFICIENT_STOCK',
      'El ajuste dejaría el stock en negativo.',
      jsonb_build_object('product_id', v_row.id, 'product_name', v_row.name,
                         'available_stock', v_row.stock_quantity));
  end if;
  if v_new > 100000000 then
    perform app_private.raise_error('VALIDATION', 'El stock resultante es demasiado grande.');
  end if;

  update public.products set stock_quantity = v_new::integer
  where id = v_row.id
  returning * into v_row;

  -- clock_timestamp(): el orden por created_at refleja el orden real de aplicación
  insert into public.stock_movements (product_id, delta, resulting_stock, reason, note, created_by, created_at)
  values (v_row.id, p_delta, v_row.stock_quantity, p_reason, nullif(btrim(p_note), ''), v_user, clock_timestamp());

  return v_row;
end;
$$;

-- Venta: transaccional, idempotente, con bloqueo de filas.
create function public.register_sale(
  p_sale_group_id  uuid,
  p_payment_method text,
  p_items          jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid;
  v_session_id uuid;
  v_item       jsonb;
  v_qty        numeric;
  v_agg        jsonb;
  v_pids       uuid[];
  v_expected   int;
  v_seen       int := 0;
  v_total      numeric := 0;
  v_lines      jsonb := '[]'::jsonb;
  v_now        timestamptz;
  v_line_total numeric;
  v_sale_id    uuid;
  v_new_stock  integer;
  v_missing    uuid;
  r            record;
  l            record;
begin
  v_user := app_private.require_role(array['kiosk','admin']);

  -- Validación de forma (antes de tocar nada)
  if p_sale_group_id is null then
    perform app_private.raise_error('VALIDATION', 'Falta el identificador del cobro.');
  end if;
  if p_payment_method is null or p_payment_method not in ('cash','qr','transfer','card') then
    perform app_private.raise_error('VALIDATION', 'Medio de pago inválido.');
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    perform app_private.raise_error('VALIDATION', 'El carrito debe tener entre 1 y 100 líneas.');
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'product_id') is distinct from 'string'
       or (v_item ->> 'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(v_item -> 'quantity') is distinct from 'number' then
      perform app_private.raise_error('VALIDATION', 'Línea de carrito inválida.');
    end if;
    v_qty := (v_item ->> 'quantity')::numeric;
    if v_qty <> trunc(v_qty) or v_qty < 1 or v_qty > 10000 then
      perform app_private.raise_error('VALIDATION', 'La cantidad debe ser un entero entre 1 y 10.000.',
        jsonb_build_object('product_id', v_item ->> 'product_id'));
    end if;
  end loop;

  -- Mapa {product_id: cantidad}; las líneas repetidas del mismo producto se suman
  select jsonb_object_agg(pid, qty), array_agg(pid order by pid), count(*)::int
    into v_agg, v_pids, v_expected
  from (
    select ((e ->> 'product_id')::uuid) as pid,
           sum(((e ->> 'quantity')::numeric)::int) as qty
    from jsonb_array_elements(p_items) e
    group by 1
  ) t;

  if exists (select 1 from jsonb_each_text(v_agg) where value::numeric > 100000) then
    perform app_private.raise_error('VALIDATION', 'Cantidad total demasiado grande para un producto.');
  end if;

  -- Serializa reintentos concurrentes del mismo cobro
  perform pg_advisory_xact_lock(hashtextextended(p_sale_group_id::text, 0));

  -- Idempotencia: el cobro ya existe -> devolver el resultado sin tocar stock
  if exists (select 1 from public.sale_groups where id = p_sale_group_id) then
    return app_private.sale_result(p_sale_group_id, true);
  end if;

  -- Caja abierta, bloqueada en modo compartido: varias ventas en paralelo, pero
  -- el cierre (FOR UPDATE) espera a las ventas en curso y las nuevas ven la caja
  -- cerrada y son rechazadas.
  select id into v_session_id
  from public.cash_sessions
  where status = 'open'
  limit 1
  for share;
  if not found then
    perform app_private.raise_error('NO_OPEN_CASH_SESSION', 'No hay una caja abierta. Abrí la caja para vender.');
  end if;

  -- Bloqueo de productos en orden determinístico (por id)
  for r in
    select p.id, p.name, p.price, p.stock_quantity, p.is_active
    from public.products p
    where p.id = any (v_pids)
    order by p.id
    for update
  loop
    v_seen := v_seen + 1;
    v_qty := (v_agg ->> r.id::text)::numeric;

    if not r.is_active then
      perform app_private.raise_error('PRODUCT_NOT_FOUND', 'El producto "' || r.name || '" no está disponible.',
        jsonb_build_object('product_id', r.id, 'product_name', r.name));
    end if;
    if r.stock_quantity < v_qty then
      perform app_private.raise_error('INSUFFICIENT_STOCK',
        'Stock insuficiente para "' || r.name || '".',
        jsonb_build_object('product_id', r.id, 'product_name', r.name,
                           'available_stock', r.stock_quantity));
    end if;
    v_line_total := r.price * v_qty;
    if v_line_total > 99999999.99 then
      perform app_private.raise_error('VALIDATION', 'El importe de la línea es demasiado grande.',
        jsonb_build_object('product_id', r.id));
    end if;
    v_total := v_total + v_line_total;
    v_lines := v_lines || jsonb_build_object('product_id', r.id, 'quantity', v_qty,
                                             'unit_price', r.price, 'total_price', v_line_total);
  end loop;

  if v_seen <> v_expected then
    -- algún producto no existe
    select x.key::uuid into v_missing
    from jsonb_each_text(v_agg) x
    where not exists (select 1 from public.products p where p.id = x.key::uuid)
    limit 1;
    perform app_private.raise_error('PRODUCT_NOT_FOUND', 'Un producto del carrito no existe.',
      jsonb_build_object('product_id', v_missing));
  end if;

  if v_total > 99999999.99 then
    perform app_private.raise_error('VALIDATION', 'El total de la venta es demasiado grande.');
  end if;

  -- Escritura (todo o nada: cualquier error revierte la transacción completa)
  v_now := clock_timestamp();

  insert into public.sale_groups (id, cash_session_id, payment_method, total, sold_by, sold_at)
  values (p_sale_group_id, v_session_id, p_payment_method, v_total, v_user, v_now);

  for l in
    select (x ->> 'product_id')::uuid as product_id,
           (x ->> 'quantity')::int as quantity,
           (x ->> 'unit_price')::numeric as unit_price,
           (x ->> 'total_price')::numeric as total_price
    from jsonb_array_elements(v_lines) x
    order by 1
  loop
    insert into public.sales (sale_group_id, product_id, quantity, unit_price, total_price, sold_at)
    values (p_sale_group_id, l.product_id, l.quantity, l.unit_price, l.total_price, v_now)
    returning id into v_sale_id;

    update public.products
       set stock_quantity = stock_quantity - l.quantity
     where id = l.product_id
    returning stock_quantity into v_new_stock;

    insert into public.stock_movements (product_id, delta, resulting_stock, reason,
                                        sale_group_id, created_by, created_at)
    values (l.product_id, -l.quantity, v_new_stock, 'sale', p_sale_group_id, v_user, v_now);
  end loop;

  return app_private.sale_result(p_sale_group_id, false);
end;
$$;

create function public.open_cash_session(p_opening_cash numeric)
returns public.cash_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_row  public.cash_sessions;
begin
  v_user := app_private.require_role(array['kiosk','admin']);

  if p_opening_cash is null or p_opening_cash < 0 or p_opening_cash > 99999999.99
     or p_opening_cash <> round(p_opening_cash, 2) then
    perform app_private.raise_error('VALIDATION', 'El monto inicial es inválido.');
  end if;

  if exists (select 1 from public.cash_sessions where status = 'open') then
    perform app_private.raise_error('CASH_SESSION_ALREADY_OPEN', 'Ya hay una caja abierta.');
  end if;

  begin
    insert into public.cash_sessions (status, opened_by, opening_cash)
    values ('open', v_user, p_opening_cash)
    returning * into v_row;
  exception when unique_violation then
    perform app_private.raise_error('CASH_SESSION_ALREADY_OPEN', 'Ya hay una caja abierta.');
  end;

  return v_row;
end;
$$;

create function public.close_cash_session(p_counted_cash numeric, p_notes text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_s    public.cash_sessions;
  v_cash numeric;
  v_exp  numeric;
begin
  v_user := app_private.require_role(array['kiosk','admin']);

  if p_counted_cash is null or p_counted_cash < 0 or p_counted_cash > 99999999.99
     or p_counted_cash <> round(p_counted_cash, 2) then
    perform app_private.raise_error('VALIDATION', 'El efectivo contado es inválido.');
  end if;
  if p_notes is not null and char_length(p_notes) > 1000 then
    perform app_private.raise_error('VALIDATION', 'Las notas son demasiado largas (máximo 1000 caracteres).');
  end if;

  -- Bloqueo exclusivo: espera a las ventas en curso (FOR SHARE) y bloquea las nuevas
  select * into v_s from public.cash_sessions where status = 'open' for update;
  if not found then
    perform app_private.raise_error('NO_OPEN_CASH_SESSION', 'No hay una caja abierta.');
  end if;

  select coalesce(sum(total), 0) into v_cash
  from public.sale_groups
  where cash_session_id = v_s.id and payment_method = 'cash';

  v_exp := v_s.opening_cash + v_cash;

  update public.cash_sessions
     set status = 'closed',
         closed_by = v_user,
         closed_at = clock_timestamp(),
         expected_cash = v_exp,
         counted_cash = p_counted_cash,
         difference = p_counted_cash - v_exp,
         notes = nullif(btrim(p_notes), '')
   where id = v_s.id
  returning * into v_s;

  return jsonb_build_object('session', to_jsonb(v_s), 'summary', app_private.cash_summary(v_s.id));
end;
$$;

create function public.cash_session_summary(p_session_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_open uuid;
  v_id   uuid;
begin
  perform app_private.require_role(array['kiosk','admin']);
  v_role := app_private.app_role();

  select id into v_open from public.cash_sessions where status = 'open';

  if p_session_id is null then
    if v_open is null then
      perform app_private.raise_error('NO_OPEN_CASH_SESSION', 'No hay una caja abierta.');
    end if;
    v_id := v_open;
  else
    if v_role <> 'admin' and p_session_id is distinct from v_open then
      perform app_private.raise_error('UNAUTHORIZED', 'Solo podés consultar la caja abierta.');
    end if;
    if not exists (select 1 from public.cash_sessions where id = p_session_id) then
      perform app_private.raise_error('VALIDATION', 'La caja indicada no existe.');
    end if;
    v_id := p_session_id;
  end if;

  return app_private.cash_summary(v_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos de funciones: sin EXECUTE para public/anon/service_role; solo authenticated
-- -----------------------------------------------------------------------------
revoke all on function public.create_product(text, text, numeric, integer, text, text, text, integer, numeric, numeric, numeric) from public, anon, service_role;
revoke all on function public.adjust_stock(uuid, integer, text, text)   from public, anon, service_role;
revoke all on function public.register_sale(uuid, text, jsonb)          from public, anon, service_role;
revoke all on function public.open_cash_session(numeric)                from public, anon, service_role;
revoke all on function public.close_cash_session(numeric, text)         from public, anon, service_role;
revoke all on function public.cash_session_summary(uuid)                from public, anon, service_role;

grant execute on function public.create_product(text, text, numeric, integer, text, text, text, integer, numeric, numeric, numeric) to authenticated;
grant execute on function public.adjust_stock(uuid, integer, text, text)   to authenticated;
grant execute on function public.register_sale(uuid, text, jsonb)          to authenticated;
grant execute on function public.open_cash_session(numeric)                to authenticated;
grant execute on function public.close_cash_session(numeric, text)         to authenticated;
grant execute on function public.cash_session_summary(uuid)                to authenticated;

-- Helpers privados: solo app_role() se usa desde las políticas RLS (rol invocador)
revoke all on function app_private.app_role()                          from public, anon, authenticated, service_role;
revoke all on function app_private.raise_error(text, text, jsonb)      from public, anon, authenticated, service_role;
revoke all on function app_private.require_role(text[])                from public, anon, authenticated, service_role;
revoke all on function app_private.touch_updated_at()                  from public, anon, authenticated, service_role;
revoke all on function app_private.guard_product_stock()               from public, anon, authenticated, service_role;
revoke all on function app_private.deny_modification()                 from public, anon, authenticated, service_role;
revoke all on function app_private.cash_summary(uuid)                  from public, anon, authenticated, service_role;
revoke all on function app_private.sale_result(uuid, boolean)          from public, anon, authenticated, service_role;
grant execute on function app_private.app_role() to authenticated;

-- -----------------------------------------------------------------------------
-- Privilegios de tablas (blindaje de stock, capa 1) y RLS
-- -----------------------------------------------------------------------------
revoke all on table public.products, public.cash_sessions, public.sale_groups,
                    public.sales, public.stock_movements
  from public, anon, authenticated;

-- Lectura (filtrada por RLS)
grant select on public.products, public.cash_sessions, public.sale_groups,
                public.sales, public.stock_movements
  to authenticated;

-- products: INSERT/UPDATE por columnas, SIN stock_quantity, id, created_at ni updated_at
grant insert (name, description, category, price, image_url, serving_size,
              calories, protein, carbs, fats, is_active)
  on public.products to authenticated;
grant update (name, description, category, price, image_url, serving_size,
              calories, protein, carbs, fats, is_active)
  on public.products to authenticated;

-- stock_movements: solo inserción también para service_role (además del trigger)
revoke update, delete, truncate on public.stock_movements from service_role;

alter table public.products        enable row level security;
alter table public.cash_sessions   enable row level security;
alter table public.sale_groups     enable row level security;
alter table public.sales           enable row level security;
alter table public.stock_movements enable row level security;

-- products
create policy products_select on public.products for select to authenticated
  using (
    (select app_private.app_role()) = 'admin'
    or ((select app_private.app_role()) = 'kiosk' and is_active)
  );
create policy products_insert_admin on public.products for insert to authenticated
  with check ((select app_private.app_role()) = 'admin');
create policy products_update_admin on public.products for update to authenticated
  using ((select app_private.app_role()) = 'admin')
  with check ((select app_private.app_role()) = 'admin');
-- sin política DELETE (y sin privilegio DELETE): nadie borra productos

-- cash_sessions: admin todas; kiosk solo la abierta
create policy cash_sessions_select on public.cash_sessions for select to authenticated
  using (
    (select app_private.app_role()) = 'admin'
    or ((select app_private.app_role()) = 'kiosk' and status = 'open')
  );

-- sale_groups, sales, stock_movements: solo admin lee
create policy sale_groups_select_admin on public.sale_groups for select to authenticated
  using ((select app_private.app_role()) = 'admin');
create policy sales_select_admin on public.sales for select to authenticated
  using ((select app_private.app_role()) = 'admin');
create policy stock_movements_select_admin on public.stock_movements for select to authenticated
  using ((select app_private.app_role()) = 'admin');

-- -----------------------------------------------------------------------------
-- Storage: bucket product-images
-- (si corrés la migración fuera de Supabase, esta sección requiere el esquema storage)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lectura pública: al ser un bucket público, las URLs /object/public/... no pasan por RLS.
-- No se crea política SELECT para anon (evita listar el bucket). El admin necesita
-- SELECT para reemplazar (upsert) y listar.
create policy product_images_select_admin on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (select app_private.app_role()) = 'admin');

-- Convención de ruta: products/{product_id}/{uuid}.webp
create policy product_images_insert_admin on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (select app_private.app_role()) = 'admin'
    and name ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  );
create policy product_images_update_admin on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (select app_private.app_role()) = 'admin')
  with check (
    bucket_id = 'product-images'
    and (select app_private.app_role()) = 'admin'
    and name ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  );
create policy product_images_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (select app_private.app_role()) = 'admin');
