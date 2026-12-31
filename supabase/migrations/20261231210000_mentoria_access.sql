-- La app distingue la Mentoría 1-1 de los demás planes con entrenador.
create or replace function public.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'tier', private.access_tier(auth.uid()),
    'until', (select min(s.expires_at) from public.subscriptions s
      where s.user_id = auth.uid() and private.is_live_subscription(s.status, s.started_at, s.expires_at)),
    'mentoria', exists (select 1 from public.subscriptions s join public.plans p on p.id = s.plan_id
      where s.user_id = auth.uid() and p.plan_type = 'mentoria' and private.is_live_subscription(s.status, s.started_at, s.expires_at)))
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;
