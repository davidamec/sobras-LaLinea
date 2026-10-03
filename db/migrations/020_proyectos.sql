-- Pestaña "Proyectos": costos de insumos por trabajo, agrupados por cliente.
-- Tableros y cantos entran como un solo valor (el total que da Polyboard).
-- Herrajes y eléctricos son un catálogo de PRECIOS de referencia (no inventario).
-- Al agregar un insumo a un proyecto su precio se congela en proyecto_items,
-- así cambiar el catálogo no altera los proyectos ya hechos.

CREATE TABLE IF NOT EXISTS clientes (
  id          serial PRIMARY KEY,
  nombre      text NOT NULL,
  telefono    text,
  direccion   text,
  facturacion text,                 -- datos de facturación: texto libre
  notas       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS insumos (
  id          serial PRIMARY KEY,
  tipo        text NOT NULL,                     -- herraje | electrico
  nombre      text NOT NULL,
  marca       text,
  unidad      text NOT NULL DEFAULT 'unidad',    -- unidad | par | juego | metro | ...
  precio      numeric NOT NULL DEFAULT 0,        -- precio de referencia por unidad
  foto        text,                              -- archivo en public/img/insumos/
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_insumo_tipo CHECK (tipo IN ('herraje','electrico'))
);
CREATE INDEX IF NOT EXISTS idx_insumos_tipo ON insumos (tipo);

-- Un cliente con proyectos no se puede borrar (FK sin cascada).
CREATE TABLE IF NOT EXISTS proyectos (
  id                serial PRIMARY KEY,
  cliente_id        integer NOT NULL REFERENCES clientes(id),
  nombre            text NOT NULL,
  fecha             date NOT NULL DEFAULT CURRENT_DATE,
  notas             text,
  costo_polyboard   numeric NOT NULL DEFAULT 0,   -- tableros + cantos (total de Polyboard)
  dias_construccion numeric NOT NULL DEFAULT 0.5, -- en pasos de 0.5, mínimo 0.5
  dias_instalacion  numeric NOT NULL DEFAULT 0,   -- en pasos de 0.5, puede ser 0
  tarifa_dia        numeric NOT NULL DEFAULT 25,  -- congelada al crear el proyecto
  transporte        numeric NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proyectos_cliente ON proyectos (cliente_id);

-- Líneas del proyecto: herrajes y eléctricos (del catálogo) y estructuras metálicas (texto libre).
CREATE TABLE IF NOT EXISTS proyecto_items (
  id          serial PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
  tipo        text NOT NULL,                                -- herraje | electrico | estructura
  insumo_id   integer REFERENCES insumos(id) ON DELETE SET NULL,
  descripcion text NOT NULL,                                -- copiado del catálogo al agregar
  marca       text,
  unidad      text,
  cantidad    numeric NOT NULL DEFAULT 1,
  precio_unit numeric NOT NULL DEFAULT 0,                   -- precio congelado
  orden       integer NOT NULL DEFAULT 0,
  CONSTRAINT chk_item_tipo CHECK (tipo IN ('herraje','electrico','estructura'))
);
CREATE INDEX IF NOT EXISTS idx_proyecto_items_proyecto ON proyecto_items (proyecto_id);

-- Tarifa por día de mano de obra (se cambia en Ajustes).
INSERT INTO config (clave, valor) VALUES ('tarifa_dia', '25')
ON CONFLICT (clave) DO NOTHING;
