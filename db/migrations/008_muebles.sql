-- Muebles: proyectos reutilizables = un nombre + su lista de piezas (despiece).
-- Al optimizar se cargan estos muebles con una cantidad y se expanden sus piezas.
CREATE TABLE IF NOT EXISTS muebles (
  id         serial PRIMARY KEY,
  nombre     text NOT NULL,
  notas      text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mueble_piezas (
  id          serial PRIMARY KEY,
  mueble_id   integer NOT NULL REFERENCES muebles(id) ON DELETE CASCADE,
  nombre      text NOT NULL,
  largo       numeric NOT NULL,
  ancho       numeric NOT NULL,
  cantidad    integer NOT NULL DEFAULT 1,
  puede_rotar boolean NOT NULL DEFAULT true,
  orden       integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_mueble_piezas_mueble ON mueble_piezas (mueble_id);
