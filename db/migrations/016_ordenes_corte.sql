-- Órdenes de corte: registro histórico de cada plan de corte generado.
-- estado: pendiente (aún no confirmado) / completado (ya se cortó).

CREATE TABLE IF NOT EXISTS ordenes_corte (
  id SERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  material_id INTEGER REFERENCES materiales(id),
  nombre_material TEXT NOT NULL DEFAULT '',
  aprovechamiento_pct REAL NOT NULL DEFAULT 0,
  sobras_usadas INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','completado')),
  datos JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- Agregar 'utilizada' como estado válido de sobras.
ALTER TABLE sobras DROP CONSTRAINT IF EXISTS sobras_estado_check;
ALTER TABLE sobras ADD CONSTRAINT sobras_estado_check
  CHECK (estado IN ('disponible','reservada','bloqueada','utilizada'));
