-- Quién ve cada entrenamiento: 'private' solo su dueño, 'coach' también su coach, 'public' también sus seguidores
-- (o cualquiera, si el perfil es abierto). Hasta ahora el coach veía también los privados.
alter table public.workout_logs drop constraint if exists workout_logs_visibility_check;
alter table public.social_profiles drop constraint if exists social_profiles_default_visibility_check;

do $$
begin
  -- Solo la primera vez: los privados de antes los veía el coach, y lo siguen siendo así.
  if to_regprocedure('private.coach_can_see_log(uuid, text)') is null then
    update public.workout_logs set visibility = 'coach' where visibility = 'private';
    update public.social_profiles set default_visibility = 'coach' where default_visibility = 'private';
  end if;
end $$;

alter table public.workout_logs add constraint workout_logs_visibility_check check (visibility in ('private', 'coach', 'public'));
alter table public.social_profiles add constraint social_profiles_default_visibility_check check (default_visibility in ('private', 'coach', 'public'));

create or replace function private.coach_can_see_log(p_owner uuid, p_visibility text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_visibility <> 'private' and private.is_my_client(p_owner)
$$;
revoke all on function private.coach_can_see_log(uuid, text) from public, anon;
grant execute on function private.coach_can_see_log(uuid, text) to authenticated;

drop policy if exists "workout_logs: trainer reads clients" on public.workout_logs;
create policy "workout_logs: trainer reads clients" on public.workout_logs
  for select to authenticated using (private.coach_can_see_log(user_id, visibility));

-- De acá salen los permisos de likes y comentarios.
create or replace function private.can_see_workout_log(p_log uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workout_logs wl
    where wl.id = p_log
      and (wl.user_id = auth.uid() or private.coach_can_see_log(wl.user_id, wl.visibility))
  );
$$;

-- La foto de un entrenamiento privado está en la misma carpeta que las de progreso: esas el coach las sigue viendo.
create or replace function private.is_private_workout_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_logs l
    where l.photo_url = p_name and l.visibility = 'private' and split_part(p_name, '/', 1) = l.user_id::text)
$$;
revoke all on function private.is_private_workout_photo(text) from public, anon;
grant execute on function private.is_private_workout_photo(text) to authenticated;

drop policy if exists "progress-photos: trainer reads clients" on storage.objects;
create policy "progress-photos: trainer reads clients" on storage.objects
  for select to authenticated using (
    bucket_id = 'progress-photos' and private.is_my_client(((storage.foldername(name))[1])::uuid)
    and not private.is_private_workout_photo(name));
