// Edge Function: mp-buy-program
// Compra de un programa del entrenador publicado en Explorar (un solo pago).
//   { program_id, return_url } → crea la compra y devuelve la URL de pago.
//   { purchase_id }            → la app volvió del pago: pregunta a Mercado Pago y entrega el programa.
// El aviso de Mercado Pago (mp-webhook) hace la misma entrega si la app no vuelve.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { PROGRAM_REF, settleProgramPayment, trainerToken, type ProgramPayment } from '../_shared/billing.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const appBaseUrl = Deno.env.get('APP_BASE_URL') ?? 'https://resetfit.app';
  const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return json({ error: 'No autenticado' }, 401);

  const body = (await req.json().catch(() => ({}))) as { program_id?: string; purchase_id?: string; return_url?: string };
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  if (body.purchase_id) {
    const { data } = await admin.from('program_purchases').select('id, status, trainer_id').eq('id', body.purchase_id).eq('user_id', user.id).maybeSingle();
    const purchase = data as { id: string; status: string; trainer_id: string } | null;
    if (!purchase) return json({ error: 'not_found' }, 404);
    if (purchase.status !== 'pending') return json({ status: purchase.status });
    const token = await trainerToken(admin, purchase.trainer_id);
    const response = await fetch(
      `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(PROGRAM_REF + purchase.id)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!response.ok) return json({ status: 'pending' });
    const { results } = (await response.json()) as { results?: ProgramPayment[] };
    const paid = results?.find((payment) => payment.status === 'approved' && payment.external_reference === PROGRAM_REF + purchase.id);
    return json({ status: paid ? await settleProgramPayment(admin, paid) : 'pending' });
  }

  if (!body.program_id) return json({ error: 'program_id requerido' }, 400);
  const [{ data: profileRow }, { data: listingRow }, { data: owned }] = await Promise.all([
    admin.from('profiles').select('trainer_id').eq('id', user.id).maybeSingle(),
    admin.from('program_listings').select('program_id, trainer_id, title, price_ars').eq('program_id', body.program_id).eq('published', true).maybeSingle(),
    admin.from('program_purchases').select('id').eq('user_id', user.id).eq('program_id', body.program_id).eq('status', 'approved').limit(1),
  ]);
  const listing = listingRow as { program_id: string; trainer_id: string; title: string; price_ars: number } | null;
  if (!listing || listing.trainer_id !== (profileRow as { trainer_id: string | null } | null)?.trainer_id || Number(listing.price_ars) <= 0) {
    return json({ error: 'not_available' }, 404);
  }
  if (owned?.length) return json({ already_owned: true });
  const token = await trainerToken(admin, listing.trainer_id);
  if (!token) return json({ error: 'trainer_payments_not_configured' }, 409);

  const { data: created, error } = await admin.from('program_purchases').insert({
    user_id: user.id, program_id: listing.program_id, trainer_id: listing.trainer_id, title: listing.title,
    price_ars: listing.price_ars, client_return_url: body.return_url ?? null,
  }).select('id').single();
  if (error || !created) return json({ error: 'No se pudo iniciar la compra' }, 500);
  const purchaseId = (created as { id: string }).id;

  const back = (result: string) => `${appBaseUrl}/pago/${result}?sub=${purchaseId}`;
  const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ id: listing.program_id, title: `Reset - ${listing.title}`, quantity: 1, currency_id: 'ARS', unit_price: Number(listing.price_ars) }],
      payer: { email: user.email },
      external_reference: PROGRAM_REF + purchaseId,
      back_urls: { success: back('exito'), pending: back('exito'), failure: back('error') },
      notification_url: `${url}/functions/v1/mp-webhook?trainer=${listing.trainer_id}`,
    }),
  });
  if (!response.ok) {
    console.error('Error de Mercado Pago (programa):', await response.text());
    return json({ error: 'mp_error' }, 502);
  }
  const { init_point } = (await response.json()) as { init_point: string };
  return json({ init_point, purchase_id: purchaseId });
});
