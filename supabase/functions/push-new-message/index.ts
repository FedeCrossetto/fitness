// Edge Function: push-new-message
// Push de los mensajes uno a uno: al alumno cuando le escribe su entrenador, y al
// entrenador cuando le escribe un alumno.
//
// La llama el trigger on_message_push con la fila nueva. verify_jwt = false en
// deploy: autoriza x-push-webhook-secret.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { sendPush } from '../_shared/push.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  const secret = req.headers.get('x-push-webhook-secret');
  const { data: config } = await admin.from('push_webhook_config').select('secret').eq('name', 'messages').maybeSingle();
  if (!secret || config?.secret !== secret) return new Response('unauthorized', { status: 401 });

  const { record: message } = (await req.json()) as { record?: { client_id: string; content: string; sender_role: 'client' | 'trainer' } };
  if (!message?.client_id || !message.content) return new Response('payload inválido', { status: 400 });

  const { data: client } = await admin.from('profiles').select('full_name, locale, trainer_id').eq('id', message.client_id).maybeSingle();
  if (!client?.trainer_id) return new Response('sin entrenador', { status: 200 });
  const { data: trainer } = await admin.from('profiles').select('full_name, locale').eq('id', client.trainer_id).maybeSingle();

  const toClient = message.sender_role === 'trainer';
  const [from, to] = toClient ? [trainer, client] : [client, trainer];
  const english = to?.locale?.startsWith('en') ?? false;
  const who = from?.full_name ?? (english ? (toClient ? 'your coach' : 'a client') : toClient ? 'tu coach' : 'un alumno');
  return sendPush(admin, toClient ? message.client_id : client.trainer_id, {
    title: english ? `Message from ${who}` : `Mensaje de ${who}`,
    body: message.content.length > 120 ? `${message.content.slice(0, 117)}…` : message.content,
    data: toClient ? { type: 'message' } : { type: 'message', clientId: message.client_id, name: client.full_name },
  });
});
