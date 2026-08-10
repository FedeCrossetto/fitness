-- ════════════════════════════════════════════════════════════════
-- 0073 — Habilitar realtime en `subscriptions`
--   RootNavigator (mobile) escucha postgres_changes sobre `subscriptions` para
--   recalcular el acceso al instante (gate de plan vencido, reactivación tras
--   pago, etc.) — igual patrón que subscribeProfileDeletion en authStore.ts.
--   La tabla nunca se agregó a la publicación `supabase_realtime`, así que ese
--   listener jamás disparaba: un cliente que pagaba y volvía a la app podía
--   quedar atrapado en el gate de "Renová tu plan" hasta el próximo
--   foreground/reload, en vez de entrar apenas se confirmaba el pago.
-- ════════════════════════════════════════════════════════════════

alter publication supabase_realtime add table public.subscriptions;
