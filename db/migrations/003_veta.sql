-- Marca si el material tiene veta (textura direccional).
-- Cuando es true, el optimizador no rota las piezas (respeta el sentido de la veta).
ALTER TABLE materiales ADD COLUMN IF NOT EXISTS tiene_veta boolean NOT NULL DEFAULT false;
