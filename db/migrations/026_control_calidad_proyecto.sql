-- El control de calidad del despiece pasa a ser UNO POR PROYECTO (todos los muebles juntos),
-- y los archivos del despiece también quedan a nivel de proyecto.

ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb;  -- { id del punto: 'YYYY-MM-DD' }
ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS qc_notas text;

-- Lo ya marcado por mueble (migración 025): un punto queda revisado en el proyecto si estaba
-- marcado en TODOS sus muebles (con la fecha más reciente). Las observaciones se juntan con el nombre del mueble.
UPDATE proyectos p SET qc_checks = COALESCE((
  SELECT jsonb_object_agg(x.k, x.d) FROM (
    SELECT e.key AS k, max(e.value #>> '{}') AS d, count(*) AS n
      FROM proyecto_muebles m, jsonb_each(m.qc_checks) e
     WHERE m.proyecto_id = p.id GROUP BY e.key) x
   WHERE x.n = (SELECT count(*) FROM proyecto_muebles m2 WHERE m2.proyecto_id = p.id)), '{}'::jsonb)
 WHERE p.qc_checks = '{}'::jsonb;
UPDATE proyectos p SET qc_notas = (
  SELECT string_agg(m.nombre || ': ' || m.qc_notas, E'\n' ORDER BY m.orden)
    FROM proyecto_muebles m WHERE m.proyecto_id = p.id AND COALESCE(m.qc_notas, '') <> '')
 WHERE p.qc_notas IS NULL;
-- proyecto_muebles.qc_checks / qc_notas quedan OBSOLETAS.

-- Archivos: ya no dependen de un mueble (siguen ligados al proyecto).
ALTER TABLE proyecto_archivos DROP COLUMN IF EXISTS mueble_id;
CREATE INDEX IF NOT EXISTS idx_proyecto_archivos_proyecto ON proyecto_archivos (proyecto_id);

-- Lista de puntos de revisión pedida por el usuario (se sigue editando en Proyectos → Ajustes).
UPDATE config SET valor = '[{"id":"formas","texto":"Revisión de formas principales"},{"id":"prioridades","texto":"Revisión de prioridades en armado"},{"id":"medidas","texto":"Revisión de medidas principales"},{"id":"fondos","texto":"Revisión de fondos y voladizos"},{"id":"puertas","texto":"Revisión de distancias en cajones y puertas"},{"id":"filos","texto":"Revisión de filos"},{"id":"colores","texto":"Revisión de colores de material y colores de cantos"}]'
 WHERE clave = 'qc_items';
