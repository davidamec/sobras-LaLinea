#!/bin/sh
# Entrypoint de desarrollo: espera Postgres, carga esquema, migra, arranca.
set -e

echo "⏳ Esperando a PostgreSQL..."
until pg_isready -h db -U sobras -d sobras -q 2>/dev/null; do
  sleep 1
done
echo "✅ PostgreSQL listo"

# Cargar esquema (idempotente)
echo "📦 Cargando esquema..."
PGPASSWORD=sobras_dev psql -h db -U sobras -d sobras -f /app/db/init.sql

echo "🔑 Generando hash de contraseña para David..."
HASH=$(node /app/scripts/hash-password.js "sobras_dev" | tr -d '\n')
PGPASSWORD=sobras_dev psql -h db -U sobras -d sobras -c \
  "INSERT INTO usuarios (usuario, password, es_admin)
   VALUES ('David', '$HASH', true)
   ON CONFLICT (usuario) DO UPDATE SET password = '$HASH';"

# Correr migraciones (idempotentes)
echo "🔄 Ejecutando migraciones..."
for f in /app/db/migrations/*.sql; do
  echo "   $(basename $f)"
  PGPASSWORD=sobras_dev psql -h db -U sobras -d sobras -f "$f"
done

echo "🚀 Arrancando servidor en :3600"
exec node src/index.js
