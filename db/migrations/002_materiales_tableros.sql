-- Material: catálogo maestro (reemplaza el uso de 'colores').
-- Un material = Marca + Grosor + Color, con precio por m² y medidas estándar.
CREATE TABLE IF NOT EXISTS materiales (
  id         serial PRIMARY KEY,
  marca      text NOT NULL DEFAULT '',
  grosor     integer NOT NULL,
  color      text NOT NULL,
  precio_m2  numeric,          -- precio por metro cuadrado (lo ingresa el usuario)
  largo      numeric,          -- medida estándar del tablero (mm)
  ancho      numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (marca, grosor, color)
);

-- Sembrar materiales desde las sobras existentes (marca desconocida por ahora).
INSERT INTO materiales (marca, grosor, color)
SELECT DISTINCT '(sin marca)', grosor, color FROM sobras
ON CONFLICT (marca, grosor, color) DO NOTHING;

-- Enlazar cada sobra a su material.
ALTER TABLE sobras ADD COLUMN IF NOT EXISTS material_id integer REFERENCES materiales(id);
UPDATE sobras s SET material_id = m.id
  FROM materiales m
  WHERE s.material_id IS NULL
    AND m.grosor = s.grosor AND m.color = s.color AND m.marca = '(sin marca)';

-- Las sobras ahora solo tienen 2 estados (los tableros completos son otra cosa).
UPDATE sobras SET estado = 'disponible' WHERE estado = 'reservada';
ALTER TABLE sobras DROP CONSTRAINT IF EXISTS chk_estado;
ALTER TABLE sobras ADD CONSTRAINT chk_estado CHECK (estado IN ('disponible','bloqueada'));

-- Inventario de Tableros Completos.
CREATE TABLE IF NOT EXISTS tableros (
  id          serial PRIMARY KEY,
  material_id integer NOT NULL REFERENCES materiales(id),
  largo       numeric NOT NULL,
  ancho       numeric NOT NULL,
  cantidad    integer NOT NULL DEFAULT 1,
  estado      text NOT NULL DEFAULT 'disponible',
  ubicacion   text,
  notas       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_tab_estado CHECK (estado IN ('disponible','bloqueada'))
);
CREATE INDEX IF NOT EXISTS idx_tableros_material ON tableros (material_id);
