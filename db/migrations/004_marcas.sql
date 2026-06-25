-- Pestaña "Marcas": catálogo de marcas y precios por lugar/proveedor.
-- Una misma marca (ej. Novopan) puede venderse en varios lugares con precios distintos.

CREATE TABLE IF NOT EXISTS marcas (
  id         serial PRIMARY KEY,
  nombre     text UNIQUE NOT NULL,
  notas      text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Precio de la marca en cada lugar/proveedor.
CREATE TABLE IF NOT EXISTS marca_precios (
  id         serial PRIMARY KEY,
  marca_id   integer NOT NULL REFERENCES marcas(id) ON DELETE CASCADE,
  lugar      text NOT NULL,            -- proveedor / local donde se compra
  precio     numeric,                  -- precio en ese lugar (por m² o referencia)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_marca_precios_marca ON marca_precios (marca_id);

-- El material puede referenciar una marca del catálogo (en vez de texto libre).
ALTER TABLE materiales ADD COLUMN IF NOT EXISTS marca_id integer REFERENCES marcas(id);

-- Sembrar marcas a partir de los textos de marca ya existentes.
INSERT INTO marcas (nombre)
SELECT DISTINCT trim(marca) FROM materiales
WHERE marca IS NOT NULL AND trim(marca) <> '' AND trim(marca) <> '(sin marca)'
ON CONFLICT (nombre) DO NOTHING;

-- Enlazar cada material a su marca por el nombre.
UPDATE materiales m SET marca_id = mk.id
  FROM marcas mk
  WHERE m.marca_id IS NULL AND trim(m.marca) = mk.nombre;
