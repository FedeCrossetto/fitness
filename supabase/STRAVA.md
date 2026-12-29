# Strava: puesta en marcha

El código ya está; la tarjeta de Strava queda oculta en la app hasta completar estos pasos.
Reemplazá `<ref>` por el identificador del proyecto de Supabase.

## 1. Crear la aplicación en Strava

En https://www.strava.com/settings/api (hace falta una suscripción activa de Strava):

- **Authorization Callback Domain**: `<ref>.supabase.co`
- Anotá el *Client ID* y el *Client Secret*. No van en el repo.

## 2. Base de datos

```
npx supabase db push --linked
```

Aplica `20261228100000_cardio_plan.sql` (sesiones por pasos), `20261228110000_strava.sql` y `20261231120000_strava_upload.sql` (subida de entrenamientos).

## 3. Secretos

En Supabase → Edge Functions → Secrets:

| Secreto | Valor |
|---|---|
| `STRAVA_CLIENT_ID` | el de la aplicación |
| `STRAVA_CLIENT_SECRET` | el de la aplicación |
| `STRAVA_VERIFY_TOKEN` | un texto largo al azar, inventado |
| `STRAVA_SUBSCRIPTION_ID` | el `id` que devuelve el paso 5 |
| `STRAVA_API_BASE` (opcional) | base de la API, ver "Fechas" |
| `STRAVA_APP_REDIRECT` (opcional) | por defecto `reset-fitness://strava` |

## 4. Funciones

```
npx supabase functions deploy strava
npx supabase functions deploy strava-callback --no-verify-jwt
npx supabase functions deploy strava-webhook --no-verify-jwt
```

## 5. Avisos de actividades nuevas (webhook)

Una sola vez, con las funciones ya publicadas:

```
curl -X POST https://www.strava.com/api/v3/push_subscriptions \
  -F client_id=<CLIENT_ID> -F client_secret=<CLIENT_SECRET> \
  -F callback_url=https://<ref>.supabase.co/functions/v1/strava-webhook \
  -F verify_token=<STRAVA_VERIFY_TOKEN>
```

Guardá el `id` de la respuesta como `STRAVA_SUBSCRIPTION_ID`.

## Subir entrenamientos

Al terminar un entrenamiento, "Sincronizar con" ofrece Strava. La conexión pide `activity:read` y
`activity:write`; si alguien destilda el segundo, se conecta igual pero no sube. Sube nombre, deporte,
horario, duración y distancia. Lo subido no se vuelve a ofrecer como actividad para registrar.

## Reglas de Strava que el código respeta

No las cambies sin releer https://www.strava.com/legal/api_policy:

- Los datos de una actividad los ve **solo el alumno**, nunca el entrenador. El
  entrenador ve lo que el alumno registra a mano desde su actividad.
- Se guardan 7 días como máximo y se borran al desconectar o al revocar el acceso.
- No se usan con inteligencia artificial.
- "View on Strava", "Powered by Strava" y el modelo del reloj tienen que quedar a la vista.

## Antes de pedir más cupo

Las aplicaciones nuevas arrancan con un cupo chico de atletas; para ampliarlo hay una revisión.
Antes de pedirla, reemplazá el botón de `apps/mobile/src/components/health/Strava.tsx` por el
oficial "Connect with Strava" (https://developers.strava.com/guidelines/).

## Fechas

El 4/1/2027 cambia la dirección de la API: poné `STRAVA_API_BASE` con la nueva
(https://developers.strava.com/docs/changelog/) y revisá si también cambia la del paso 5.
