-- Vincula cada pieza de mueble a un material del catálogo (cuando se logra mapear
-- en la importación: nombre "Marca Color" + grosor). Queda null si no hubo match.
ALTER TABLE mueble_piezas ADD COLUMN IF NOT EXISTS material_id integer REFERENCES materiales(id);
