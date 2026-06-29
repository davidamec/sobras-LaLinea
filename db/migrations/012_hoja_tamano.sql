-- Tamaño de hoja de etiquetas: A4 o A5 (para lotes más pequeños).
INSERT INTO config (clave, valor) VALUES ('hoja_tamano', 'A4')
ON CONFLICT (clave) DO NOTHING;
