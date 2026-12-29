// Edge Function: delete-account
// Borra una cuenta de alumno con todo lo suyo. La llama la persona desde la app (`{}`)
// o su entrenador desde el panel (`{ user_id }`).
//
// Va por acá, y no con un DELETE directo, porque antes hay que hacer lo que la base no
// puede en cascada: cortar lo que Mercado Pago cobra solo, borrar los archivos y
// desvincular Strava.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { chargingSubscriptions, stopSubscription, trainerToken } from '../_shared/billing.ts';
import { cors, json } from '../_shared/http.ts';
import { revokeAtStrava, stravaConfigured } from '../_shared/strava.ts';

/** Buckets donde cada persona guarda en una carpeta con su id. */
const BUCKETS = ['avatars', 'progress-photos', 'meal-photos'];

interface Person { id: string; role: string; trainer_id: string | null }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return json({ error: 'not_authenticated' }, 401);

  const { user_id: target = user.id } = (await req.json().catch(() => ({}))) as { user_id?: string };
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data } = await admin.from('profiles').select('id, role, trainer_id').in('id', [user.id, target]);
  const people = (data ?? []) as Person[];
  const caller = people.find((p) => p.id === user.id);
  const client = people.find((p) => p.id === target);
  if (!client) return json({ error: 'client_not_found' }, 404);
  if (client.role !== 'client') return json({ error: 'cannot_delete_non_client' }, 403);
  const allowed = target === user.id || caller?.role === 'admin' || (caller?.role === 'trainer' && client.trainer_id === user.id);
  if (!allowed) return json({ error: 'forbidden' }, 403);

  try {
    // Si no se puede cortar un cobro, la cuenta no se borra: después no habría forma de encontrarlo.
    const charging = await chargingSubscriptions(admin, target);
    if (charging.length) {
      const token = client.trainer_id ? await trainerToken(admin, client.trainer_id) : null;
      if (!token) console.error('[delete-account] El entrenador ya no tiene Mercado Pago vinculado: no se pudo cortar', charging);
      for (const subscription of token ? charging : []) {
        if (!(await stopSubscription(admin, token!, subscription))) return json({ error: 'cancel_failed' }, 502);
      }
    }

    for (const bucket of BUCKETS) {
      for (let page = 0; page < 20; page++) {
        const { data: files, error } = await admin.storage.from(bucket).list(target, { limit: 500 });
        if (error) throw error;
        if (!files?.length) break;
        const { error: failed } = await admin.storage.from(bucket).remove(files.map((file) => `${target}/${file.name}`));
        if (failed) throw failed;
      }
    }

    const { data: strava } = await admin.from('strava_connections').select('refresh_token').eq('user_id', target).maybeSingle();
    if (strava && stravaConfigured) await revokeAtStrava((strava as { refresh_token: string }).refresh_token);

    const { error } = await admin.auth.admin.deleteUser(target);
    if (error) throw error;
    return json({ ok: true });
  } catch (error) {
    console.error('[delete-account]', error);
    return json({ error: 'delete_failed' }, 500);
  }
});
