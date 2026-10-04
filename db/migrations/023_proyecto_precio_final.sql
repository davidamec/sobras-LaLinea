-- Precio final negociado de un proyecto (CON IVA), escrito a mano en el Resumen.
-- NULL = sin precio negociado (se usa el calculado). La diferencia con el calculado,
-- descontado su IVA, se suma (o se resta) de la ganancia.
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS precio_final numeric;
