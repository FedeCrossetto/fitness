// Edge Function: push-social
// Push de los avisos sociales (seguidores, me gusta, comentarios).
//
// La llama el trigger on_social_notification con el id del aviso; el resto se
// lee de la base. verify_jwt = false en deploy: autoriza x-push-webhook-secret.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { sendPush } from '../_shared/push.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Kind = 'follow' | 'request' | 'accepted' | 'like' | 'comment' | 'discussion';

const TEXT: Record<'es' | 'en', Record<Kind, (who: string, workout: string) => string>> = {
  es: {
    follow: (who) => `${who} empezó a seguirte.`,
    request: (who) => `${who} quiere seguirte.`,
    accepted: (who) => `${who} aceptó tu solicitud.`,
    like: (who, workout) => `A ${who} le gustó tu entrenamiento ${workout}.`,
    comment: (who, workout) => `${who} comentó tu entrenamiento ${workout}.`,
    discussion: (who, workout) => `${who} también comentó en ${workout}.`,
  },
  en: {
    follow: (who) => `${who} started following you.`,
    request: (who) => `${who} wants to follow you.`,
    accepted: (who) => `${who} accepted your request.`,
    like: (who, workout) => `${who} liked your workout ${workout}.`,
    comment: (who, workout) => `${who} commented on your workout ${workout}.`,
    discussion: (who, workout) => `${who} also commented on ${workout}.`,
  },
};

/** Qué interruptor de Ajustes → Notificaciones apaga cada aviso. */
const PREF: Record<Kind, string> = { follow: 'follow', request: 'follow', accepted: 'follow', like: 'like', comment: 'comment', discussion: 'discussion' };

Deno.serve(async (req) => {
  const secret = req.headers.get('x-push-webhook-secret');
  const { data: config } = await admin.from('push_webhook_config').select('secret').eq('name', 'social').maybeSingle();
  if (!secret || config?.secret !== secret) return new Response('unauthorized', { status: 401 });

  const { id } = (await req.json()) as { id: string };
  const { data: notice } = await admin.from('social_notifications').select('user_id, actor_id, kind, workout_log_id').eq('id', id).maybeSingle();
  if (!notice) return new Response('no existe', { status: 200 });
  const kind = notice.kind as Kind;

  const [{ data: settings }, { data: people }, { data: log }] = await Promise.all([
    admin.from('social_profiles').select('notify').eq('user_id', notice.user_id).maybeSingle(),
    admin.from('profiles').select('id, full_name, locale').in('id', [notice.user_id, notice.actor_id]),
    notice.workout_log_id
      ? admin.from('workout_logs').select('workout_name').eq('id', notice.workout_log_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (settings?.notify?.[PREF[kind]] === false) return new Response('apagado', { status: 200 });

  const locale = people?.find((p) => p.id === notice.user_id)?.locale?.startsWith('en') ? 'en' : 'es';
  const who = people?.find((p) => p.id === notice.actor_id)?.full_name ?? (locale === 'en' ? 'Someone' : 'Alguien');
  const body = TEXT[locale][kind](who, log?.workout_name ?? '').replace(/\s+\./, '.');

  return sendPush(admin, notice.user_id, { title: 'Reset Fit', body, data: { type: 'social', kind, logId: notice.workout_log_id } });
});
