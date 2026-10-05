-- Corrige una restricción vieja: la 002 creó chk_estado (solo 'disponible','bloqueada') y la 016 agregó
-- sobras_estado_check (disponible/reservada/bloqueada/utilizada) sin quitar la vieja. Donde chk_estado
-- exista, impide reservar o marcar como utilizadas las sobras. La validación queda en sobras_estado_check.
ALTER TABLE sobras DROP CONSTRAINT IF EXISTS chk_estado;
