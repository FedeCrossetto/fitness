-- Entrenamientos de Reset subidos a Strava. Sirve para no subir dos veces el mismo
-- y para no ofrecer registrar en el plan una actividad que salió de la propia app.
create table if not exists public.strava_uploads (
  workout_log_id uuid        primary key references public.workout_logs(id) on delete cascade,
  user_id        uuid        not null references auth.users(id) on delete cascade,
  activity_id    bigint,
  created_at     timestamptz not null default now()
);
create index if not exists idx_strava_uploads_user on public.strava_uploads(user_id);
alter table public.strava_uploads enable row level security;
revoke all on public.strava_uploads from anon, authenticated;

create or replace function public.get_my_strava_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object(
        'connected', true,
        'connected_at', c.connected_at,
        'last_sync_at', c.last_sync_at,
        'can_upload', coalesce(c.scope, '') like '%activity:write%')
       from public.strava_connections c where c.user_id = auth.uid()),
    jsonb_build_object('connected', false)
  );
$$;
revoke all on function public.get_my_strava_status() from public, anon;
grant execute on function public.get_my_strava_status() to authenticated;

-- Los datos de Strava no se guardan más de 7 días (política 6.2).
create or replace function private.purge_expired_strava_data()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.strava_activities where fetched_at <= now() - interval '7 days';
  delete from public.strava_uploads where created_at <= now() - interval '7 days';
  delete from public.strava_oauth_states where created_at <= now() - interval '1 day';
$$;
revoke all on function private.purge_expired_strava_data() from public, anon, authenticated;

notify pgrst, 'reload schema';
