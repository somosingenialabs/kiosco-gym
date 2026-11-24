-- Simula lo mínimo de Supabase que necesita la migración (SOLO para pruebas locales).
-- Se ejecuta como superusuario sobre una base vacía. NO usar en un proyecto real.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  -- "postgres" de Supabase: no superusuario, con BYPASSRLS, dueño de los objetos
  if not exists (select 1 from pg_roles where rolname = 'kiosk_owner') then create role kiosk_owner login bypassrls createrole; end if;
end $$;
grant anon, authenticated, service_role to kiosk_owner;
grant create on database :"DBNAME" to kiosk_owner;
grant all on schema public to kiosk_owner;
alter schema public owner to kiosk_owner;

create schema auth authorization kiosk_owner;
grant usage on schema auth to anon, authenticated, service_role;

set role kiosk_owner;

create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text, owner uuid
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;

-- Privilegios por defecto de Supabase en el esquema public
alter default privileges for role kiosk_owner in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role kiosk_owner in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role kiosk_owner in schema public grant all on sequences to anon, authenticated, service_role;
reset role;
