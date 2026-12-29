# Salida a producción

Lo que falta configurar cuando la app esté publicada en las tiendas.

- [ ] **Link para bajar la app.** El mensaje de invitación lleva hoy a https://www.alegerezcoach.com/.
      Crear ahí una página (por ejemplo `/deeplink/download`) que abra App Store o Google Play según el teléfono,
      y poner esa dirección en `DOWNLOAD_URL` (`apps/mobile/src/lib/share.ts`).
- [ ] **Suscripción de Pro con Apple:** [supabase/APPLE_PRO.md](supabase/APPLE_PRO.md). Hasta hacerlo, Pro no se puede comprar.
- [ ] **Strava:** [supabase/STRAVA.md](supabase/STRAVA.md).
- [ ] **Precios de prueba:** sacar el cobro de $15 de Base mensual.
- [ ] **Política de privacidad:** sumar contactos, fotos, salud, Strava y pagos con Apple.
