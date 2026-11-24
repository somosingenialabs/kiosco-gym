-- =============================================================================
-- Venta al personal a cuenta, a precio de costo.
-- Se aplica sobre 0001_init.sql (con datos existentes). No edita la 0001.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tablas y columnas
-- -----------------------------------------------------------------------------
alter table public.products
  add column cost_price numeric(10,2) check (cost_price >= 0);

create table public.staff_members (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null check (btrim(full_name) <> ''),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.sale_groups
  add column sale_type text not null default 'regular',
  add column staff_member_id uuid references public.staff_members(id);

alter table public.sale_groups
  add constraint sale_groups_sale_type_check check (sale_type in ('regular', 'staff')),
  alter column payment_method drop not null,
  add constraint sale_groups_type_coherence check (
    (sale_type = 'regular' and payment_method is not null and staff_member_id is null)
    or (sale_type = 'staff' and staff_member_id is not null and payment_method is null)
  );

create table public.staff_settlements (
  id              uuid primary key default gen_random_uuid(),
  staff_member_id uuid not null references public.staff_members(id),
  amount          numeric(10,2) not null check (amount > 0),
  note            text,
  created_by      uuid not null,
  created_at      timestamptz not null default now()
);

create index sale_groups_staff_member_idx
  on public.sale_groups (staff_member_id) where sale_type = 'staff';
create index staff_settlements_member_idx
  on public.staff_settlements (staff_member_id, created_at desc);

-- staff_settlements: solo inserción, para cualquier rol (mismo mecanismo que stock_movements)
create trigger staff_settlements_no_update_delete
  before update or delete on public.staff_settlements
  for each row execute function app_private.deny_modification();
create trigger staff_settlements_no_truncate
  before truncate on public.staff_settlements
  for each statement execute function app_private.deny_modification();

-- -----------------------------------------------------------------------------
-- Helpers privados (se reemplazan; conservan sus permisos)
-- -----------------------------------------------------------------------------

-- Resumen de caja: los totales actuales consideran solo ventas regulares;
-- las ventas al personal se informan aparte y no suman al efectivo esperado.
create or replace function app_private.cash_summary(p_session_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sales_count', count(g.id) filter (where g.sale_type = 'regular'),
    'totals_by_method', jsonb_build_object(
      'cash',     coalesce(sum(g.total) filter (where g.sale_type = 'regular' and g.payment_method = 'cash'), 0),
      'qr',       coalesce(sum(g.total) filter (where g.sale_type = 'regular' and g.payment_method = 'qr'), 0),
      'transfer', coalesce(sum(g.total) filter (where g.sale_type = 'regular' and g.payment_method = 'transfer'), 0),
      'card',     coalesce(sum(g.total) filter (where g.sale_type = 'regular' and g.payment_method = 'card'), 0)
    ),
    'total', coalesce(sum(g.total) filter (where g.sale_type = 'regular'), 0),
    'expected_cash', s.opening_cash
                     + coalesce(sum(g.total) filter (where g.sale_type = 'regular' and g.payment_method = 'cash'), 0),
    'staff_sales_count', count(g.id) filter (where g.sale_type = 'staff'),
    'staff_total', coalesce(sum(g.total) filter (where g.sale_type = 'staff'), 0)
  )
  from public.cash_sessions s
  left join public.sale_groups g on g.cash_session_id = s.id
  where s.id = p_session_id
  group by s.id, s.opening_cash
$$;

-- Resultado de una venta (también para respuestas idempotentes).
create or replace function app_private.sale_result(p_sale_group_id uuid, p_replayed boolean)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sale_group_id', g.id,
    'total', g.total,
    'sale_type', g.sale_type,
    'payment_method', g.payment_method,
    'staff_member_id', g.staff_member_id,
    'staff_member_name', st.full_name,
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
  left join public.staff_members st on st.id = g.staff_member_id
  where g.id = p_sale_group_id
$$;

-- -----------------------------------------------------------------------------
-- create_product: nueva firma con p_cost_price (se elimina la anterior)
-- -----------------------------------------------------------------------------
drop function public.create_product(text, text, numeric, integer, text, text, text, integer, numeric, numeric, numeric);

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
  p_fats           numeric default null,
  p_cost_price     numeric default null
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
  if p_cost_price is not null
     and (p_cost_price < 0 or p_cost_price > 99999999.99 or p_cost_price <> round(p_cost_price, 2)) then
    perform app_private.raise_error('VALIDATION', 'Costo inválido.');
  end if;
  if p_stock_quantity is null or p_stock_quantity < 0 or p_stock_quantity > 100000000 then
    perform app_private.raise_error('VALIDATION', 'Stock inicial inválido.');
  end if;
  if p_calories < 0 or p_calories > 100000 or p_protein < 0 or p_protein > 9999.9
     or p_carbs < 0 or p_carbs > 9999.9 or p_fats < 0 or p_fats > 9999.9
     or p_protein <> round(p_protein, 1) or p_carbs <> round(p_carbs, 1) or p_fats <> round(p_fats, 1) then
    perform app_private.raise_error('VALIDATION', 'Información nutricional inválida.');
  end if;

  insert into public.products (name, description, category, price, cost_price, stock_quantity, image_url,
                               serving_size, calories, protein, carbs, fats)
  values (btrim(p_name), nullif(btrim(p_description), ''), p_category, p_price, p_cost_price, p_stock_quantity,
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

-- -----------------------------------------------------------------------------
-- register_sale: reemplaza a la de tres argumentos
-- -----------------------------------------------------------------------------
drop function public.register_sale(uuid, text, jsonb);

create function public.register_sale(
  p_sale_group_id   uuid,
  p_sale_type       text,
  p_payment_method  text,
  p_staff_member_id uuid,
  p_items           jsonb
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
  v_unit       numeric;
  v_line_total numeric;
  v_sale_id    uuid;
  v_new_stock  integer;
  v_missing    uuid;
  v_staff_ok   boolean;
  r            record;
  l            record;
begin
  v_user := app_private.require_role(array['kiosk','admin']);

  -- Validación de forma (antes de tocar nada)
  if p_sale_group_id is null then
    perform app_private.raise_error('VALIDATION', 'Falta el identificador del cobro.');
  end if;
  if p_sale_type is null or p_sale_type not in ('regular','staff') then
    perform app_private.raise_error('VALIDATION', 'Tipo de venta inválido.');
  end if;
  if p_sale_type = 'regular' then
    if p_payment_method is null or p_payment_method not in ('cash','qr','transfer','card') then
      perform app_private.raise_error('VALIDATION', 'Medio de pago inválido.');
    end if;
    if p_staff_member_id is not null then
      perform app_private.raise_error('VALIDATION', 'Una venta común no lleva empleado.');
    end if;
  else
    if p_staff_member_id is null then
      perform app_private.raise_error('VALIDATION', 'Falta indicar el empleado.');
    end if;
    if p_payment_method is not null then
      perform app_private.raise_error('VALIDATION', 'La venta al personal no lleva medio de pago.');
    end if;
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

  -- Venta al personal: el empleado debe existir y estar activo (bloqueo compartido)
  if p_sale_type = 'staff' then
    select m.is_active into v_staff_ok
    from public.staff_members m
    where m.id = p_staff_member_id
    for share;
    if not found or not v_staff_ok then
      perform app_private.raise_error('STAFF_NOT_FOUND', 'El empleado no existe o está inactivo.');
    end if;
  end if;

  -- Bloqueo de productos en orden determinístico (por id)
  for r in
    select p.id, p.name, p.price, p.cost_price, p.stock_quantity, p.is_active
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
    if p_sale_type = 'staff' then
      -- el costo se lee de la base, nunca viene del cliente
      if r.cost_price is null then
        perform app_private.raise_error('COST_NOT_SET',
          'El producto "' || r.name || '" no tiene costo cargado.',
          jsonb_build_object('product_id', r.id, 'product_name', r.name));
      end if;
      v_unit := r.cost_price;
    else
      v_unit := r.price;
    end if;
    if r.stock_quantity < v_qty then
      perform app_private.raise_error('INSUFFICIENT_STOCK',
        'Stock insuficiente para "' || r.name || '".',
        jsonb_build_object('product_id', r.id, 'product_name', r.name,
                           'available_stock', r.stock_quantity));
    end if;
    v_line_total := v_unit * v_qty;
    if v_line_total > 99999999.99 then
      perform app_private.raise_error('VALIDATION', 'El importe de la línea es demasiado grande.',
        jsonb_build_object('product_id', r.id));
    end if;
    v_total := v_total + v_line_total;
    v_lines := v_lines || jsonb_build_object('product_id', r.id, 'quantity', v_qty,
                                             'unit_price', v_unit, 'total_price', v_line_total);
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

  insert into public.sale_groups (id, cash_session_id, sale_type, payment_method, staff_member_id,
                                  total, sold_by, sold_at)
  values (p_sale_group_id, v_session_id, p_sale_type,
          case when p_sale_type = 'regular' then p_payment_method end,
          case when p_sale_type = 'staff' then p_staff_member_id end,
          v_total, v_user, v_now);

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

-- close_cash_session no se redefine: su efectivo esperado ya suma solo sale_groups con
-- payment_method = 'cash', y las ventas al personal tienen payment_method nulo.

-- -----------------------------------------------------------------------------
-- Liquidaciones y saldos (solo admin)
-- -----------------------------------------------------------------------------

-- Registro administrativo: no mueve la caja. El empleado puede estar inactivo.
create function public.register_staff_settlement(
  p_staff_member_id uuid,
  p_amount          numeric,
  p_note            text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_name text;
  v_row  public.staff_settlements;
begin
  v_user := app_private.require_role(array['admin']);

  if p_staff_member_id is null then
    perform app_private.raise_error('VALIDATION', 'Falta indicar el empleado.');
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 99999999.99 or p_amount <> round(p_amount, 2) then
    perform app_private.raise_error('VALIDATION', 'El monto es inválido (mayor a cero, hasta 2 decimales).');
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    perform app_private.raise_error('VALIDATION', 'La nota es demasiado larga (máximo 500 caracteres).');
  end if;

  select m.full_name into v_name from public.staff_members m where m.id = p_staff_member_id;
  if not found then
    perform app_private.raise_error('STAFF_NOT_FOUND', 'El empleado no existe.');
  end if;

  insert into public.staff_settlements (staff_member_id, amount, note, created_by)
  values (p_staff_member_id, p_amount, nullif(btrim(p_note), ''), v_user)
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'staff_member_id', v_row.staff_member_id,
    'staff_member_name', v_name,
    'amount', v_row.amount,
    'note', v_row.note,
    'created_at', v_row.created_at
  );
end;
$$;

-- Saldo por empleado (activo o no): consumido, saldado y saldo.
create function public.staff_accounts()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app_private.require_role(array['admin']);

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id,
             'full_name', m.full_name,
             'is_active', m.is_active,
             'created_at', m.created_at,
             'consumed', c.v,
             'settled', s.v,
             'balance', c.v - s.v
           ) order by m.full_name, m.id)
    from public.staff_members m
    cross join lateral (
      select coalesce(sum(g.total), 0) as v
      from public.sale_groups g
      where g.sale_type = 'staff' and g.staff_member_id = m.id
    ) c
    cross join lateral (
      select coalesce(sum(t.amount), 0) as v
      from public.staff_settlements t
      where t.staff_member_id = m.id
    ) s
  ), '[]'::jsonb);
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos de funciones: solo authenticated (los defaults de Supabase conceden a anon/service_role)
-- -----------------------------------------------------------------------------
revoke all on function public.create_product(text, text, numeric, integer, text, text, text, integer, numeric, numeric, numeric, numeric) from public, anon, service_role;
revoke all on function public.register_sale(uuid, text, text, uuid, jsonb) from public, anon, service_role;
revoke all on function public.register_staff_settlement(uuid, numeric, text) from public, anon, service_role;
revoke all on function public.staff_accounts() from public, anon, service_role;

grant execute on function public.create_product(text, text, numeric, integer, text, text, text, integer, numeric, numeric, numeric, numeric) to authenticated;
grant execute on function public.register_sale(uuid, text, text, uuid, jsonb) to authenticated;
grant execute on function public.register_staff_settlement(uuid, numeric, text) to authenticated;
grant execute on function public.staff_accounts() to authenticated;

-- -----------------------------------------------------------------------------
-- Privilegios de tablas y RLS
-- -----------------------------------------------------------------------------
-- products.cost_price: editable por admin (la RLS de products ya limita a admin)
grant insert (cost_price) on public.products to authenticated;
grant update (cost_price) on public.products to authenticated;

revoke all on table public.staff_members, public.staff_settlements from public, anon, authenticated;
grant select on public.staff_members, public.staff_settlements to authenticated;
grant insert (full_name, is_active) on public.staff_members to authenticated;
grant update (full_name, is_active) on public.staff_members to authenticated;
-- staff_settlements: solo inserción, también para service_role (además del trigger)
revoke update, delete, truncate on public.staff_settlements from service_role;

alter table public.staff_members     enable row level security;
alter table public.staff_settlements enable row level security;

-- staff_members: kiosk lee solo activos; admin todos; escribe solo admin; sin DELETE
create policy staff_members_select on public.staff_members for select to authenticated
  using (
    (select app_private.app_role()) = 'admin'
    or ((select app_private.app_role()) = 'kiosk' and is_active)
  );
create policy staff_members_insert_admin on public.staff_members for insert to authenticated
  with check ((select app_private.app_role()) = 'admin');
create policy staff_members_update_admin on public.staff_members for update to authenticated
  using ((select app_private.app_role()) = 'admin')
  with check ((select app_private.app_role()) = 'admin');

-- staff_settlements: SELECT solo admin; sin escrituras directas (solo register_staff_settlement)
create policy staff_settlements_select_admin on public.staff_settlements for select to authenticated
  using ((select app_private.app_role()) = 'admin');
