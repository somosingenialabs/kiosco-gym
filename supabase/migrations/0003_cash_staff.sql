-- =============================================================================
-- Caja: qué empleado la abre y cuál la cierra.
-- Se aplica sobre 0002_staff_sales.sql (con datos existentes). No edita las anteriores.
--
-- Hay que aplicarla ANTES de publicar la versión de la app que la usa. La versión anterior de la app sigue
-- funcionando con esta migración aplicada: el empleado es opcional en la base y lo exige la app.
-- =============================================================================

-- opened_by / closed_by siguen siendo la cuenta con la que se inició sesión. El nombre se copia al momento de
-- abrir o cerrar: el historial no cambia si después se renombra o desactiva al empleado.
-- Las cajas anteriores quedan sin empleado (null).
alter table public.cash_sessions
  add column opened_by_staff_id uuid references public.staff_members(id),
  add column opened_by_name     text,
  add column closed_by_staff_id uuid references public.staff_members(id),
  add column closed_by_name     text;

-- Nombre del empleado activo; null si no se indicó ninguno.
create function app_private.active_staff_name(p_staff_member_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
begin
  if p_staff_member_id is null then
    return null;
  end if;
  select full_name into v_name
  from public.staff_members
  where id = p_staff_member_id and is_active;
  if not found then
    perform app_private.raise_error('STAFF_NOT_FOUND', 'El empleado no existe o está inactivo.');
  end if;
  return v_name;
end;
$$;

drop function public.open_cash_session(numeric);

create function public.open_cash_session(p_opening_cash numeric, p_staff_member_id uuid default null)
returns public.cash_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_name text;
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

  v_name := app_private.active_staff_name(p_staff_member_id);

  begin
    insert into public.cash_sessions (status, opened_by, opening_cash, opened_by_staff_id, opened_by_name)
    values ('open', v_user, p_opening_cash, p_staff_member_id, v_name)
    returning * into v_row;
  exception when unique_violation then
    perform app_private.raise_error('CASH_SESSION_ALREADY_OPEN', 'Ya hay una caja abierta.');
  end;

  return v_row;
end;
$$;

drop function public.close_cash_session(numeric, text);

create function public.close_cash_session(
  p_counted_cash    numeric,
  p_notes           text default null,
  p_staff_member_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_name text;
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

  v_name := app_private.active_staff_name(p_staff_member_id);

  select coalesce(sum(total), 0) into v_cash
  from public.sale_groups
  where cash_session_id = v_s.id and payment_method = 'cash';

  v_exp := v_s.opening_cash + v_cash;

  update public.cash_sessions
     set status = 'closed',
         closed_by = v_user,
         closed_by_staff_id = p_staff_member_id,
         closed_by_name = v_name,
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

revoke all on function app_private.active_staff_name(uuid)            from public, anon, authenticated, service_role;
revoke all on function public.open_cash_session(numeric, uuid)        from public, anon, service_role;
revoke all on function public.close_cash_session(numeric, text, uuid) from public, anon, service_role;
grant execute on function public.open_cash_session(numeric, uuid)        to authenticated;
grant execute on function public.close_cash_session(numeric, text, uuid) to authenticated;

-- La API de Supabase toma las funciones nuevas sin esperar
notify pgrst, 'reload schema';
