-- Piezas de mueble: material (texto de Polyboard) y cantos/pegacanto por lado.
-- largo/ancho se guardan como medida FINAL (mm); la medida de corte se calcula
-- restando los cantos al optimizar. cantos = jsonb [{grupo:'largo'|'ancho', filo, mm}].
ALTER TABLE mueble_piezas ADD COLUMN IF NOT EXISTS material text;
ALTER TABLE mueble_piezas ADD COLUMN IF NOT EXISTS cantos jsonb;
