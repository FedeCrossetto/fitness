-- Los entrenamientos nuevos los ven los seguidores, salvo que la persona elija "Solo yo".
-- Esa elección queda en social_profiles.default_visibility. Los ya guardados no cambian.
do $$
begin
  -- Solo la primera vez: "Solo yo" era el valor de fábrica, no algo que alguien hubiera elegido.
  if (select column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'social_profiles' and column_name = 'default_visibility') like '%private%' then
    update public.social_profiles set default_visibility = 'public' where default_visibility = 'private';
    alter table public.social_profiles alter column default_visibility set default 'public';
  end if;
end $$;

create or replace function private.default_log_visibility() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility is distinct from 'public' then
    new.visibility := coalesce((select default_visibility from public.social_profiles where user_id = new.user_id), 'public');
  end if;
  return new;
end $$;
