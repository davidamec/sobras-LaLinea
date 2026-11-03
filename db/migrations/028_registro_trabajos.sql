-- Registro de trabajos (Proyectos → 📒 Registro de trabajos): proyecto culminado y cobrado, con la fecha
-- de cobro (el mes en que se contabiliza), notas del trabajo realizado y fotos.

-- NULL = aún no culminado/cobrado. Lo cobrado es el precio final del proyecto (el negociado o el calculado).
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS cobrado_fecha date;
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS registro_notas text;

-- Fotos del trabajo realizado: se guardan en public/uploads/trabajos/ (volumen de Docker, NO se sirven como
-- estático: se ven solo con sesión por /api/proyectos/fotos/:id). miniatura = versión chica para las listas.
CREATE TABLE IF NOT EXISTS proyecto_fotos (
  id          serial PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
  archivo     text NOT NULL,
  miniatura   text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proyecto_fotos_proyecto ON proyecto_fotos (proyecto_id);
CREATE INDEX IF NOT EXISTS idx_proyectos_cobrado ON proyectos (cobrado_fecha) WHERE cobrado_fecha IS NOT NULL;
