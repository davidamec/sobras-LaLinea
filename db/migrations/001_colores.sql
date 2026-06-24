-- Catálogo de colores (con costo opcional, se madura después).
CREATE TABLE IF NOT EXISTS colores (
  id         serial PRIMARY KEY,
  nombre     text UNIQUE NOT NULL,
  costo      numeric,          -- costo de referencia del tablero (opcional)
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Sembrar el catálogo con los colores que ya existan en sobras,
-- para no perder los registros previos.
INSERT INTO colores (nombre)
SELECT DISTINCT color FROM sobras
ON CONFLICT (nombre) DO NOTHING;
