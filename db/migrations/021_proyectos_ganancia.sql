-- Proyectos: ganancia por rubro, IVA y valores que vienen con IVA.
-- Todos los costos se llevan SIN IVA (el IVA de compras vuelve como crédito tributario);
-- la ganancia se suma por rubro (costo × %) y el IVA se calcula al final sobre el precio.

-- Polyboard siempre trae IVA: los proyectos ya cargados se marcan "con IVA" (pedido del usuario).
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS polyboard_con_iva boolean NOT NULL DEFAULT true;

-- Estructuras metálicas: las ya cargadas se ingresaron sin IVA; las nuevas vienen con IVA por defecto.
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS estructuras_con_iva boolean;
UPDATE proyectos SET estructuras_con_iva = false WHERE estructuras_con_iva IS NULL;
ALTER TABLE proyectos ALTER COLUMN estructuras_con_iva SET DEFAULT true;
ALTER TABLE proyectos ALTER COLUMN estructuras_con_iva SET NOT NULL;

-- IVA y % de ganancia por rubro, congelados en cada proyecto (se editan en el proyecto).
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS iva_pct numeric NOT NULL DEFAULT 15;
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS ganancia_pct jsonb NOT NULL DEFAULT
  '{"polyboard":30,"herrajes":30,"electricos":30,"estructuras":30,"construccion":30,"instalacion":30,"transporte":30}';

-- Valores por defecto para proyectos nuevos (Proyectos → Ajustes).
INSERT INTO config (clave, valor) VALUES ('iva_pct', '15')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('ganancia_pct',
  '{"polyboard":30,"herrajes":30,"electricos":30,"estructuras":30,"construccion":30,"instalacion":30,"transporte":30}')
ON CONFLICT (clave) DO NOTHING;
