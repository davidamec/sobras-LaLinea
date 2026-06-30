-- 015: Agrega columna datos (JSONB) a muebles para guardar la paleta de
-- materiales y cantos definida a nivel de proyecto (no por pieza).
-- Formato: { materiales: [{material_id, nombre, color_hex, grosor}], cantos: [{id, nombre, mm, color}] }

ALTER TABLE muebles ADD COLUMN IF NOT EXISTS datos JSONB;
