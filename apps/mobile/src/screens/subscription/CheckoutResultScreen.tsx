import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, PaysProTwice } from '../../components/common';
import { useAppActive } from '../../hooks/useAppActive';
import { closePlans, navigateToTraining } from '../../navigation/navigationRef';
import { resolveActivationSteps } from '../../services/activationGate';
import { isOrderPaid } from '../../services/payments';
import { useAuthStore } from '../../stores/authStore';
import { useCheckoutStore } from '../../stores/checkoutStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { authColors } from '../auth/authScreenTheme';
import { AuthButton } from '../auth/authUi';

// Cada cuánto se pregunta cómo salió el pago. Suman unos 68 s; después se
// ofrece reintentar o seguir esperando.
const POLL_INTERVALS = [1500, 2500, 4000, 5000, 7000, 9000, 11000, 13000, 15000];
/** A partir de la tercera pregunta (unos 8 s) se puede salir: quizás volvió sin pagar. */
const CAN_LEAVE_AFTER = 3;

const YELLOW = '#EFC63A';

/**
 * Resultado de un pago. La muestra el RootNavigator mientras `checkoutStore.phase`
 * no es 'idle'. Pregunta activamente a Mercado Pago porque en las suscripciones
 * no hay una página distinta para aprobado, pendiente o rechazado.
 */
export function CheckoutResultScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const r = t.plans.result;
  const phase = useCheckoutStore((s) => s.phase);
  const item = useCheckoutStore((s) => s.item);
  const orderId = useCheckoutStore((s) => s.orderId);
  const url = useCheckoutStore((s) => s.url);
  const polling = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const [canLeave, setCanLeave] = useState(false);
  // Al renovar, los formularios del entrenador ya están completos.
  const [formsDone, setFormsDone] = useState(false);
  const approvedCoach = phase === 'approved' && item?.kind === 'plan' && !item.pro;

  const poll = useCallback(async () => {
    const waiting = () => useCheckoutStore.getState().phase === 'processing';
    const order = useCheckoutStore.getState();
    if (polling.current || !waiting() || !order.item || !order.orderId) return;
    polling.current = true;
    let paid = await isOrderPaid(order.item, order.orderId);
    for (const [i, delay] of POLL_INTERVALS.entries()) {
      if (paid || !waiting()) break;
      setCanLeave(i >= CAN_LEAVE_AFTER);
      await new Promise((resolve) => setTimeout(resolve, delay));
      paid = await isOrderPaid(order.item, order.orderId);
    }
    polling.current = false;
    if (waiting()) order.setPhase(paid ? 'approved' : 'rejected');
  }, []);

  // Al volver del navegador, y también si la app nunca llegó a irse a segundo plano.
  useAppActive(() => void poll());
  useEffect(() => {
    if (orderId && AppState.currentState === 'active') void poll();
  }, [orderId, poll]);

  useEffect(() => {
    if (!approvedCoach) return;
    void (async () => {
      await useAuthStore.getState().refreshProfile();
      const profile = useAuthStore.getState().profile;
      if (!profile) return;
      const { steps } = await resolveActivationSteps(profile);
      setFormsDone(!steps.some((step) => step !== 'biometric'));
    })().catch(() => undefined);
  }, [approvedCoach]);

  // El perfil se actualiza antes de cerrar: si no, se vería un instante la pantalla de planes.
  const finish = async () => {
    setConfirming(true);
    await useAuthStore.getState().refreshProfile();
    if (item?.kind === 'program') {
      await useTrainingStore.getState().loadProgram();
      navigateToTraining();
    } else {
      closePlans();
    }
    useCheckoutStore.getState().reset();
  };
  const keepWaiting = () => {
    useCheckoutStore.getState().setPhase('processing');
    void poll();
  };

  let view: React.JSX.Element;
  if (phase === 'approved') {
    const kind = item?.kind === 'program' ? 'program' : item?.pro ? 'pro' : formsDone ? 'coach_back' : 'coach';
    view = (
      <>
        <Icon color={authColors.lima} name="checkmark-circle" />
        <Texts tag={r.ok_tag} color={authColors.lima} title={r[kind]} text={i18n(r[`${kind}_sub`], { title: item?.kind === 'program' ? item.title : '' })} />
        {kind === 'coach' ? (
          <View style={styles.steps}>
            <AppText variant="caps11" color={authColors.lima} style={styles.tag}>{r.coach_next}</AppText>
            {r.coach_steps.map((step, i) => (
              <View key={step} style={styles.step}>
                <View style={styles.stepNumber}>
                  <AppText variant="body12SemiBold" color={authColors.background}>{i + 1}</AppText>
                </View>
                <AppText variant="body13" color={authColors.textSecondary} style={styles.flex}>{step}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        {approvedCoach ? <PaysProTwice /> : null}
        <AuthButton label={r[`${kind}_cta`]} onPress={() => void finish()} loading={confirming} variant="brand" fullWidth style={styles.cta} />
      </>
    );
  } else if (phase === 'rejected') {
    view = (
      <>
        <Icon color={authColors.errorText} name="close-circle" />
        <Texts tag={r.failed_tag} color={authColors.errorText} title={r.failed} text={r.failed_sub} />
        <AuthButton label={r.retry} onPress={() => { if (item) void useCheckoutStore.getState().start(item); }} variant="brand" fullWidth style={styles.cta} />
        <Pressable accessibilityRole="button" onPress={keepWaiting} style={styles.link}>
          <AppText variant="body14SemiBold" color={authColors.textPrimary}>{r.wait}</AppText>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => useCheckoutStore.getState().reset()} style={styles.link}>
          <AppText variant="body13" color={authColors.textTertiary}>{r.back}</AppText>
        </Pressable>
      </>
    );
  } else {
    view = (
      <>
        <Icon color={YELLOW} />
        <Texts tag={r.processing_tag} color={YELLOW} title={r.processing} text={canLeave ? r.processing_slow : r.processing_sub} />
        {canLeave && url ? (
          <>
            <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(url)} style={[styles.link, styles.cta]}>
              <AppText variant="body14SemiBold" color={authColors.textPrimary}>{r.reopen}</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => useCheckoutStore.getState().reset()} style={styles.link}>
              <AppText variant="body13" color={authColors.textTertiary}>{r.not_paid}</AppText>
            </Pressable>
          </>
        ) : null}
      </>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 12 }]} showsVerticalScrollIndicator={false}>
        {view}
      </ScrollView>
    </View>
  );
}

function Icon({ name, color }: { name?: keyof typeof Ionicons.glyphMap; color: string }): React.JSX.Element {
  return (
    <View style={[styles.icon, { backgroundColor: `${color}1F` }]}>
      {name ? <Ionicons name={name} size={64} color={color} /> : <ActivityIndicator size="large" color={color} />}
    </View>
  );
}

function Texts({ tag, color, title, text }: { tag: string; color: string; title: string; text: string }): React.JSX.Element {
  return (
    <>
      <AppText variant="caps11" color={color} style={styles.tag}>{tag}</AppText>
      <AppText variant="h1" color={authColors.textPrimary} style={styles.title}>{title}</AppText>
      <AppText variant="body14" color={authColors.textSecondary} style={styles.text}>{text}</AppText>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: authColors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'center', alignItems: 'center', gap: 12 },
  icon: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  tag: { letterSpacing: 2 },
  title: { textAlign: 'center', fontFamily: 'SpaceGrotesk_700Bold', fontSize: 28, lineHeight: 33, letterSpacing: -0.8, textTransform: 'uppercase' },
  text: { textAlign: 'center', maxWidth: 320 },
  steps: { alignSelf: 'stretch', borderWidth: 1, borderColor: 'rgba(193,237,0,0.25)', borderRadius: 12, padding: 18, gap: 12, marginTop: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNumber: { width: 24, height: 24, borderRadius: 12, backgroundColor: authColors.lima, alignItems: 'center', justifyContent: 'center' },
  cta: { alignSelf: 'stretch', marginTop: 20 },
  link: { minHeight: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
});
