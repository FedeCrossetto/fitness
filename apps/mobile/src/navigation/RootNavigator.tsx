import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme, useThemeHydrated } from '../theme';
import { useAccessStore } from '../stores/accessStore';
import { useAuthStore } from '../stores/authStore';
import { useBrandingStore } from '../stores/brandingStore';
import { useTrainingStore } from '../stores/trainingStore';
import { AuthLoadingOverlay } from '../components/common';
import type { MainTabsParamList, RootStackParamList } from '../types/navigation';
import { TabBar } from './TabBar';
import { TabReloading } from '../components/common/TabReloading';
import { AddMenuOverlay } from './AddMenuOverlay';
import { TrophyCelebrationOverlay } from '../components/achievements/TrophyCelebrationOverlay';
import { AuthStack, HomeStack, MentoriaWaitStack, NutritionStack, ProfileStack, TrainingStack } from './stacks';
import { OnboardingScreen } from '../screens/auth/OnboardingScreen';
import { UpdatePasswordScreen } from '../screens/auth/UpdatePasswordScreen';
import { LinkTrainerScreen } from '../screens/auth/LinkTrainerScreen';
import { Plans } from '../screens/plans/Plans';
import { PlansScreen } from '../screens/plans/PlansScreen';
import { CheckoutResultScreen } from '../screens/subscription/CheckoutResultScreen';
import { useCheckoutStore } from '../stores/checkoutStore';
import { watchApplePurchases } from '../services/applePro';
import { ConsultationFormScreen } from '../screens/consultation/ConsultationFormScreen';
import { WaiverBlockingGate } from '../components/waiver/WaiverBlockingGate';
import { ImageConsentBlockingGate } from '../components/waiver/ImageConsentBlockingGate';
import { BiometricSetupScreen } from '../screens/auth/BiometricSetupScreen';
import { useInviteDeepLink } from '../hooks/useInviteDeepLink';
import { useAppActive } from '../hooks/useAppActive';
import { useLogoIntro } from '../hooks/useLogoIntro';
import { useStartChoice, useWelcome } from '../hooks/useWelcome';
import { MarketingSliderScreen } from '../screens/auth/MarketingSliderScreen';
import { WelcomeScreen } from '../screens/auth/WelcomeScreen';
import { useStoredProfile } from '../hooks/useStoredProfile';
import { readCache, writeCache } from '../lib/cache';
import { supabase } from '../lib/supabase';
import { needsTrainerLink, isPendingActivation, isStaffProfile } from '../services/clientAccess';
import { hasPendingMentoriaEvaluation } from '../services/evaluationGate';
import {
  resolveActivationSteps,
  type ActivationStep,
  type GateDocument,
} from '../services/activationGate';
import { syncPushRegistration } from '../services/notifications';
import { useWaterReminders } from '../hooks/useWaterReminders';
import { useInboxStore } from '../stores/inboxStore';

const Tabs = createBottomTabNavigator<MainTabsParamList>();
const Root = createNativeStackNavigator<RootStackParamList>();

function Placeholder(): null {
  return null;
}

function MainTabs(): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <>
      <Tabs.Navigator
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tabs.Screen name="HomeTab" component={HomeStack} />
        <Tabs.Screen name="TrainingTab" component={TrainingStack} />
        <Tabs.Screen name="AddTab" component={Placeholder} />
        <Tabs.Screen name="NutritionTab" component={NutritionStack} />
        <Tabs.Screen name="ProfileTab" component={ProfileStack} />
      </Tabs.Navigator>
      <AddMenuOverlay />
      <TabReloading />
      <TrophyCelebrationOverlay />
    </>
  );
}

/** Los planes van por encima de las pestañas. */
function MainApp({ openRef }: { openRef: React.RefObject<boolean> }): React.JSX.Element {
  const { colors } = useTheme();
  useEffect(() => {
    openRef.current = true;
    return () => { openRef.current = false; };
  }, [openRef]);
  return (
    <Root.Navigator screenOptions={{ headerShown: false, gestureEnabled: true, contentStyle: { backgroundColor: colors.background } }}>
      <Root.Screen name="Tabs" component={MainTabs} />
      <Root.Screen name="Plans" component={PlansScreen} options={{ animation: 'slide_from_bottom' }} />
    </Root.Navigator>
  );
}

/** Decide entre Auth, Onboarding, WaiverGate y App según la sesión de Supabase. */
export function RootNavigator(): React.JSX.Element {
  useInviteDeepLink();

  const themeHydrated        = useThemeHydrated();
  const initializing         = useAuthStore((s) => s.initializing);
  const loading              = useAuthStore((s) => s.loading);
  const session              = useAuthStore((s) => s.session);
  const profile              = useAuthStore((s) => s.profile);
  const needsOnboarding      = useAuthStore((s) => s.needsOnboarding);
  const needsPasswordReset   = useAuthStore((s) => s.needsPasswordReset);
  const forcedSignOut        = useAuthStore((s) => s.forcedSignOut);
  const evaluationGateVersion = useAuthStore((s) => s.evaluationGateVersion);
  const restoreActiveSession = useTrainingStore((s) => s.restoreActiveSession);
  const restoreActiveIntervalSession = useTrainingStore((s) => s.restoreActiveIntervalSession);
  const restoreActiveCardioSession = useTrainingStore((s) => s.restoreActiveCardioSession);
  const refreshProfile       = useAuthStore((s) => s.refreshProfile);
  const tier                 = useAccessStore((s) => s.tier);
  const accessUntil          = useAccessStore((s) => s.until);
  // Hay un pago en curso o recién resuelto: su pantalla va por encima de todo,
  // aunque el servidor ya haya activado el plan, hasta que la persona la cierra.
  const paying = useCheckoutStore((s) => s.phase !== 'idle' && s.phase !== 'apple');
  /** La app está abierta: un pago hecho desde adentro se muestra encima, sin desmontarla. */
  const appOpenRef = useRef(false);

  // Mientras isPendingActivation(profile) sea true, decide si mostrar el
  // selector de planes (nunca aplicó a nada) o la pantalla de espera de
  // Mentoría 1-1 (ya aplicó, solo falta que el entrenador lo active).
  // null = todavía no se resolvió la consulta.
  const [mentoriaWaiting, setMentoriaWaiting] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isPendingActivation(profile) || !profile?.id) { setMentoriaWaiting(false); return; }
    // Vuelve a "cargando" en cada resolución (ej. re-login luego de un logout) —
    // sin esto, el valor anterior (ej. `false`, de antes de aplicar a mentoría)
    // queda mostrando la pantalla equivocada mientras la consulta está en curso.
    let active = true;
    setMentoriaWaiting(null);
    void hasPendingMentoriaEvaluation(profile.id).then((v) => { if (active) setMentoriaWaiting(v); });
    return () => { active = false; };
  // Deps en campos primitivos de `profile`, no el objeto entero — evita
  // re-disparar la consulta cuando el store emite una referencia nueva sin
  // cambios reales en los campos que le importan a este efecto.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, profile?.client_status, profile?.free_since, evaluationGateVersion]);

  // Deslinde + consentimiento de imagen + formulario de consulta, unificados en
  // UNA lista de pasos resuelta atómicamente (ver activationGate.ts). Antes cada
  // gate se resolvía con su propio efecto async independiente: entre que un
  // paso terminaba y el siguiente se resolvía, había una ventana de render sin
  // ningún gate activo → se veía un frame de MainTabs (menú, tabs, etc.) antes
  // de que apareciera el siguiente paso. Con el batch, avanzar de un paso al
  // siguiente es un simple incremento de índice en memoria — no dispara una
  // nueva consulta de red ni pasa por un estado intermedio "sin gate".
  const [activationSteps, setActivationSteps] = useState<ActivationStep[] | null>(null);
  const [activationIndex, setActivationIndex] = useState(0);
  const [activationConfigs, setActivationConfigs] = useState<{
    waiverConfig: GateDocument | null;
    imageConsentConfig: GateDocument | null;
    consultationFormCode: string | null;
  }>({ waiverConfig: null, imageConsentConfig: null, consultationFormCode: null });

  const { welcomeDone, markWelcomeDone } = useWelcome();
  const { startChoice, chooseStart } = useStartChoice(session?.user.id ?? null);
  const { profile: storedProfile } = useStoredProfile();
  const { intro, finishIntro } = useLogoIntro(session?.user.id ?? null);
  /** Con qué pantalla siguió al terminar la presentación. */
  const [afterWelcome, setAfterWelcome] = useState<'signup' | 'login' | null>(null);

  /** Evita pantalla negra al re-chequear gates (p. ej. refreshProfile al firmar deslinde). */
  const activationInitializedRef = useRef(false);
  const activationKeyRef = useRef<string | null>(null);

  // Otra persona, o la misma que pasó de usar la app sin entrenador a tener uno
  // (o al revés): los pasos se vuelven a calcular desde cero.
  const currentSessionId = session?.user.id ?? null;
  useWaterReminders(currentSessionId ?? undefined);
  const activationKey = `${currentSessionId}:${profile?.free_since ? 'free' : 'coach'}`;
  if (activationKeyRef.current !== activationKey) {
    activationKeyRef.current = activationKey;
    activationInitializedRef.current = false;
  }

  // Igual que antes con needsOnboarding: si el batch ya se había resuelto y
  // needsOnboarding pasa a false, forzamos un recheck (durante el render, no en
  // un efecto, para que aplique en el mismo commit sin flash).
  const prevNeedsOnboardingRef = useRef(needsOnboarding);
  if (prevNeedsOnboardingRef.current !== needsOnboarding) {
    prevNeedsOnboardingRef.current = needsOnboarding;
    if (!needsOnboarding && activationInitializedRef.current) {
      activationInitializedRef.current = false;
      setActivationSteps(null);
    }
  }

  // Reset el flag cuando el usuario inicia sesión, así el próximo logout muestra EasyLogin
  useEffect(() => {
    if (session) setAfterWelcome(null);
  }, [session]);

  const handleWelcomeDone = (next: 'signup' | 'login') => {
    setAfterWelcome(next);
    markWelcomeDone();
  };

  useEffect(() => {
    void restoreActiveSession();
    void restoreActiveIntervalSession();
  }, [restoreActiveSession, restoreActiveIntervalSession]);

  useEffect(() => {
    if (currentSessionId) void restoreActiveCardioSession(currentSessionId);
  }, [currentSessionId, restoreActiveCardioSession]);

  useEffect(() => {
    if (!session) return;
    void useBrandingStore.getState().load();
  }, [session, profile?.trainer_id, profile?.role]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !profile?.id) return;
    if (needsOnboarding || needsTrainerLink(profile) || isPendingActivation(profile)) return;
    void syncPushRegistration(userId);
  // Deps en campos primitivos de `profile`, no el objeto entero — mismo
  // motivo que el efecto anterior.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, profile?.id, profile?.trainer_id, profile?.client_status, needsOnboarding]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !profile?.id) return;
    if (needsOnboarding || needsTrainerLink(profile) || isPendingActivation(profile)) return;

    void useInboxStore.getState().loadInbox();
    const unsubscribe = useInboxStore.getState().subscribeInbox();
    return unsubscribe;
  // Deps en campos primitivos de `profile`, no el objeto entero — mismo
  // motivo que los efectos anteriores.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, profile?.id, profile?.trainer_id, profile?.role, profile?.client_status, needsOnboarding]);

  const computeActivation = useCallback(async () => {
    if (!session || needsOnboarding || needsTrainerLink(profile)) {
      setActivationSteps([]);
      activationInitializedRef.current = true;
      return;
    }
    if (!profile?.id) {
      if (!activationInitializedRef.current) setActivationSteps(null);
      return;
    }
    if (profile.role === 'trainer' || profile.role === 'admin' || !profile.trainer_id) {
      setActivationSteps([]);
      activationInitializedRef.current = true;
      return;
    }

    // La última vez no faltaba nada: la app abre ya, y si algo cambió aparece cuando llega la respuesta.
    const doneKey = `activation:${activationKey}`;
    if (!activationInitializedRef.current && (await readCache<boolean>(doneKey))) {
      activationInitializedRef.current = true;
      setActivationSteps([]);
    }

    try {
      const result = await resolveActivationSteps(profile);
      void writeCache(doneKey, result.steps.length === 0);
      setActivationConfigs({
        waiverConfig: result.waiverConfig,
        imageConsentConfig: result.imageConsentConfig,
        consultationFormCode: result.consultationFormCode,
      });
      setActivationSteps(result.steps);
      setActivationIndex(0);
    } catch (err) {
      if (__DEV__) console.warn('[activation] compute failed:', err);
      // Sin conexión no se traba la app, pero tampoco se saca un paso que ya estaba en pantalla.
      if (!activationInitializedRef.current) setActivationSteps([]);
    } finally {
      activationInitializedRef.current = true;
    }
  }, [session, profile, needsOnboarding, activationKey]);

  useEffect(() => {
    void computeActivation();
  }, [computeActivation]);

  // El plan vence con la app abierta: se vuelve a preguntar en ese momento.
  useEffect(() => {
    if (!accessUntil) return;
    const ms = new Date(accessUntil).getTime() - Date.now() + 1000;
    if (ms > 2_147_483_647) return; // más de 24 días: se pregunta al volver a abrir la app
    const timer = setTimeout(() => void refreshProfile(), Math.max(ms, 0));
    return () => clearTimeout(timer);
  }, [accessUntil, refreshProfile]);

  // Y si cambia por otro lado (la activa o la cancela el entrenador, avisa Mercado Pago), al instante.
  useEffect(() => {
    const userId = profile?.id;
    if (!userId || isStaffProfile(profile)) return;
    const channel = supabase
      .channel(`subscription-access:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subscriptions', filter: `user_id=eq.${userId}` },
        () => void refreshProfile(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, profile?.role, refreshProfile]);

  // Compras de Apple que quedaron sin confirmar, y renovaciones con la app abierta.
  useEffect(() => (profile?.id ? watchApplePurchases() : undefined), [profile?.id]);

  // Un perfil nuevo vuelve a calcular los pasos pendientes (computeActivation depende de él).
  useAppActive(() => void refreshProfile());

  const advanceActivation = useCallback(() => {
    setActivationIndex((i) => i + 1);
  }, []);

  const currentActivationStep =
    activationSteps && activationIndex < activationSteps.length ? activationSteps[activationIndex] : null;

  // activationInitializedRef distingue el chequeo inicial (debe bloquear con el
  // loading overlay) de un recheck posterior — p. ej. al volver del background,
  // cuando computeActivation() se re-dispara mientras el usuario ya está viendo
  // la app. Sin este flag, cada recheck volvería a mostrar el overlay ("doble R")
  // sobre una app que ya había terminado de cargar.
  const gatesPending =
    !activationInitializedRef.current &&
    !!session &&
    !!profile?.id &&
    !needsOnboarding &&
    !needsTrainerLink(profile);

  // Only block rendering with the loading overlay during initialization or when a session
  // exists and gates are pending. While the user is unauthenticated, keep the AuthStack
  // mounted so in-progress navigation (e.g. LoginScreen) is not reset on auth operations.
  const showLoading = initializing || (!!session && (loading || (gatesPending && !paying)));

  if (!themeHydrated) return <AuthLoadingOverlay />;
  // Antes que la carga y que el chequeo de sesión: el link del mail llega sin
  // sesión, y al guardar la contraseña se inicia una. La pantalla tiene que
  // seguir montada para avisar que ya está.
  if (needsPasswordReset) return <UpdatePasswordScreen />;
  if (showLoading || intro || welcomeDone === null || storedProfile === undefined) return <AuthLoadingOverlay onDrawn={finishIntro} />;
  if (!session) {
    // La presentación es para dispositivos que nunca iniciaron sesión acá — si ya
    // hay un perfil guardado (EasyLogin), un logout no debe volver a mostrarla.
    if (!welcomeDone && !storedProfile) return <WelcomeScreen onDone={handleWelcomeDone} />;
    const showEasyLogin = !!storedProfile && !afterWelcome && !forcedSignOut;
    return <AuthStack key={showEasyLogin ? 'easy' : 'login'} first={showEasyLogin ? 'EasyLogin' : afterWelcome === 'signup' ? 'SignUp' : 'Login'} />;
  }

  const app = (
    <>
      <MainApp openRef={appOpenRef} />
      {paying ? <View style={StyleSheet.absoluteFill}><CheckoutResultScreen /></View> : null}
    </>
  );
  if (paying) return appOpenRef.current ? app : <CheckoutResultScreen />;
  if (needsTrainerLink(profile)) return <LinkTrainerScreen />;
  if (isPendingActivation(profile)) {
    if (mentoriaWaiting === null) return <AuthLoadingOverlay />;
    if (mentoriaWaiting) return <MentoriaWaitStack />;
    if (startChoice === undefined) return <AuthLoadingOverlay />;
    // Recién creada la cuenta: los pilares, Ale como coach, y seguir con coach o sin coach.
    if (startChoice === null) return <MarketingSliderScreen onDone={chooseStart} />;
    return <Plans view={startChoice === 'coach' ? 'coach' : 'pro'} gate="choose" />;
  }
  // Se le terminó el plan con entrenador y todavía no eligió seguir gratis o con Pro.
  if (tier === 'free' && !!profile && !isStaffProfile(profile) && !profile.free_since && profile.client_status === 'active') {
    return <Plans view="coach" gate="expired" />;
  }
  if (needsOnboarding) return <OnboardingScreen />;

  // Deslinde + consentimiento de imagen + formulario, como un solo flujo de
  // pasos: avanzar de uno al siguiente es un simple incremento de índice, sin
  // volver a golpear la red ni pasar por MainTabs entre paso y paso.
  if (currentActivationStep === 'waiver' && activationConfigs.waiverConfig && profile?.trainer_id) {
    return (
      <WaiverBlockingGate
        config={activationConfigs.waiverConfig}
        trainerId={profile.trainer_id}
        onSigned={advanceActivation}
      />
    );
  }

  if (currentActivationStep === 'imageConsent' && activationConfigs.imageConsentConfig && profile?.trainer_id) {
    return (
      <ImageConsentBlockingGate
        config={activationConfigs.imageConsentConfig}
        trainerId={profile.trainer_id}
        onAccepted={advanceActivation}
        // ImageConsentScreen ya persistió el rechazo (status='declined') antes de
        // llamar a este callback, así que el gate no se va a volver a activar en
        // próximos logins.
        onSkip={advanceActivation}
      />
    );
  }

  if (currentActivationStep === 'biometric' && profile?.id) {
    return <BiometricSetupScreen onDecided={advanceActivation} />;
  }

  if (currentActivationStep === 'consultation' && activationConfigs.consultationFormCode && profile?.trainer_id) {
    return (
      <ConsultationFormScreen
        formCode={activationConfigs.consultationFormCode}
        trainerId={profile.trainer_id}
        onSubmitted={advanceActivation}
        onSkip={advanceActivation}
      />
    );
  }

  return app;
}
