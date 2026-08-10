-- Agrega 'PRE' (pre-entreno) como tipo de comida válido, junto a
-- DES/ALM/MER/CEN/COL (mismo patrón que 0031_meal_intermediate.sql agregó 'COL').
alter table public.meal_logs drop constraint if exists meal_logs_meal_type_check;
alter table public.meal_logs
  add constraint meal_logs_meal_type_check
  check (meal_type in ('DES', 'ALM', 'MER', 'CEN', 'COL', 'PRE'));
