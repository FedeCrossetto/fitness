import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Accordion, AppText, BottomSheet, IconButton, SegmentedTabs } from '../../components/common';
import { useAppActive } from '../../hooks/useAppActive';
import { usePlans } from '../../hooks/usePlans';
import { useStorePrices } from '../../hooks/useStorePrices';
import { openPrivacyPolicy, openTermsAndConditions } from '../../lib/legalLinks';
import { formatPesos } from '../../lib/plans';
import { supabase } from '../../lib/supabase';
import { restoreApplePurchases } from '../../services/applePro';
import { hasPendingMentoriaEvaluation } from '../../services/evaluationGate';
import { fetchSubscription, isLive, syncSubscription } from '../../services/payments';
import { useAccessStore } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useCheckoutStore } from '../../stores/checkoutStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { PlansReason, PlansView } from '../../types/navigation';
import { EvaluationFlow } from '../evaluation/EvaluationFlow';
import { CoachPlans } from './CoachPlans';
import { ProPlans } from './ProPlans';
import { plan, PlanButton, PlanLink } from './planParts';

interface PlansProps {
  view: PlansView;
  /** El límite de la versión gratis que trajo hasta acá. */
  reason?: PlansReason;
  /** Todavía no está adentro de la app: es la primera vez ('choose') o se le terminó el plan ('expired'). */
  gate?: 'choose' | 'expired';
  onClose?: () => void;
}

/** Primero los planes con entrenador; si no quiere, R3SET Pro o seguir gratis. */
export function Plans({ view: firstView, reason, gate, onClose }: PlansProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const userId = useAuthStore((s) => s.session?.user.id);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const signOut = useAuthStore((s) => s.signOut);
  const withCoach = useAccessStore((s) => s.tier === 'coach');
  const paying = useCheckoutStore((s) => s.phase !== 'idle');
  const startCheckout = useCheckoutStore((s) => s.start);
  const plans = usePlans(userId);
  const prices = useStorePrices(plans?.pro);

  const [view, setView] = useState<PlansView>(withCoach ? 'coach' : firstView);
  const [current, setCurrent] = useState<{ id: string; type: string | null } | null>(null);
  const [applied, setApplied] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [pickedPro, setPickedPro] = useState<string | null>(null);
  const [enteringFree, setEnteringFree] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [faq, setFaq] = useState(false);
  const scroller = useRef<ScrollView>(null);

  const show = (next: PlansView) => {
    setView(next);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void fetchSubscription(userId)
      .then((sub) => { if (live) setCurrent(sub && isLive(sub) ? { id: sub.plan_id, type: sub.plan?.plan_type ?? null } : null); })
      .catch(() => undefined);
    void hasPendingMentoriaEvaluation(userId).then((value) => { if (live) setApplied(value); });
    return () => { live = false; };
  }, [userId]);

  // Un pago que se hizo pero la app no llegó a ver (se cerró en el medio) se reconoce acá.
  const recoverPayment = useCallback(async () => {
    if ((await syncSubscription())?.status === 'active') await refreshProfile();
  }, [refreshProfile]);
  useEffect(() => { void recoverPayment(); }, [recoverPayment]);
  useAppActive(() => void recoverPayment());

  const continueFree = async () => {
    setEnteringFree(true);
    const { error } = await supabase.rpc('continue_free');
    if (error) useUiStore.getState().showToast('error', t.plans.free_error);
    else await refreshProfile();
    setEnteringFree(false);
  };

  const restore = async () => {
    setRestoring(true);
    const status = await restoreApplePurchases().catch(() => 'failed' as const);
    setRestoring(false);
    useUiStore.getState().showToast(status === 'active' ? 'success' : 'error', {
      active: t.plans.apple.restored,
      inactive: t.plans.apple.nothing,
      other_account: t.plans.apple.other_account,
      failed: t.plans.apple.restore_error,
    }[status]);
    if (status !== 'active') return;
    await refreshProfile();
    onClose?.();
  };

  if (evaluating) {
    return (
      <EvaluationFlow
        onExit={() => setEvaluating(false)}
        onFinish={() => {
          setApplied(true);
          setEvaluating(false);
          // Quien recién empieza pasa a la pantalla de espera de la Mentoría.
          if (gate === 'choose') useAuthStore.getState().bumpEvaluationGate();
          else if (!gate) onClose?.();
        }}
      />
    );
  }

  const pro = plans?.pro.find((p) => p.id === pickedPro) ?? plans?.pro.at(-1);
  const note = gate === 'expired' ? t.plans.reason.expired : reason ? t.plans.reason[reason] : null;
  const isPro = view === 'pro';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <Svg pointerEvents="none" width={360} height={360} style={styles.glow}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={plan.lime} stopOpacity={0.14} />
            <Stop offset="1" stopColor={plan.lime} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={360} height={360} fill="url(#glow)" />
      </Svg>

      <View style={styles.bar}>
        {gate && isPro ? (
          <IconButton icon="chevron-back" onPress={() => show('coach')} accessibilityLabel={t.plans.keep} color={plan.text} backgroundColor="transparent" />
        ) : <View style={styles.barSide} />}
        <AppText style={styles.brand} color={plan.text}>R<AppText style={styles.brand} color={plan.lime}>3</AppText>SET</AppText>
        {onClose ? (
          <IconButton icon="close" onPress={onClose} accessibilityLabel={t.plans.keep} color={plan.text} backgroundColor="transparent" />
        ) : <View style={styles.barSide} />}
      </View>

      <ScrollView ref={scroller} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom: isPro ? 24 : insets.bottom + 24 }]}>
        {note ? (
          <View style={styles.note}>
            <Ionicons name={gate ? 'alert-circle' : 'lock-closed'} size={16} color={plan.lime} />
            <AppText variant="body13SemiBold" color={plan.text} style={styles.flex}>{note}</AppText>
          </View>
        ) : null}
        {!gate && !withCoach ? (
          <View style={styles.tabs}>
            <SegmentedTabs tabs={[t.plans.tab_pro, t.plans.tab_coach]} activeIndex={isPro ? 0 : 1} onChange={(i) => show(i === 0 ? 'pro' : 'coach')} />
          </View>
        ) : null}

        {isPro ? (
          <ProPlans plans={plans?.pro ?? null} prices={prices} selected={pro} onSelect={setPickedPro} />
        ) : (
          <CoachPlans
            plans={plans?.base ?? null}
            current={withCoach ? current?.type ?? null : null}
            applied={applied}
            busy={paying}
            onBuy={(id) => void startCheckout({ kind: 'plan', id, pro: false })}
            onApply={() => setEvaluating(true)}
          />
        )}

        <View style={styles.footer}>
          {gate && !isPro ? <PlanLink label={t.plans.skip_coach} onPress={() => show('pro')} /> : null}
          {gate && isPro ? (
            <AppText variant="body13" color={plan.soft} align="center">
              {t.plans.want_coach}{' '}
              <AppText variant="body13SemiBold" color={plan.lime} onPress={() => show('coach')}>{t.plans.want_coach_link}</AppText>
            </AppText>
          ) : null}
          <PlanLink label={t.settings.help} onPress={() => setFaq(true)} />
          {isPro && prices ? <PlanLink label={t.plans.apple.restore} loading={restoring} onPress={() => void restore()} /> : null}
          <AppText variant="body12" color={plan.faint} align="center">
            {t.plans.terms_note}{' '}
            <AppText variant="body12" color={plan.faint} style={styles.underline} onPress={openTermsAndConditions} suppressHighlighting>{t.plans.terms}</AppText>
            {' '}{t.plans.terms_and}{' '}
            <AppText variant="body12" color={plan.faint} style={styles.underline} onPress={openPrivacyPolicy} suppressHighlighting>{t.plans.privacy}</AppText>.
          </AppText>
          {gate && !isPro ? (
            <AppText variant="body12" color={plan.faint} onPress={() => void signOut()} suppressHighlighting style={styles.signOut}>{t.profile.sign_out}</AppText>
          ) : null}
        </View>
      </ScrollView>

      {isPro ? (
        <View style={[styles.cta, { paddingBottom: insets.bottom + 10 }]}>
          <PlanButton
            label={pro && current?.id === pro.id ? t.plans.current : t.plans.pro_cta}
            color={plan.lime}
            loading={paying || prices === undefined}
            disabled={!pro || current?.id === pro.id || enteringFree}
            onPress={() => { if (pro) void startCheckout({ kind: 'plan', id: pro.id, pro: true, apple: !!prices }); }}
          />
          <AppText variant="body12" color={plan.faint} align="center">{prices ? t.plans.apple.note : i18n(t.plans.pro_note, { price: pro ? formatPesos(pro.price_ars) : '' })}</AppText>
          {gate ? <PlanLink label={t.plans.free_cta} loading={enteringFree} onPress={() => void continueFree()} /> : null}
        </View>
      ) : null}

      <BottomSheet visible={faq} onClose={() => setFaq(false)} title={t.plans.faq_title}>
        <ScrollView style={styles.faq} showsVerticalScrollIndicator={false}>
          <Accordion items={t.plans.faq} />
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden', backgroundColor: plan.background },
  flex: { flex: 1 },
  glow: { position: 'absolute', top: -140, right: -160 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48, paddingHorizontal: 8 },
  barSide: { width: 44 },
  brand: { fontFamily: plan.display, fontSize: 18, lineHeight: 24, letterSpacing: -0.4 },
  content: { gap: 20, paddingTop: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: plan.padding, padding: 12, borderWidth: 1, borderColor: 'rgba(193,237,0,0.3)', backgroundColor: 'rgba(193,237,0,0.06)' },
  tabs: { paddingHorizontal: plan.padding },
  footer: { paddingHorizontal: plan.padding, alignItems: 'center', gap: 6 },
  underline: { textDecorationLine: 'underline' },
  signOut: { paddingVertical: 10 },
  cta: { paddingHorizontal: plan.padding, paddingTop: 12, gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: plan.line, backgroundColor: plan.background },
  faq: { maxHeight: 460 },
});
