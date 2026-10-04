-- Control de calidad del despiece (pestaña ✅ Control de calidad del proyecto), por mueble:
-- casillas de revisión con la fecha en que se marcaron, observaciones y archivos del despiece.

-- Casillas marcadas: { "<id del punto>": "YYYY-MM-DD" }. Los puntos se definen en config.qc_items.
ALTER TABLE proyecto_muebles ADD COLUMN IF NOT EXISTS qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE proyecto_muebles ADD COLUMN IF NOT EXISTS qc_notas text;

-- Archivos del despiece (respaldo): se guardan en public/uploads/despieces/ (volumen de Docker,
-- NO se sirve como estático: se descargan solo con sesión por /api/proyectos/archivos/:id).
CREATE TABLE IF NOT EXISTS proyecto_archivos (
  id          serial PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
  mueble_id   integer NOT NULL REFERENCES proyecto_muebles(id) ON DELETE CASCADE,
  nombre      text NOT NULL,           -- nombre original del archivo
  archivo     text NOT NULL,           -- nombre en disco
  tamano      integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proyecto_archivos_mueble ON proyecto_archivos (mueble_id);

-- Puntos de revisión por defecto (editables en Proyectos → Ajustes).
INSERT INTO config (clave, valor) VALUES ('qc_items',
  '[{"id":"medidas","texto":"Revisión de medidas principales"},{"id":"filos","texto":"Revisión de filos"},{"id":"puertas","texto":"Revisión de medidas de puertas y cajones"}]')
ON CONFLICT (clave) DO NOTHING;
