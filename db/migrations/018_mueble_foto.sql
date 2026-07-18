-- Agrega columna foto (TEXT, nombre de archivo/ruta) a muebles y muebles_parametricos
ALTER TABLE muebles ADD COLUMN IF NOT EXISTS foto TEXT;
ALTER TABLE muebles_parametricos ADD COLUMN IF NOT EXISTS foto TEXT;
