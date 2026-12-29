import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

interface Push {
  title: string;
  body: string;
  data: Record<string, unknown>;
}

/** Manda un aviso a los teléfonos de una persona y da de baja los que ya no tienen la app. */
export async function sendPush(admin: SupabaseClient, userId: string, push: Push): Promise<Response> {
  const { data: tokens } = await admin.from('push_tokens').select('expo_token').eq('user_id', userId).eq('is_active', true);
  if (!tokens?.length) return new Response('sin tokens', { status: 200 });

  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(tokens.map((t) => ({ to: t.expo_token, sound: 'default', priority: 'high', channelId: 'messages', ...push }))),
  });
  if (!response.ok) {
    console.error('Error enviando push:', await response.text());
    return new Response('error de push', { status: 502 });
  }
  const result = (await response.json()) as { data?: { status: string; details?: { error?: string } }[] };
  const stale = (result.data ?? []).flatMap((ticket, i) => (ticket.details?.error === 'DeviceNotRegistered' ? [tokens[i].expo_token] : []));
  if (stale.length > 0) await admin.from('push_tokens').update({ is_active: false }).in('expo_token', stale);
  return new Response('enviado', { status: 200 });
}
