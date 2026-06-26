-- Orientación de la hoja de etiquetas: vertical (A4 portrait) u horizontal (landscape).
INSERT INTO config (clave, valor) VALUES ('hoja_orientacion', 'vertical')
ON CONFLICT (clave) DO NOTHING;
