-- Tiempo máximo de cálculo del optimizador (segundos), configurable.
INSERT INTO config (clave, valor) VALUES ('timeout_s', '30')
ON CONFLICT (clave) DO NOTHING;
