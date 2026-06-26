-- Sesiones de ingreso: ingreso en lote de sobras con conteo de etiquetas por hoja.
-- Cada sobra ingresada en una sesión es una sobra normal del inventario, marcada
-- con sesion_id, para poder retomar/reimprimir la sesión desde cualquier dispositivo.
CREATE TABLE IF NOT EXISTS sesiones_ingreso (
  id         serial PRIMARY KEY,
  nombre     text,
  estado     text NOT NULL DEFAULT 'abierta',  -- abierta | cerrada
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at  timestamptz,
  CONSTRAINT chk_sesion_estado CHECK (estado IN ('abierta','cerrada'))
);

ALTER TABLE sobras ADD COLUMN IF NOT EXISTS sesion_id integer REFERENCES sesiones_ingreso(id);
CREATE INDEX IF NOT EXISTS idx_sobras_sesion ON sobras (sesion_id);

-- Cuántas etiquetas entran en una hoja (vertical). Configurable.
INSERT INTO config (clave, valor) VALUES ('etiquetas_por_hoja', '36')
ON CONFLICT (clave) DO NOTHING;
