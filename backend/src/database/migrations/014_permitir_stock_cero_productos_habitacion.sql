-- =========================================================================
-- MIGRACIÓN 014: PERMITIR STOCK 0 EN PRODUCTOS_HABITACION
-- Hábitat EC - Evita error 23514 cuando se reserva la última habitación
-- =========================================================================

ALTER TABLE productos_habitacion
  DROP CONSTRAINT IF EXISTS productos_habitacion_cantidad_cuartos_inventario_check;

ALTER TABLE productos_habitacion
  ADD CONSTRAINT productos_habitacion_cantidad_cuartos_inventario_check
  CHECK (cantidad_cuartos_inventario >= 0);
