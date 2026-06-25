-- Configuración global de la app (clave/valor). Por ahora: ancho de sierra (kerf).
CREATE TABLE IF NOT EXISTS config (
  clave text PRIMARY KEY,
  valor text NOT NULL
);
INSERT INTO config (clave, valor) VALUES ('kerf_mm', '4')
ON CONFLICT (clave) DO NOTHING;
