#!/usr/bin/env bash
# Crea una base de prueba, simula Supabase, aplica la migración y corre verify.ts.
# Requiere un Postgres local (>= 14) y un superusuario en PGUSER/PGHOST/PGPORT.
#   PGHOST=/tmp PGPORT=54329 PGUSER=pgtest ./supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=gymkiosk_test
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB with (force)"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "create database $DB"
psql -v ON_ERROR_STOP=1 -q -d $DB -v DBNAME=$DB -f supabase/tests/00_mock_supabase.sql
psql -v ON_ERROR_STOP=1 -q -U kiosk_owner -d $DB -f supabase/migrations/0001_init.sql
psql -v ON_ERROR_STOP=1 -q -U kiosk_owner -d $DB -f supabase/migrations/0002_staff_sales.sql
psql -v ON_ERROR_STOP=1 -q -U kiosk_owner -d $DB -f supabase/migrations/0003_cash_staff.sql
PGUSER=kiosk_owner PGDATABASE=$DB npx tsx supabase/tests/verify.ts
