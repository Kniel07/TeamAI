#!/usr/bin/env bash
# Runs the SQL invariant tests against a throwaway local Postgres database.
# Usage: scripts/test-db.sh            (uses $PGTEST_URL or local socket as postgres)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="dotty_test_$$"
ADMIN_URL="${PGTEST_URL:-postgresql:///postgres}"
DB_URL="${ADMIN_URL%/*}/$DB"

psql_q() { psql -v ON_ERROR_STOP=1 -q -X "$@"; }

cleanup() { psql_q "$ADMIN_URL" -c "drop database if exists $DB" >/dev/null 2>&1 || true; }
trap cleanup EXIT

psql_q "$ADMIN_URL" -c "create database $DB" >/dev/null
psql_q "$DB_URL" -f "$ROOT/supabase/tests/00_supabase_stub.sql" >/dev/null

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate  $(basename "$f")"
  psql_q "$DB_URL" -f "$f" >/dev/null
done

for f in "$ROOT"/supabase/tests/[1-9]*.test.sql; do
  echo "test     $(basename "$f")"
  psql_q "$DB_URL" -f "$f"
done

echo "SQL tests passed"
