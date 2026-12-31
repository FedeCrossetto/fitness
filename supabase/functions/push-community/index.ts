// Edge Function: push-community
// Push de los mensajes del chat de la comunidad.
//
// La llama el trigger on_community_message_push con el id del mensaje. A quién avisar lo
// decide community_push_targets: quien ya tiene mensajes sin leer no recibe otro aviso.
// verify_jwt = false en deploy: autoriza x-push-webhook-secret.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { sendPush } from '../_shared/push.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  const secret = req.headers.get('x-push-webhook-secret');
  const { data: config } = await admin.from('push_webhook_config').select('secret').eq('name', 'community').maybeSingle();
  if (!secret || config?.secret !== secret) return new Response('unauthorized', { status: 401 });

  const { id } = (await req.json()) as { id: string };
  const { data: message } = await admin.from('community_messages').select('content, sender_id, community_id, communities(name, avatar_url, auto_plan)').eq('id', id).maybeSingle();
  if (!message) return new Response('no existe', { status: 200 });
  const community = message.communities as unknown as { name: string; avatar_url: string | null; auto_plan: boolean };

  const [{ data: sender }, { data: targets }] = await Promise.all([
    message.sender_id ? admin.from('profiles').select('full_name').eq('id', message.sender_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.rpc('community_push_targets', { p_message: id }),
  ]);
  const text = message.content.length > 120 ? `${message.content.slice(0, 117)}…` : message.content;
  const push = {
    title: community.name,
    body: sender?.full_name ? `${sender.full_name.split(' ')[0]}: ${text}` : text,
    data: { type: 'community', communityId: message.community_id, name: community.name, avatarUrl: community.avatar_url, auto: community.auto_plan },
  };
  await Promise.all(((targets ?? []) as { user_id: string }[]).map((target) => sendPush(admin, target.user_id, push)));
  return new Response('enviado', { status: 200 });
});
