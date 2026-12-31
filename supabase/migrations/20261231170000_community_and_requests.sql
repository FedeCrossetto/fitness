-- Pedidos de seguimiento enviados, y comunidad automática para quienes tienen plan con entrenador.

-- ── Pedidos que mandé y todavía no me aceptaron ───────────────────
create or replace function public.social_sent_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(card order by created_at desc) filter (where card is not null), '[]'::jsonb)
  from (select private.social_card(auth.uid(), f.following_id) as card, f.created_at
    from public.user_follows f where f.follower_id = auth.uid() and f.status = 'pending'
      and not private.is_blocked_between(auth.uid(), f.following_id)) x
$$;
revoke all on function public.social_sent_requests() from public, anon;
grant execute on function public.social_sent_requests() to authenticated;

-- ── Comunidad automática ──────────────────────────────────────────
alter table public.communities add column if not exists auto_plan boolean not null default false;
comment on column public.communities.auto_plan is 'Entra sola la gente con plan del entrenador (Base o Mentoría), y sale cuando vence.';
create unique index if not exists uq_communities_auto on public.communities(trainer_id) where auto_plan;

alter table public.community_members add column if not exists auto boolean not null default false;
comment on column public.community_members.auto is 'Entró por su plan: participa mientras el plan esté vigente.';

-- A quién sacó el entrenador: no vuelve a entrar sola al renovar.
create table if not exists public.community_removed (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (community_id, user_id)
);
alter table public.community_removed enable row level security;
revoke all on public.community_removed from anon, authenticated;

-- Cada miembro solo puede tocar su marca de leído. Antes podía cambiar también el grupo de su fila.
revoke update on public.community_members from anon, authenticated;
grant update (last_read_at) on public.community_members to authenticated;

create or replace function private.is_live_member(p_community uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.community_members m join public.communities c on c.id = m.community_id
    where m.community_id = p_community and m.user_id = p_user
      and (not m.auto or (private.has_coach_plan(p_user)
        and exists (select 1 from public.profiles p where p.id = p_user and p.trainer_id = c.trainer_id))))
$$;
revoke all on function private.is_live_member(uuid, uuid) from public, anon, authenticated;

create or replace function private.is_community_member(p_community uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_community_trainer(p_community) or private.is_live_member(p_community, auth.uid())
$$;

create or replace function public.community_people(p_community uuid)
returns table (id uuid, full_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.avatar_url
  from public.profiles p
  where (p.id in (select m.user_id from public.community_members m where m.community_id = p_community)
      or p.id = (select c.trainer_id from public.communities c where c.id = p_community)
      or p.id in (select g.sender_id from public.community_messages g where g.community_id = p_community))
    and private.is_community_member(p_community)
$$;

-- La crea la primera vez que hace falta, con el nombre de la app y del entrenador.
create or replace function private.auto_community(p_trainer uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text; v_logo text;
begin
  select id into v_id from public.communities where trainer_id = p_trainer and auto_plan;
  if found then return v_id; end if;
  select 'Comunidad ' || coalesce(nullif(trim(b.app_name), ''), 'Reset') || coalesce(' by ' || nullif(trim(p.full_name), ''), ''), b.logo_url
    into v_name, v_logo
    from public.profiles p left join public.trainer_branding b on b.trainer_id = p.id
    where p.id = p_trainer and p.role in ('trainer', 'admin');
  if v_name is null then return null; end if;
  insert into public.communities (trainer_id, name, description, avatar_url, auto_plan)
    values (p_trainer, v_name, 'El grupo de quienes entrenan con un plan Base o Mentoría 1 a 1.', v_logo, true)
    on conflict (trainer_id) where auto_plan do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.communities where trainer_id = p_trainer and auto_plan;
  else
    insert into public.community_messages (community_id, sender_id, content, kind)
      values (v_id, p_trainer, '¡Te damos la bienvenida a la comunidad! Acá compartimos avances, dudas y motivación.', 'system');
  end if;
  return v_id;
end $$;

-- Suma a alguien a la comunidad de su entrenador si tiene plan. Avisa en el chat solo la primera vez.
create or replace function private.join_community(p_user uuid, p_announce boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare v_trainer uuid; v_name text; v_id uuid;
begin
  select trainer_id, nullif(split_part(trim(full_name), ' ', 1), '') into v_trainer, v_name
    from public.profiles where id = p_user and role = 'client';
  if v_trainer is null or not private.has_coach_plan(p_user) then return; end if;
  v_id := private.auto_community(v_trainer);
  if v_id is null or exists (select 1 from public.community_removed where community_id = v_id and user_id = p_user) then return; end if;
  insert into public.community_members (community_id, user_id, auto, last_read_at) values (v_id, p_user, true, now()) on conflict do nothing;
  if found and p_announce and v_name is not null then
    insert into public.community_messages (community_id, content, kind) values (v_id, v_name || ' se sumó a la comunidad 👋', 'auto');
  end if;
end $$;
revoke all on function private.auto_community(uuid) from public, anon, authenticated;
revoke all on function private.join_community(uuid, boolean) from public, anon, authenticated;

-- Nunca frena un pago ni un alta: si algo falla acá, se avisa y se sigue.
create or replace function private.on_plan_join_community() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'subscriptions' then perform private.join_community(new.user_id);
  else perform private.join_community(new.id); end if;
  return null;
exception when others then
  raise warning 'join_community: %', sqlerrm;
  return null;
end $$;
drop trigger if exists on_plan_join_community on public.subscriptions;
create trigger on_plan_join_community after insert or update of status, started_at on public.subscriptions
  for each row when (new.status = 'active') execute function private.on_plan_join_community();
drop trigger if exists on_trainer_join_community on public.profiles;
create trigger on_trainer_join_community after update of trainer_id on public.profiles
  for each row when (new.trainer_id is not null and new.trainer_id is distinct from old.trainer_id) execute function private.on_plan_join_community();

-- Altas y bajas a mano, desde el panel o la app del entrenador.
create or replace function private.on_community_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if exists (select 1 from public.communities where id = new.community_id and auto_plan) then
      new.auto := private.has_coach_plan(new.user_id);
      delete from public.community_removed where community_id = new.community_id and user_id = new.user_id;
    end if;
    return new;
  end if;
  insert into public.community_removed (community_id, user_id)
    select old.community_id, old.user_id from public.communities c
    where c.id = old.community_id and c.auto_plan and c.trainer_id = auth.uid()
      and exists (select 1 from auth.users where id = old.user_id)
    on conflict do nothing;
  return old;
end $$;
drop trigger if exists on_community_member_add on public.community_members;
create trigger on_community_member_add before insert on public.community_members for each row execute function private.on_community_member();
drop trigger if exists on_community_member_remove on public.community_members;
create trigger on_community_member_remove after delete on public.community_members for each row execute function private.on_community_member();

-- Cada quien borra lo suyo; el entrenador, cualquier mensaje.
drop policy if exists "community_messages: delete own or trainer" on public.community_messages;
create policy "community_messages: delete own or trainer" on public.community_messages for delete to authenticated
  using (private.is_community_trainer(community_id) or (sender_id = auth.uid() and kind = 'user'));

-- Lo que ve la app: la comunidad automática en la que participo (o la que administro).
create or replace function public.my_community() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description, 'avatar_url', c.avatar_url, 'trainer_id', c.trainer_id,
    'mine', c.trainer_id = auth.uid(),
    'unread', (select count(*) from public.community_messages g where g.community_id = c.id and g.kind = 'user' and g.sender_id is distinct from auth.uid()
      and g.created_at > coalesce(case when c.trainer_id = auth.uid() then c.trainer_last_read_at
        else (select m.last_read_at from public.community_members m where m.community_id = c.id and m.user_id = auth.uid()) end, '-infinity')),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'username', s.username, 'avatar_url', p.avatar_url, 'coach', p.id = c.trainer_id)
        order by (p.id = c.trainer_id) desc, (p.avatar_url is null), p.full_name)
      from public.profiles p left join public.social_profiles s on s.user_id = p.id
      where (p.id = c.trainer_id or private.is_live_member(c.id, p.id))
        and (p.id = auth.uid() or p.id = c.trainer_id or not private.is_blocked_between(auth.uid(), p.id))
        and (p.id = c.trainer_id or p.id in (select m.user_id from public.community_members m where m.community_id = c.id))), '[]'::jsonb))
  from public.communities c
  where c.auto_plan and c.is_active and (c.trainer_id = auth.uid() or private.is_live_member(c.id, auth.uid()))
  order by (c.trainer_id = auth.uid()) desc limit 1
$$;
revoke all on function public.my_community() from public, anon;
grant execute on function public.my_community() to authenticated;

-- Lo que ve el entrenador en el panel: también quién quedó afuera porque se le venció el plan.
create or replace function public.community_roster(p_community uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.id, 'name', p.full_name, 'avatar_url', p.avatar_url,
      'joined_at', m.joined_at, 'auto', m.auto, 'live', private.is_live_member(m.community_id, m.user_id)) order by m.joined_at), '[]'::jsonb)
  from public.community_members m join public.profiles p on p.id = m.user_id
  where m.community_id = p_community and private.is_community_trainer(p_community)
$$;
revoke all on function public.community_roster(uuid) from public, anon;
grant execute on function public.community_roster(uuid) to authenticated;

-- El perfil de otra persona muestra su comunidad.
create or replace function public.social_profile(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  visible boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.user_blocks where blocker_id = p_user and blocked_id = me) then return null; end if;
  visible := private.can_view_profile(me, p_user);
  return (select private.social_card(me, p_user) || jsonb_build_object(
      'bio', s.bio, 'link', s.link, 'can_view', visible,
      'blocked', exists (select 1 from public.user_blocks where blocker_id = me and blocked_id = p_user),
      'requested_me', exists (select 1 from public.user_follows where follower_id = p_user and following_id = me and status = 'pending'),
      'followers', (select count(*) from public.user_follows where following_id = p_user and status = 'accepted'),
      'following', (select count(*) from public.user_follows where follower_id = p_user and status = 'accepted'),
      'workouts', (select count(*) from public.workout_logs where user_id = p_user and completed is not false and visibility = 'public'),
      'followed_by', coalesce((select jsonb_agg(x.full_name) from (
        select p.full_name from public.user_follows mine
        join public.user_follows theirs on theirs.follower_id = mine.following_id and theirs.following_id = p_user and theirs.status = 'accepted'
        join public.profiles p on p.id = mine.following_id
        where mine.follower_id = me and mine.status = 'accepted' and not private.is_blocked_between(me, p.id)
        order by theirs.created_at limit 3) x), '[]'::jsonb),
      'photos', case when visible then coalesce((select jsonb_agg(jsonb_build_object('log_id', x.id, 'path', x.photo_url)) from (
        select l.id, l.photo_url from public.workout_logs l
        where l.user_id = p_user and l.visibility = 'public' and l.photo_url is not null and split_part(l.photo_url, '/', 1) = p_user::text
        order by coalesce(l.performed_at, l.created_at) desc limit 12) x), '[]'::jsonb) else '[]'::jsonb end,
      'community', (select jsonb_build_object('id', c.id, 'name', c.name, 'avatar_url', c.avatar_url) from public.communities c
        where c.auto_plan and c.is_active and (c.trainer_id = p_user or private.is_live_member(c.id, p_user))
          and (visible or private.is_community_member(c.id))
        order by (c.trainer_id = p_user) desc limit 1))
    from public.social_profiles s where s.user_id = p_user);
end $$;

-- ── Avisos del chat ───────────────────────────────────────────────
-- Un aviso cuando hay algo nuevo, no uno por mensaje: quien ya tiene mensajes sin leer
-- no recibe otro hasta que entra. Los del entrenador avisan siempre.
create or replace function public.community_push_targets(p_message uuid) returns table (user_id uuid, locale text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.locale
  from public.community_messages g
  join public.communities c on c.id = g.community_id and c.is_active
  join public.profiles p on p.id = c.trainer_id or p.id in (select m.user_id from public.community_members m where m.community_id = c.id)
  left join public.community_members m on m.community_id = c.id and m.user_id = p.id
  left join public.social_profiles s on s.user_id = p.id
  where g.id = p_message and p.id is distinct from g.sender_id
    and (p.id = c.trainer_id or private.is_live_member(c.id, p.id))
    and coalesce((s.notify ->> 'community')::boolean, true)
    and (g.sender_id = c.trainer_id or not exists (
      select 1 from public.community_messages x where x.community_id = c.id and x.kind = 'user' and x.id <> g.id and x.created_at <= g.created_at
        and x.sender_id is distinct from p.id
        and x.created_at > coalesce(case when p.id = c.trainer_id then c.trainer_last_read_at else m.last_read_at end, '-infinity')))
$$;
revoke all on function public.community_push_targets(uuid) from public, anon, authenticated;
grant execute on function public.community_push_targets(uuid) to service_role;

insert into public.push_webhook_config (name, secret)
values ('community', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

create or replace function private.push_community() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_secret text;
begin
  select secret into v_secret from public.push_webhook_config where name = 'community';
  if v_secret is not null then
    perform net.http_post(
      url := 'https://lddadlaqvvqelbftvgpd.supabase.co/functions/v1/push-community',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-webhook-secret', v_secret),
      body := jsonb_build_object('id', new.id));
  end if;
  return null;
exception when others then
  return null;
end $$;
revoke all on function private.push_community() from public, anon, authenticated;

-- ── Quienes ya tienen plan entran ahora, sin avisos ───────────────
do $$
declare r record;
begin
  for r in select distinct s.user_id from public.subscriptions s where s.status in ('active', 'cancelled') loop
    perform private.join_community(r.user_id, false);
  end loop;
end $$;

drop trigger if exists on_community_message_push on public.community_messages;
create trigger on_community_message_push after insert on public.community_messages
  for each row when (new.kind <> 'auto') execute function private.push_community();
