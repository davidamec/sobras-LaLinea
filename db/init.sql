-- Esquema completo de la app "Sobras" (instalación desde cero).
-- Idempotente: se puede correr varias veces sin romper nada.

-- Tabla de sesiones (connect-pg-simple)
CREATE TABLE IF NOT EXISTS session (
  sid    varchar PRIMARY KEY,
  sess   json NOT NULL,
  expire timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_expire ON session (expire);

-- Usuarios
CREATE TABLE IF NOT EXISTS usuarios (
  id         serial PRIMARY KEY,
  usuario    text UNIQUE NOT NULL,
  password   text NOT NULL,          -- hash bcrypt
  es_admin   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Configuración global (clave/valor): ancho de sierra, etc.
CREATE TABLE IF NOT EXISTS config (
  clave text PRIMARY KEY,
  valor text NOT NULL
);
INSERT INTO config (clave, valor) VALUES ('kerf_mm', '4')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('recorte_activo', 'false')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('recorte_max', '60')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('timeout_s', '30')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('etiquetas_por_hoja', '36')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('etiqueta_ancho_mm', '40')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('etiqueta_alto_mm', '30')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('hoja_orientacion', 'vertical')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('hoja_tamano', 'A4')
ON CONFLICT (clave) DO NOTHING;

-- Sesiones de ingreso (ingreso en lote de sobras con conteo de etiquetas).
CREATE TABLE IF NOT EXISTS sesiones_ingreso (
  id         serial PRIMARY KEY,
  nombre     text,
  estado     text NOT NULL DEFAULT 'abierta',
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at  timestamptz,
  CONSTRAINT chk_sesion_estado CHECK (estado IN ('abierta','cerrada'))
);

-- Muebles: proyectos reutilizables (nombre + lista de piezas/despiece).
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
  orden       integer NOT NULL DEFAULT 0,
  material    text,
  material_id integer REFERENCES materiales(id),
  cantos      jsonb
);
CREATE INDEX IF NOT EXISTS idx_mueble_piezas_mueble ON mueble_piezas (mueble_id);

-- Marcas: catálogo de marcas y precios por lugar/proveedor.
CREATE TABLE IF NOT EXISTS marcas (
  id         serial PRIMARY KEY,
  nombre     text UNIQUE NOT NULL,
  notas      text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS marca_precios (
  id         serial PRIMARY KEY,
  marca_id   integer NOT NULL REFERENCES marcas(id) ON DELETE CASCADE,
  lugar      text NOT NULL,
  precio     numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_marca_precios_marca ON marca_precios (marca_id);

-- Material: catálogo maestro (Marca + Grosor + Color, precio por m² y medidas)
CREATE TABLE IF NOT EXISTS materiales (
  id         serial PRIMARY KEY,
  marca      text NOT NULL DEFAULT '',
  marca_id   integer REFERENCES marcas(id),
  grosor     integer NOT NULL,
  color      text NOT NULL,
  precio_m2  numeric,          -- precio por metro cuadrado
  largo      numeric,          -- medida estándar del tablero (mm)
  ancho      numeric,
  tiene_veta boolean NOT NULL DEFAULT false,  -- textura direccional (no rotar al cortar)
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (marca, grosor, color)
);
ALTER TABLE materiales ADD COLUMN IF NOT EXISTS marca_id integer REFERENCES marcas(id);

-- Sobras (retales para muebles rápidos). Solo 2 estados: disponible | bloqueada.
CREATE TABLE IF NOT EXISTS sobras (
  id           serial PRIMARY KEY,
  material_id  integer REFERENCES materiales(id),
  color        text    NOT NULL,          -- denormalizado del material (display/optimizador)
  grosor       integer NOT NULL,
  largo        numeric NOT NULL,          -- mm (medida real)
  ancho        numeric NOT NULL,          -- mm (medida real)
  cantidad     integer NOT NULL DEFAULT 1,
  estado       text    NOT NULL DEFAULT 'disponible',  -- disponible | bloqueada
  motivo       text,
  por_refilar  boolean NOT NULL DEFAULT false,
  refilar_izq  numeric NOT NULL DEFAULT 0,
  refilar_der  numeric NOT NULL DEFAULT 0,
  refilar_sup  numeric NOT NULL DEFAULT 0,
  refilar_inf  numeric NOT NULL DEFAULT 0,
  nota_estado  text,
  ubicacion    text,
  notas        text,
  sesion_id    integer REFERENCES sesiones_ingreso(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_estado CHECK (estado IN ('disponible','bloqueada'))
);
CREATE INDEX IF NOT EXISTS idx_sobras_material ON sobras (material_id);
CREATE INDEX IF NOT EXISTS idx_sobras_estado ON sobras (estado);

-- Inventario de Tableros Completos
CREATE TABLE IF NOT EXISTS tableros (
  id          serial PRIMARY KEY,
  material_id integer NOT NULL REFERENCES materiales(id),
  largo       numeric NOT NULL,
  ancho       numeric NOT NULL,
  cantidad    integer NOT NULL DEFAULT 1,
  estado      text NOT NULL DEFAULT 'disponible',  -- disponible | reservada | bloqueada | utilizada
  ubicacion   text,
  notas       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_tab_estado CHECK (estado IN ('disponible','reservada','bloqueada','utilizada'))
);
CREATE INDEX IF NOT EXISTS idx_tableros_material ON tableros (material_id);

-- Usuario inicial: David (admin).
-- El hash se genera con scripts/hash-password.js y se pega aquí antes de cargar.
INSERT INTO usuarios (usuario, password, es_admin)
VALUES ('David', '__HASH_DAVID__', true)
ON CONFLICT (usuario) DO NOTHING;
