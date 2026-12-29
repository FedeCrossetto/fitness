-- Las cuentas nuevas nacen públicas: cualquiera en la app ve sus seguidores y sus entrenamientos públicos.
-- Las que ya existen no cambian. Se pasa a privada en Ajustes → Privacidad y social.
alter table public.social_profiles alter column is_private set default false;

-- Compartir un grupo dejaba leer la ficha entera de los demás, con teléfono y objetivo.
-- El chat solo necesita nombre y foto.
create or replace function public.community_people(p_community uuid)
returns table (id uuid, full_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.avatar_url
  from public.profiles p
  where (p.id in (select m.user_id from public.community_members m where m.community_id = p_community)
      or p.id = (select c.trainer_id from public.communities c where c.id = p_community))
    and (exists (select 1 from public.community_members m where m.community_id = p_community and m.user_id = auth.uid())
      or exists (select 1 from public.communities c where c.id = p_community and c.trainer_id = auth.uid()))
$$;
revoke all on function public.community_people(uuid) from public, anon;
grant execute on function public.community_people(uuid) to authenticated;

drop policy if exists "profiles: community peer read" on public.profiles;
