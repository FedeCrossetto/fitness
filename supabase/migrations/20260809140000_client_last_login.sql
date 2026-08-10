-- Registro real de actividad: última vez que el alumno abrió sesión en la app.
-- Alimenta las tarjetas "Clientes activos / inactivos (7 días)" del dashboard.
alter table public.profiles
  add column if not exists last_login_at timestamptz;

create index if not exists profiles_last_login_idx
  on public.profiles (trainer_id, last_login_at desc);

-- El cliente solo puede marcar SU propio login (usa auth.uid(), no recibe id).
create or replace function public.touch_last_login()
returns void
language sql
volatile
security definer
set search_path = public
as $$
  update public.profiles
     set last_login_at = now()
   where id = auth.uid();
$$;

grant execute on function public.touch_last_login() to authenticated;

-- Realtime: el panel del entrenador escucha los cambios de last_login_at.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;
