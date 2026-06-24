#!/usr/bin/env bash
# Aplica las migraciones pendientes de db/migrations/ una sola vez cada una.
# No repite, no borra datos. Lleva registro en la tabla schema_migrations.
set -euo pipefail

PG_CONTAINER="${PG_CONTAINER:-servicios-postgres-n8n-1}"
PG_USER="${PGUSER:-n8n}"
PG_DB="${PGDATABASE:-sobras}"
DIR="$(cd "$(dirname "$0")/.." && pwd)/db/migrations"

run() { docker exec -i "$PG_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" "$@"; }

# Tabla de control
run -c "CREATE TABLE IF NOT EXISTS schema_migrations (nombre text PRIMARY KEY, aplicada timestamptz NOT NULL DEFAULT now());" >/dev/null

shopt -s nullglob
for f in $(ls "$DIR"/*.sql 2>/dev/null | sort); do
  nombre="$(basename "$f")"
  ya=$(run -tAc "SELECT 1 FROM schema_migrations WHERE nombre='$nombre';")
  if [ "$ya" = "1" ]; then
    echo "= ya aplicada: $nombre"
    continue
  fi
  echo "+ aplicando: $nombre"
  run < "$f"
  run -c "INSERT INTO schema_migrations (nombre) VALUES ('$nombre');" >/dev/null
done
echo "Migraciones al día."
