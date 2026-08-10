-- Metadata estilo Hevy para el resumen de entrenamiento:
-- foto, visibilidad, gimnasio y fecha/hora real de la sesión.
alter table public.workout_logs
  add column if not exists photo_url text,
  add column if not exists visibility text not null default 'private',
  add column if not exists gym_name text,
  add column if not exists performed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'workout_logs_visibility_check'
  ) then
    alter table public.workout_logs
      add constraint workout_logs_visibility_check
      check (visibility in ('private', 'public'));
  end if;
end $$;
