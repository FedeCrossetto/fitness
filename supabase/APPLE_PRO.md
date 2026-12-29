# Reset Pro con Apple

Reset Pro es una suscripción de Apple, como las de Strava o Hevy: Face ID y el medio de
pago que la persona ya tiene en su cuenta. No se vende por Mercado Pago ni desde Android o
la web. Hasta que estén los productos y las claves de abajo, el botón de compra queda
apagado.

Hace falta la cuenta paga de Apple Developer (USD 99 por año). En Expo Go no se puede
comprar: el App Store solo funciona en una versión compilada de la app.

## 1. App Store Connect

1. **Business → Agreements**: firmar el acuerdo *Paid Apps* y completar los datos
   bancarios e impositivos. Sin esto Apple no devuelve los productos.
2. **Tu app → Subscriptions**: crear el grupo `Reset Pro` con dos suscripciones, en este
   orden (el anual arriba, así pasar de mensual a anual se aplica en el momento):

   | Nivel | Product ID | Duración | Precio |
   | --- | --- | --- | --- |
   | 1 | `com.fedecrossetto.resetfitness.pro_yearly` | 1 año | el más cercano a USD 36 |
   | 2 | `com.fedecrossetto.resetfitness.pro_monthly` | 1 mes | el más cercano a USD 4 |

   A cada una le faltan un nombre y una descripción en español e inglés, y una captura de
   la pantalla de Pro para la revisión.
3. **Users and Access → Integrations → In-App Purchase**: generar una clave. Anotar el
   *Issuer ID* y el *Key ID*, y bajar el archivo `.p8` (se puede bajar una sola vez).
4. **Tu app → App Information → App Store Server Notifications**: usar la versión 2 y esta
   dirección en producción y en sandbox:

   `https://lddadlaqvvqelbftvgpd.supabase.co/functions/v1/apple-pro`

## 2. Supabase

```bash
npx supabase secrets set APPLE_ISSUER_ID=… APPLE_KEY_ID=… APPLE_PRIVATE_KEY="$(cat AuthKey_XXXX.p8)"
npx supabase functions deploy apple-pro --no-verify-jwt
```

`--no-verify-jwt` es necesario porque Apple llama a la función sin una sesión de
Supabase. La función no confía en lo que recibe: siempre le pregunta a Apple el estado
real de la suscripción.

## 3. Probar

1. Compilar una versión nueva de la app (el módulo `reset-store` es código nativo) y
   subirla a TestFlight. Ahí las compras son de prueba y no se cobran.
2. Comprar Pro: tiene que decir "¡Ya sos Pro!" y en **Mi plan** aparecer "Administrar en
   el App Store".
3. Cancelar desde el iPhone (Ajustes → tu nombre → Suscripciones): Pro sigue hasta el fin
   del período pagado y después la cuenta queda gratis.

## Cómo funciona

- `apps/mobile/modules/reset-store`: compra con StoreKit 2. La compra se cierra recién
  cuando el servidor la confirmó; si la app se corta en el medio, se retoma al abrirla.
- `supabase/functions/apple-pro`: consulta la App Store Server API y guarda el resultado
  con `save_apple_subscription`.
- Un plan con entrenador ya incluye Pro. Si alguien tiene los dos, la app le avisa que
  cancele el de Apple: solo la persona puede hacerlo.
