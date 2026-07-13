-- Muebles paramétricos: plantillas con fórmulas en lugar de medidas fijas.
CREATE TABLE IF NOT EXISTS muebles_parametricos (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  notas TEXT,
  variables JSONB NOT NULL DEFAULT '{"ancho":{"defecto":500,"min":100,"max":3000},"fondo":{"defecto":400,"min":100,"max":3000},"alto":{"defecto":400,"min":100,"max":3000}}',
  -- materiales y cantos heredados del mueble original
  datos JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mueble_parametrico_piezas (
  id SERIAL PRIMARY KEY,
  mueble_id INTEGER NOT NULL REFERENCES muebles_parametricos(id) ON DELETE CASCADE,
  nombre VARCHAR(60) NOT NULL,
  formula_largo VARCHAR(120),   -- ej: "Fondo+15", "Ancho/2", null = medida fija
  formula_ancho VARCHAR(120),
  largo_fijo NUMERIC(8,2),      -- usado si formula_largo es null
  ancho_fijo NUMERIC(8,2),      -- usado si formula_ancho es null
  cantidad INTEGER NOT NULL DEFAULT 1,
  puede_rotar BOOLEAN NOT NULL DEFAULT true,
  material TEXT,
  material_id INTEGER REFERENCES materiales(id),
  cantos JSONB,
  orden INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_mp_piezas_mueble ON mueble_parametrico_piezas(mueble_id);
