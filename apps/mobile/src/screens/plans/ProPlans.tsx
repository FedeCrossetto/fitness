import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/common';
import { useSwipeDown } from '../../hooks/useSwipeDown';
import { hapticSelect } from '../../lib/haptics';
import { openPrivacyPolicy, openTermsAndConditions } from '../../lib/legalLinks';
import { formatUsd, planMonths, savedMonths } from '../../lib/plans';
import { hasAppStore, type StoreProduct } from '../../services/applePro';
import { useTranslation } from '../../stores/i18nStore';
import type { PlanRow } from '../../types/database';
import type { PlansReason } from '../../types/navigation';
import { CoachingCard } from './CoachingCard';
import { PlanCompare } from './PlanCompare';
import { plan } from './planParts';
import { UnlockPreview } from './UnlockPreview';

const HERO = 'https://images.unsplash.com/photo-1605296867304-46d5465a13f1?w=1600&q=80&auto=format&fit=crop';
const PAPER = '#F1F2EC';
const CARD = '#FFFFFF';
const INK = '#0E0E0E';
const INK_SOFT = 'rgba(14,14,14,0.6)';
const SHEET_RADIUS = 36;
/** Lo que suma ResetPro. Lo que se quiso usar va primero. */
const FEATURES = ['nutrition', 'routines', 'charts', 'measurements', 'photos'] as const;

interface ProPlansProps {
  /** null = cargando. */
  plans: PlanRow[] | null;
  /** Precios del App Store, si lo cobra Apple. undefined = cargando. */
  prices: Map<string, StoreProduct> | null | undefined;
  selected: PlanRow | undefined;
  /** El que ya se está pagando. */
  currentId?: string;
  /** Lo que se quiso usar. */
  reason?: PlansReason;
  paying: boolean;
  restoring: boolean;
  enteringFree: boolean;
  onSelect: (planId: string) => void;
  onBuy: () => void;
  onRestore: () => void;
  onFaq: () => void;
  onCoaching: () => void;
  /** Solo la primera vez, cuando todavía no se entró a la app. */
  onFree?: () => void;
  onBack?: () => void;
  onClose?: () => void;
}

/** ResetPro: una foto con la marca, lo que se suma, mensual o anual, y el botón para pagar siempre a mano. */
export function ProPlans({ plans, prices, selected, currentId, reason, paying, restoring, enteringFree, onSelect, onBuy, onRestore, onFaq, onCoaching, onFree, onBack, onClose }: ProPlansProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { t, i18n } = useTranslation();
  const swipe = useSwipeDown(onClose);
  const monthly = plans?.find((p) => planMonths(p) === 1);
  const yearly = plans?.find((p) => planMonths(p) > 1);
  const options = plans ? [...plans].sort((a, b) => a.duration_days - b.duration_days) : [];
  const amount = (p: PlanRow) => prices?.get(p.id)?.amount ?? p.price_usd ?? 0;
  const priceOf = (p: PlanRow) => prices?.get(p.id)?.price ?? formatUsd(amount(p));
  const saved = monthly && yearly ? savedMonths(amount(monthly), { price: amount(yearly), months: planMonths(yearly) }) : 0;

  const wanted = reason && reason !== 'chat' ? reason : null;
  const features = wanted ? [wanted, ...FEATURES.filter((f) => f !== wanted && !(wanted === 'copy' && f === 'routines'))] : FEATURES;
  const isCurrent = !!selected && currentId === selected.id;
  const off = !selected || !prices || isCurrent || enteringFree || paying;
  const heroHeight = Math.max(210, Math.round(height * 0.33));
  const link = (label: string, onPress: () => void, busy = false) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      {busy ? <ActivityIndicator color={INK} /> : <AppText variant="body14SemiBold" color={INK_SOFT} align="center">{label}</AppText>}
    </Pressable>
  );

  return (
    <View style={styles.behind}>
      <GestureDetector gesture={swipe.pan}>
      <Animated.View style={[styles.root, swipe.sheet]}>
      <StatusBar style="light" />
      <GestureDetector gesture={swipe.scroll}>
      <Animated.ScrollView bounces={false} overScrollMode="never" showsVerticalScrollIndicator={false} onScroll={swipe.onScroll} scrollEventThrottle={16}>
        <View style={{ height: heroHeight }}>
          <Image source={{ uri: HERO }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="center" transition={250} />
          <LinearGradient colors={['rgba(14,14,14,0.4)', 'rgba(14,14,14,0.1)', 'rgba(14,14,14,0.75)', 'rgba(14,14,14,0.95)']} locations={[0, 0.3, 0.65, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.wordmark}>
            <AppText style={styles.brand} color={plan.text} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">Reset<AppText style={styles.brand} color={plan.lime}>Pro</AppText></AppText>
            <AppText variant="body16" color="rgba(255,255,255,0.85)">{wanted ? t.plans.reason[wanted] : t.plans.pro_sub}</AppText>
          </View>
        </View>

        <View style={styles.sheet}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.features}>
            {features.map((feature) => (
              <View key={feature} style={styles.feature}>
                <View style={feature === wanted ? styles.wanted : styles.tile}><UnlockPreview reason={feature} /></View>
                <AppText variant="body13SemiBold" color={INK} align="center">{t.plans.unlock[feature]}</AppText>
              </View>
            ))}
          </ScrollView>

          {plans === null ? <ActivityIndicator color={INK} /> : null}
          {plans?.length === 0 ? <AppText variant="body14" color={INK_SOFT}>{t.plans.load_error}</AppText> : null}
          <View style={styles.options} accessibilityRole="radiogroup">
            {options.map((p) => {
              const months = planMonths(p);
              const on = p.id === selected?.id;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => { hapticSelect(); onSelect(p.id); }}
                  style={[styles.option, on && styles.optionOn]}
                >
                  <View style={[styles.radio, on && styles.radioOn]}>{on ? <Ionicons name="checkmark" size={15} color={plan.lime} /> : null}</View>
                  <View style={styles.optionText}>
                    <View style={styles.optionName}>
                      <AppText variant="body16SemiBold" color={INK}>{months > 1 ? t.plans.yearly : t.plans.monthly}</AppText>
                      {months > 1 && saved > 0 ? <View style={styles.saving}><AppText variant="body12SemiBold" color={INK}>{i18n(t.plans.save_short, { n: saved })}</AppText></View> : null}
                    </View>
                    <AppText variant="body13" color={INK_SOFT}>{months > 1 ? i18n(t.plans.yearly_sub, { price: prices?.get(p.id)?.perMonth ?? formatUsd(amount(p) / months) }) : t.plans.monthly_sub}</AppText>
                  </View>
                  <AppText style={styles.amount} color={INK} numberOfLines={1}>{priceOf(p)}<AppText variant="body13" color={INK_SOFT}>{months > 1 ? t.plans.per_year : t.plans.per_month}</AppText></AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.compare}><PlanCompare light /></View>
          <View style={styles.coaching}><CoachingCard onPress={onCoaching} /></View>

          <View style={styles.links}>
            {link(t.plans.faq_link, onFaq)}
            {hasAppStore ? link(t.plans.apple.restore, onRestore, restoring) : null}
          </View>
          <AppText variant="body12" color={INK_SOFT} align="center">
            {t.plans.terms_note}{' '}
            <AppText variant="body12" color={INK_SOFT} style={styles.underline} onPress={openTermsAndConditions} suppressHighlighting>{t.plans.terms}</AppText>
            {' '}{t.plans.terms_and}{' '}
            <AppText variant="body12" color={INK_SOFT} style={styles.underline} onPress={openPrivacyPolicy} suppressHighlighting>{t.plans.privacy}</AppText>.
          </AppText>
        </View>
      </Animated.ScrollView>
      </GestureDetector>

      <View style={[styles.cta, { paddingBottom: insets.bottom + 10 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: off, busy: paying }}
          disabled={off}
          onPress={() => { hapticSelect(); onBuy(); }}
          style={({ pressed }) => [styles.buy, pressed && styles.pressed, off && !paying && styles.buyOff]}
        >
          {paying || prices === undefined ? <ActivityIndicator color={plan.lime} />
            : <AppText variant="body16SemiBold" color={plan.text}>{isCurrent ? t.plans.current : selected ? `${t.plans.pro_cta} · ${priceOf(selected)}` : t.plans.pro_cta}</AppText>}
        </Pressable>
        <AppText variant="body12" color={INK_SOFT} align="center">{prices !== null ? t.plans.apple.note : hasAppStore ? t.plans.apple.offline : t.plans.apple.only}</AppText>
        {onFree ? link(t.plans.free_cta, onFree, enteringFree) : null}
      </View>

      <View pointerEvents="box-none" style={[styles.bar, { top: insets.top + 6 }]}>
        {onBack ? <Round icon="chevron-back" label={t.ui.back} onPress={onBack} /> : <View />}
        {onClose ? <Round icon="close" label={t.plans.keep} onPress={onClose} /> : null}
      </View>
      {onClose ? <View pointerEvents="none" style={[styles.grabber, { top: insets.top + 4 }]} /> : null}
      </Animated.View>
      </GestureDetector>
    </View>
  );
}

function Round({ icon, label, onPress }: { icon: 'chevron-back' | 'close'; label: string; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { hapticSelect(); onPress(); }} hitSlop={6} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
      <Ionicons name={icon} size={22} color={plan.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  behind: { flex: 1, backgroundColor: plan.background },
  root: { flex: 1, overflow: 'hidden', backgroundColor: PAPER },
  grabber: { position: 'absolute', alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: 'rgba(160,162,156,0.65)' },
  pressed: { opacity: 0.75 },
  bar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,42,38,0.6)' },
  wordmark: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 22, paddingBottom: SHEET_RADIUS + 18 },
  brand: { fontFamily: plan.display, fontSize: 54, lineHeight: 62, letterSpacing: -2.6 },

  sheet: { marginTop: -SHEET_RADIUS, borderTopLeftRadius: SHEET_RADIUS, borderTopRightRadius: SHEET_RADIUS, backgroundColor: PAPER, padding: 14, paddingTop: 18, paddingBottom: 24, gap: 16 },
  strip: { flexGrow: 0, marginHorizontal: -14 },
  features: { gap: 10, paddingHorizontal: 14 },
  feature: { width: 118, gap: 8, alignItems: 'center' },
  /** Lo que se quiso usar lleva un borde lima. */
  wanted: { padding: 1, borderRadius: 31, borderWidth: 2, borderColor: plan.lime },
  tile: { padding: 3 },

  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 70, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 2, borderColor: 'transparent', backgroundColor: CARD },
  optionOn: { borderColor: INK },
  optionText: { flex: 1, gap: 2 },
  optionName: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: 'rgba(14,14,14,0.2)', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: INK, backgroundColor: INK },
  amount: { fontFamily: plan.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.8 },
  saving: { borderRadius: 100, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: plan.lime },

  compare: { borderRadius: 28, padding: 12, paddingLeft: 18, backgroundColor: CARD },
  coaching: { borderRadius: 30, overflow: 'hidden' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },

  cta: { gap: 8, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(14,14,14,0.12)', backgroundColor: PAPER },
  buy: { height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: INK, boxShadow: '0 10px 24px rgba(14,14,14,0.22)' },
  buyOff: { opacity: 0.45 },
});
