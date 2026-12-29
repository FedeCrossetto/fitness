import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText } from '../../components/common';
import { hapticSelect } from '../../lib/haptics';
import { formatPesos, planMonths } from '../../lib/plans';
import { useTranslation } from '../../stores/i18nStore';
import type { PlanRow } from '../../types/database';
import { Check, Headline, plan, PlanButton } from './planParts';

const GAP = 20;
const TRUST = [
  { icon: 'flash', color: plan.lime },
  { icon: 'shield-checkmark', color: plan.cyan },
  { icon: 'chatbubble', color: plan.orange },
] as const;

interface CoachPlansProps {
  /** Frecuencias del Plan Base. null = cargando. */
  plans: PlanRow[] | null;
  /** Tipo de plan con entrenador que ya tiene. */
  current: string | null;
  /** Ya pidió la evaluación de la Mentoría. */
  applied: boolean;
  busy: boolean;
  onBuy: (planId: string) => void;
  onApply: () => void;
}

/** Plan Base y Mentoría, como la sección "Empezá tu transformación" de alegerezcoach.com. */
export function CoachPlans({ plans, current, applied, busy, onBuy, onApply }: CoachPlansProps): React.JSX.Element {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.round(width * 0.76), 340);
  const step = cardWidth + GAP;
  const [active, setActive] = useState(0);
  const scroller = useRef<ScrollView>(null);

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <AppText style={styles.eyebrow} color="rgba(255,255,255,0.45)">{t.plans.coaching}</AppText>
        <Headline first={t.plans.headline} accent={t.plans.headline_accent} />
      </View>

      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / step))}
        contentContainerStyle={styles.carousel}
      >
        <View style={[styles.card, styles.base, { width: cardWidth }]}>
          <BaseCard plans={plans} current={current === 'base'} busy={busy} onBuy={onBuy} />
        </View>
        <MentoriaFrame on={active === 1} width={cardWidth} badge={t.plans.mentoria_badge}>
          <MentoriaCard current={current === 'mentoria'} applied={applied} onApply={onApply} />
        </MentoriaFrame>
      </ScrollView>

      <View style={styles.dots}>
        {[0, 1].map((i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={i === 0 ? t.plans.base_name : t.plans.mentoria_name}
            accessibilityState={{ selected: active === i }}
            hitSlop={12}
            onPress={() => scroller.current?.scrollTo({ x: i * step, animated: true })}
            style={[styles.dot, active === i && styles.dotOn]}
          />
        ))}
      </View>

      <View style={styles.trust}>
        {TRUST.map(({ icon, color }, i) => (
          <View key={icon} style={styles.trustItem}>
            <Ionicons name={icon} size={13} color={color} />
            <AppText style={styles.trustText} color={plan.soft}>{t.plans.trust[i]}</AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

function BaseCard({ plans, current, busy, onBuy }: { plans: PlanRow[] | null; current: boolean; busy: boolean; onBuy: (planId: string) => void }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const selected = plans?.find((p) => p.id === picked) ?? plans?.[0];
  const months = selected ? planMonths(selected) : 1;
  return (
    <>
      <AppText style={styles.tag} color={plan.lime}>{t.plans.base_tag}</AppText>
      <AppText style={styles.name} color={plan.text}>{t.plans.base_name}</AppText>
      <View style={styles.price}>
        {selected ? (
          <>
            <AppText variant="body12" color={plan.soft}>ARS</AppText>
            <AppText style={styles.amount} color={plan.text}>{formatPesos(selected.price_ars / months)}</AppText>
            <AppText variant="body13" color={plan.soft}>{t.plans.per_month}</AppText>
          </>
        ) : plans ? (
          <AppText variant="body13" color={plan.soft}>{t.plans.load_error}</AppText>
        ) : (
          <ActivityIndicator color={plan.lime} />
        )}
      </View>
      {selected ? (
        <AppText variant="body12" color={plan.faint}>
          {months > 1 ? i18n(t.plans.base_total, { total: formatPesos(selected.price_ars), n: months }) : t.plans.base_charge}
        </AppText>
      ) : null}

      {plans && plans.length > 1 ? (
        <>
          <AppText style={styles.label} color={plan.lime}>{t.plans.base_save}</AppText>
          <View style={styles.pills}>
            {plans.map((p) => {
              const on = p.id === selected?.id;
              const n = planMonths(p);
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => { hapticSelect(); setPicked(p.id); }}
                  style={[styles.pill, on && styles.pillOn]}
                >
                  <AppText variant="body13SemiBold" color={on ? plan.background : plan.text} numberOfLines={1}>
                    {n === 1 ? t.plans.month_one : i18n(t.plans.month_many, { n })}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      <AppText style={styles.label} color={plan.lime}>{t.plans.base_includes}</AppText>
      {t.plans.base_features.map((text, i) => <Check key={text} text={text} color={plan.lime} strong={i === 0} />)}
      <AppText style={styles.label} color={plan.lime}>{t.plans.extras_title}</AppText>
      {t.plans.extras.map((text) => <Check key={text} text={text} color={plan.lime} />)}

      <View style={styles.action}>
        <PlanButton
          label={current ? t.plans.current : t.plans.base_cta}
          color={plan.lime}
          loading={busy}
          disabled={current || !selected}
          onPress={() => { if (selected) onBuy(selected.id); }}
        />
      </View>
    </>
  );
}

function MentoriaCard({ current, applied, onApply }: { current: boolean; applied: boolean; onApply: () => void }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <AppText style={styles.tag} color={plan.orange}>{t.plans.mentoria_tag}</AppText>
      <AppText style={styles.name} color={plan.text}>{t.plans.mentoria_name}</AppText>
      <View style={styles.price}>
        <AppText style={styles.amount} color={plan.text}>{t.plans.mentoria_percent}</AppText>
        <AppText variant="body14SemiBold" color={plan.soft}>{t.plans.mentoria_custom}</AppText>
      </View>
      <AppText variant="body13SemiBold" color={plan.text}>{t.plans.mentoria_level}</AppText>

      <AppText style={styles.label} color={plan.orange}>{t.plans.mentoria_includes}</AppText>
      {t.plans.mentoria_features.map(({ text, strong }) => <Check key={text} text={text} color={plan.orange} strong={strong} />)}
      <AppText style={styles.label} color={plan.orange}>{t.plans.extras_title}</AppText>
      {t.plans.extras.map((text) => <Check key={text} text={text} color={plan.orange} />)}

      <View style={styles.action}>
        <PlanButton
          label={current ? t.plans.current : applied ? t.plans.mentoria_applied : t.plans.mentoria_cta}
          color={plan.orange}
          disabled={current || applied}
          onPress={onApply}
        />
      </View>
    </>
  );
}

/** Al quedar al frente crece apenas, se enciende y la cruza una luz, una vez. */
function MentoriaFrame({ on, width, badge, children }: { on: boolean; width: number; badge: string; children: React.ReactNode }): React.JSX.Element {
  const glow = useSharedValue(0);
  const sweep = useSharedValue(0);
  useEffect(() => {
    glow.value = withTiming(on ? 1 : 0, { duration: 400, easing: Easing.bezier(0.25, 0.46, 0.45, 0.94) });
    if (!on) return;
    sweep.value = 0;
    sweep.value = withTiming(1, { duration: 800, easing: Easing.bezier(0.4, 0, 0.2, 1) });
  }, [on, glow, sweep]);

  const frame = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.02 * glow.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value }));
  const light = useAnimatedStyle(() => ({ transform: [{ translateX: (-0.6 + 1.9 * sweep.value) * width }, { skewX: '-15deg' }] }));

  return (
    <Animated.View style={[{ width }, frame]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.halo, halo]} />
      <View style={[styles.card, styles.mentoria]}>
        {children}
        <Animated.View pointerEvents="none" style={[styles.light, { width: width * 0.45 }, light]}>
          <LinearGradient colors={['rgba(255,115,74,0)', 'rgba(255,115,74,0.14)', 'rgba(255,115,74,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      <View style={styles.badge}>
        <AppText style={styles.badgeText} color={plan.background}>{badge}</AppText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  heading: { paddingHorizontal: plan.padding, gap: 10 },
  eyebrow: { fontFamily: plan.display, fontSize: 10, lineHeight: 14, letterSpacing: 3, textTransform: 'uppercase' },
  // El aviso "Cupos limitados" y el brillo salen del borde de la tarjeta.
  carousel: { paddingHorizontal: plan.padding, paddingTop: 22, paddingBottom: 18, gap: GAP },
  card: { borderWidth: 1, padding: 20, gap: 8, overflow: 'hidden' },
  base: { borderColor: 'rgba(193,237,0,0.3)', backgroundColor: 'rgba(193,237,0,0.03)' },
  mentoria: { flexGrow: 1, borderColor: 'rgba(255,115,74,0.4)', backgroundColor: '#18110E' },
  halo: { boxShadow: '0 0 25px rgba(255,115,74,0.22), 0 4px 20px rgba(255,115,74,0.1)' },
  light: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  badge: { position: 'absolute', top: -11, alignSelf: 'center', backgroundColor: plan.orange, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { fontFamily: plan.display, fontSize: 10, lineHeight: 14, letterSpacing: 1.5, textTransform: 'uppercase' },
  tag: { fontFamily: plan.display, fontSize: 10, lineHeight: 14, letterSpacing: 2, textTransform: 'uppercase' },
  name: { fontFamily: plan.display, fontSize: 22, lineHeight: 27, letterSpacing: -0.6, textTransform: 'uppercase' },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: 6, minHeight: 36 },
  amount: { fontFamily: plan.display, fontSize: 30, lineHeight: 36, letterSpacing: -1 },
  label: { fontFamily: plan.display, fontSize: 10, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase', marginTop: 10 },
  pills: { flexDirection: 'row', gap: 6 },
  pill: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: plan.line },
  pillOn: { backgroundColor: plan.lime, borderColor: plan.lime },
  action: { marginTop: 'auto', paddingTop: 14 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)' },
  dotOn: { width: 16, backgroundColor: plan.lime },
  trust: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 8, paddingHorizontal: plan.padding },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  trustText: { fontSize: 10, lineHeight: 14, letterSpacing: 0.8, textTransform: 'uppercase' },
});
