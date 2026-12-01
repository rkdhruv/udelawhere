#!/bin/sh
# Runs the Supabase migrations and the SQL tests in supabase/tests/ on a throwaway Postgres.
# Needs Postgres's initdb, pg_ctl and psql on PATH (brew install postgresql@16 on a Mac).
# Usage: npm run test:db
set -eu

root=$(cd "$(dirname "$0")/../.." && pwd)
data=$(mktemp -d)
trap 'pg_ctl -D "$data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$data"' EXIT

initdb -D "$data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$data" -o "-k $data -c listen_addresses=''" -l "$data/log" -w start >/dev/null
psql() { command psql -h "$data" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -o /dev/null "$@"; }

psql -f "$root/supabase/tests/supabase-shim.sql"
for migration in "$root"/supabase/migrations/*.sql; do
  psql -f "$migration"
done
for test in "$root"/supabase/tests/*.test.sql; do
  echo "$(basename "$test")"
  psql -f "$test"
done
# The real locations load, and a game can start from them. Skipped where there's no Node, as in
# CI's Postgres image; the generator has its own unit tests.
if command -v node >/dev/null 2>&1; then
  echo "data/locations.json"
  node "$root/scripts/supabase-locations.ts" | psql
  expected=$(node -e "console.log(require('$root/data/locations.json').length)")
  psql -c "do \$\$ begin
    assert (select count(*) from public.locations where active) = $expected, 'every location loaded';
    assert jsonb_array_length(public.start_game(3)->'photos') = 3, 'a game starts';
  end \$\$;"
fi
echo "All database tests passed"
