-- Proyectos con varios muebles (pestañas tipo hojas de Excel).
-- Cada mueble tiene su Polyboard, herrajes, eléctricos, estructuras, mano de obra y transporte.
-- Lo global del proyecto: cliente, % de ganancia por rubro, IVA y tarifa por día.

CREATE TABLE IF NOT EXISTS proyecto_muebles (
  id                  serial PRIMARY KEY,
  proyecto_id         integer NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
  nombre              text NOT NULL,
  orden               integer NOT NULL DEFAULT 0,
  costo_polyboard     numeric NOT NULL DEFAULT 0,       -- tableros + cantos (total de Polyboard)
  polyboard_con_iva   boolean NOT NULL DEFAULT true,
  estructuras_con_iva boolean NOT NULL DEFAULT true,
  dias_construccion   numeric NOT NULL DEFAULT 0.5,     -- pasos de 0.5, mínimo 0.5 por mueble
  dias_instalacion    numeric NOT NULL DEFAULT 0,       -- pasos de 0.5, puede ser 0
  transporte          numeric NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proyecto_muebles_proyecto ON proyecto_muebles (proyecto_id);

-- Las líneas (herrajes, eléctricos, estructuras) pasan a pertenecer a un mueble.
ALTER TABLE proyecto_items ADD COLUMN IF NOT EXISTS mueble_id integer REFERENCES proyecto_muebles(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_proyecto_items_mueble ON proyecto_items (mueble_id);

-- Proyectos existentes: un mueble con sus datos actuales (mismo nombre que el proyecto).
INSERT INTO proyecto_muebles (proyecto_id, nombre, orden, costo_polyboard, polyboard_con_iva, estructuras_con_iva,
                              dias_construccion, dias_instalacion, transporte)
SELECT p.id, p.nombre, 0, p.costo_polyboard, p.polyboard_con_iva, p.estructuras_con_iva,
       p.dias_construccion, p.dias_instalacion, p.transporte
  FROM proyectos p
 WHERE NOT EXISTS (SELECT 1 FROM proyecto_muebles m WHERE m.proyecto_id = p.id);

UPDATE proyecto_items it SET mueble_id = m.id
  FROM proyecto_muebles m
 WHERE it.mueble_id IS NULL AND m.proyecto_id = it.proyecto_id AND m.orden = 0;

ALTER TABLE proyecto_items ALTER COLUMN mueble_id SET NOT NULL;

-- proyectos.costo_polyboard, polyboard_con_iva, estructuras_con_iva, dias_construccion, dias_instalacion
-- y transporte quedan OBSOLETAS (los datos viven en proyecto_muebles). Se conservan para poder volver atrás.
