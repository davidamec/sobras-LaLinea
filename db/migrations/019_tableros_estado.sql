-- Tableros: agregar estados 'reservada' y 'utilizada' (igual que sobras)
-- para que las órdenes de corte puedan reservar/consumir tableros.
ALTER TABLE tableros DROP CONSTRAINT IF EXISTS chk_tab_estado;
ALTER TABLE tableros ADD CONSTRAINT chk_tab_estado
  CHECK (estado IN ('disponible','reservada','bloqueada','utilizada'));
