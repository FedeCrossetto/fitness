// Edge Function: custom-request-password-reset
// Reemplaza a supabase.auth.resetPasswordForEmail() — Custom SMTP pide plan Pro
// en este proyecto, así que el mail lo mandamos nosotros vía Resend.
//
// Body: { email: string, deep_link?: string, panel?: boolean }
//   panel — se pidió desde el panel web: el link abre su pantalla de contraseña nueva.
//   deep_link — el `exp://ip:puerto/--/auth/callback` (o `reset-fitness://...`
//   en build standalone) de ESTA sesión de Metro/dispositivo, calculado por la
//   app en el momento (ver getPasswordResetRedirectUri). Sin esto, una página
//   web estática no puede reabrir Expo Go — su IP/puerto cambian en cada sesión.
//
// Siempre responde `{ok:true}` exista o no la cuenta (evita filtrar qué mails
// están registrados) — EXCEPTO cuando la cuenta existe pero fue creada por
// Google/Apple (sin el método "email"): ahí no tiene sentido mandar un mail
// con link de reset porque no hay contraseña que cambiar, así que devolvemos
// `{ok:true, oauth_provider:"google"|"apple"}` para que la app se lo diga al
// usuario en vez de simular un envío que nunca va a llegar. Esto sí revela
// que ese email tiene cuenta OAuth — trade-off aceptado a propósito acá
// (app chica, un solo entrenador) a cambio de no confundir al usuario.
//
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY,
//   RESEND_FROM_EMAIL, APP_BASE_URL

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { cors, json } from '../_shared/http.ts';
import { sendResendEmail, sha256Hex } from '../_shared/resend.ts';

const TOKEN_TTL_MS = 30 * 60_000; // 30 min
// Solo la app: con otra dirección, quien pida el cambio de otra persona se quedaría con su código.
const APP_LINK = /^(exps?|reset-fitness):\/\//i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  const { email, deep_link, panel } = (await req.json().catch(() => ({}))) as { email?: string; deep_link?: string; panel?: boolean };
  if (!email?.trim()) {
    return json({ error: 'email requerido' }, 400);
  }
  const normalizedEmail = email.trim().toLowerCase();

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // No hay forma directa de "buscar por email" en el Admin API — la lista de
  // usuarios de este proyecto es chica (app de un entrenador), así que iterar
  // es aceptable. Si el volumen crece, reemplazar por una función SQL propia.
  let userId: string | null = null;
  let oauthProvider: string | null = null;
  let page = 1;
  while (userId === null) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) break;
    const match = data.users.find((u) => u.email?.toLowerCase() === normalizedEmail);
    if (match) {
      userId = match.id;
      // listUsers no trae `identities`: los métodos de ingreso salen de app_metadata.
      const providers = (match.app_metadata?.providers ?? [match.app_metadata?.provider]).filter(Boolean) as string[];
      if (providers.length && !providers.includes('email')) oauthProvider = providers[0];
    }
    if (data.users.length < 200) break; // última página
    page += 1;
  }

  // Respuesta genérica siempre — no confirmamos/negamos si el mail existe.
  const genericOk = json({ ok: true });
  if (!userId) return genericOk;

  // Cuenta de Google/Apple sin password propia: no hay nada que resetear.
  if (oauthProvider) {
    return json({ ok: true, oauth_provider: oauthProvider });
  }

  const token = crypto.randomUUID().replace(/-/g, '');
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

  const { error: insertError } = await admin.from('password_reset_tokens').insert({
    user_id: userId,
    email: normalizedEmail,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });
  if (insertError) {
    console.error('[custom-request-password-reset] insert failed:', insertError.message);
    return genericOk;
  }

  const appBaseUrl = Deno.env.get('APP_BASE_URL') ?? 'https://reset-fitness.vercel.app';
  const params = new URLSearchParams({ token, email: normalizedEmail, type: 'custom_recovery' });
  if (deep_link && APP_LINK.test(deep_link)) params.set('deep_link', deep_link);
  // En el panel el código va después del #: así no queda en los registros del servidor web.
  const resetLink = panel
    ? `${appBaseUrl}/restablecer#${new URLSearchParams({ token, email: normalizedEmail })}`
    : `${appBaseUrl}/auth/mobile-callback?${params.toString()}`;

  const { ok, error: sendError } = await sendResendEmail({
    to: normalizedEmail,
    subject: 'Restablecé tu contraseña — Reset',
    html: `
      <div style="font-family: -apple-system, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color:#111;">Restablecé tu contraseña</h2>
        <p style="color:#444; line-height:1.5;">
          Tocá el botón para elegir una contraseña nueva. Este link vence en 30 minutos.
        </p>
        <p style="text-align:center; margin: 32px 0;">
          <a href="${resetLink}" style="background:#C1ED00; color:#07090A; padding:14px 28px; border-radius:10px; text-decoration:none; font-weight:700;">
            RESTABLECER CONTRASEÑA
          </a>
        </p>
        <p style="color:#888; font-size:13px;">Si no pediste este cambio, ignorá este mail.</p>
      </div>
    `,
  });
  if (!ok) console.error('[custom-request-password-reset] resend failed:', sendError);

  return genericOk;
});
