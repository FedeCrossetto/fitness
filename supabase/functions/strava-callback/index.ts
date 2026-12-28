// Edge Function: strava-callback
// Strava redirige acá después de autorizar. Solo devuelve el resultado a la app;
// el canje del código lo hace `strava` con la sesión del alumno.
// Deploy con --no-verify-jwt (lo invoca el navegador).
//
// Opcional: STRAVA_APP_REDIRECT (por defecto reset-fitness://strava)

const APP_REDIRECT = Deno.env.get('STRAVA_APP_REDIRECT') ?? 'reset-fitness://strava';

Deno.serve((req) => {
  const from = new URL(req.url).searchParams;
  const to = new URLSearchParams();
  for (const key of ['code', 'state', 'scope', 'error']) {
    const value = from.get(key);
    if (value) to.set(key, value);
  }
  return new Response(null, { status: 302, headers: { Location: `${APP_REDIRECT}?${to}` } });
});
