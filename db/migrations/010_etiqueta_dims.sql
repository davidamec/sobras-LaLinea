-- Tamaño de etiqueta configurable (mm). Lo usa el previsualizador A4 y la impresión.
INSERT INTO config (clave, valor) VALUES ('etiqueta_ancho_mm', '40')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('etiqueta_alto_mm', '30')
ON CONFLICT (clave) DO NOTHING;
