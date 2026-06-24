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

-- Catálogo de colores (con costo opcional, se madura después)
CREATE TABLE IF NOT EXISTS colores (
  id         serial PRIMARY KEY,
  nombre     text UNIQUE NOT NULL,
  costo      numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Sobras (inventario de retales de melamina)
CREATE TABLE IF NOT EXISTS sobras (
  id           serial PRIMARY KEY,
  color        text    NOT NULL,
  grosor       integer NOT NULL,          -- mm: 15, 18, 25...
  largo        numeric NOT NULL,          -- mm (medida real)
  ancho        numeric NOT NULL,          -- mm (medida real)
  cantidad     integer NOT NULL DEFAULT 1,
  estado       text    NOT NULL DEFAULT 'disponible',  -- disponible | reservada | bloqueada
  motivo       text,
  por_refilar  boolean NOT NULL DEFAULT false,
  refilar_izq  numeric NOT NULL DEFAULT 0,
  refilar_der  numeric NOT NULL DEFAULT 0,
  refilar_sup  numeric NOT NULL DEFAULT 0,
  refilar_inf  numeric NOT NULL DEFAULT 0,
  nota_estado  text,
  ubicacion    text,
  notas        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_estado CHECK (estado IN ('disponible','reservada','bloqueada'))
);
CREATE INDEX IF NOT EXISTS idx_sobras_color_grosor ON sobras (color, grosor);
CREATE INDEX IF NOT EXISTS idx_sobras_estado ON sobras (estado);

-- Usuario inicial: David (admin).
-- El hash se genera con scripts/hash-password.js y se pega aquí antes de cargar.
INSERT INTO usuarios (usuario, password, es_admin)
VALUES ('David', '__HASH_DAVID__', true)
ON CONFLICT (usuario) DO NOTHING;
