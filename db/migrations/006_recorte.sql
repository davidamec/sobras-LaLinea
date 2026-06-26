-- Config del recorte de sobras candidatas (preselección por mejor ajuste).
-- recorte_activo: si se limita la cantidad de sobras que ve el optimizador.
-- recorte_max: cuántas sobras candidatas considerar cuando el recorte está activo.
INSERT INTO config (clave, valor) VALUES ('recorte_activo', 'false')
ON CONFLICT (clave) DO NOTHING;
INSERT INTO config (clave, valor) VALUES ('recorte_max', '60')
ON CONFLICT (clave) DO NOTHING;
