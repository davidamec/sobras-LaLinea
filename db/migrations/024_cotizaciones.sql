-- Cotización para el cliente: una por proyecto, con un bloque por mueble (foto + descripción + precio),
-- tiempo de entrega y condiciones de pago. Los textos con formato se guardan como HTML ya limpiado.

-- Numeración automática: el número se asigna la primera vez que se imprime la cotización.
CREATE SEQUENCE IF NOT EXISTS cot_numero_seq;
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS cot_numero integer UNIQUE;
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS cot_fecha date;
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS cot_tiempo_entrega text;
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS cot_condiciones text;          -- condiciones de pago (HTML)

ALTER TABLE proyecto_muebles ADD COLUMN IF NOT EXISTS cot_descripcion text;   -- descripción para el cliente (HTML)
ALTER TABLE proyecto_muebles ADD COLUMN IF NOT EXISTS cot_precio numeric;     -- precio en la cotización, CON IVA (NULL = sugerido)
ALTER TABLE proyecto_muebles ADD COLUMN IF NOT EXISTS cot_foto text;          -- archivo en public/img/cotizaciones/

-- Encabezado y textos por defecto (Proyectos → Ajustes → Cotizaciones).
INSERT INTO config (clave, valor) VALUES
  ('cot_empresa_nombre', ''), ('cot_empresa_ruc', ''), ('cot_empresa_direccion', ''),
  ('cot_empresa_telefono', ''), ('cot_empresa_correo', ''), ('cot_logo', ''),
  ('cot_tiempo_entrega', ''), ('cot_condiciones', '')
ON CONFLICT (clave) DO NOTHING;
