import React, { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from '../../components/common';
import { THUMBS } from '../../generated/exercise3dAssets';
import { useTranslation } from '../../stores/i18nStore';
import { PlanCompare } from '../plans/PlanCompare';
import { Check, Headline, PlanButton, PlanLink, plan } from '../plans/planParts';

const CARD = '#181818';
const RING = 92;
const EXERCISES = ['barbell-squat', 'barbell-bench-press', 'barbell-deadlift', 'barbell-curl'];

/** Lo primero que se ve con la app recién bajada: qué es Reset y las dos entradas, crear cuenta o ingresar. */
export function WelcomeScreen({ onDone }: { onDone: (next: 'signup' | 'login') => void }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { t } = useTranslation();
  const w = t.welcome;
  const [active, setActive] = useState(0);

  const slides = [
    { key: 'nutrition', first: w.nutrition, accent: w.nutrition_accent, text: w.nutrition_text, visual: <MealsPreview /> },
    {
      key: 'features', first: w.features, accent: w.features_accent, text: w.features_text,
      visual: <>
        {height > 780 ? <View style={styles.exercises}>{EXERCISES.map((name) => <Image key={name} source={THUMBS[name]?.()} style={styles.exercise} contentFit="contain" />)}</View> : null}
        <PlanCompare />
      </>,
    },
    { key: 'coach', first: w.coach, accent: w.coach_accent, text: w.coach_text, visual: <Paths /> },
  ];

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <AppText style={styles.brand} color={plan.lime}>Reset</AppText>
      <FlatList
        data={slides}
        keyExtractor={(slide) => slide.key}
        horizontal
        pagingEnabled
        initialNumToRender={3}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item }) => (
          <ScrollView style={{ width }} contentContainerStyle={styles.slide} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
            <View style={styles.heading}>
              <Headline first={item.first} accent={item.accent} />
              <AppText variant="body14" color={plan.soft}>{item.text}</AppText>
            </View>
            {item.visual}
          </ScrollView>
        )}
      />
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 6 }]}>
        <View style={styles.dots} accessible accessibilityLabel={`${active + 1}/${slides.length}`}>
          {slides.map(({ key }, i) => <View key={key} style={[styles.dot, i === active && styles.dotOn]} />)}
        </View>
        <PlanButton label={w.create} color={plan.lime} onPress={() => onDone('signup')} />
        <PlanLink label={w.login} onPress={() => onDone('login')} />
      </View>
    </View>
  );
}

/** Un día de ejemplo: calorías, macros y comidas. */
function MealsPreview(): React.JSX.Element {
  const { t } = useTranslation();
  const w = t.welcome;
  const radius = (RING - 9) / 2;
  const around = 2 * Math.PI * radius;
  const macros = [
    { label: w.protein, value: '112 g', part: 0.78, color: plan.orange },
    { label: w.carbs, value: '150 g', part: 0.6, color: plan.lime },
    { label: w.fat, value: '48 g', part: 0.7, color: plan.cyan },
  ];
  return (
    <View style={styles.meals}>
      <View style={styles.summary}>
        <View style={styles.ring}>
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
            <Circle cx={RING / 2} cy={RING / 2} r={radius} stroke={plan.line} strokeWidth={9} fill="none" />
            <Circle cx={RING / 2} cy={RING / 2} r={radius} stroke={plan.lime} strokeWidth={9} strokeLinecap="round" fill="none" strokeDasharray={`${around * 0.7} ${around}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
          </Svg>
          <AppText style={styles.kcal} color={plan.text}>1480</AppText>
          <AppText variant="body12" color={plan.soft}>kcal</AppText>
        </View>
        <View style={styles.macros}>
          {macros.map(({ label, value, part, color }) => (
            <View key={label} style={styles.macro}>
              <View style={styles.between}>
                <AppText variant="body13" color={plan.soft}>{label}</AppText>
                <AppText variant="body13SemiBold" color={plan.text}>{value}</AppText>
              </View>
              <View style={styles.track}><View style={[styles.fill, { width: `${part * 100}%`, backgroundColor: color }]} /></View>
            </View>
          ))}
        </View>
      </View>
      {w.meals.map(({ name, food, kcal }, i) => (
        <View key={name} style={styles.meal}>
          <View style={styles.letter}><AppText variant="body14SemiBold" color={plan.lime}>{name[0]}</AppText></View>
          <View style={styles.flex}>
            <AppText variant="body14SemiBold" color={plan.text}>{name}</AppText>
            <AppText variant="body12" color={plan.soft} numberOfLines={1}>{food}</AppText>
          </View>
          <AppText variant="body13" color={plan.soft}>{kcal} kcal</AppText>
          <Ionicons name={i < 3 ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={i < 3 ? plan.lime : plan.faint} />
        </View>
      ))}
    </View>
  );
}

/** Las dos maneras de usar la app: por tu cuenta (gratis o con Pro) o con un coach. */
function Paths(): React.JSX.Element {
  const { t } = useTranslation();
  const w = t.welcome;
  return (
    <View style={styles.paths}>
      <View style={[styles.path, styles.pathPro]}>
        <View style={styles.between}>
          <AppText variant="body16SemiBold" color={plan.text}>{w.solo}</AppText>
          <View style={styles.badge}><AppText variant="body12" color={plan.background} style={styles.badgeText}>{t.plans.tab_pro}</AppText></View>
        </View>
        <AppText variant="body13" color={plan.soft}>{w.solo_text}</AppText>
        {w.solo_list.map((text) => <Check key={text} text={text} color={plan.lime} />)}
      </View>
      <View style={styles.path}>
        <View style={styles.between}>
          <AppText variant="body16SemiBold" color={plan.text}>{w.with_coach}</AppText>
          <Ionicons name="people" size={20} color={plan.orange} />
        </View>
        <AppText variant="body13" color={plan.soft}>{w.with_coach_text}</AppText>
        {w.with_coach_list.map((text) => <Check key={text} text={text} color={plan.orange} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: plan.background },
  brand: { fontFamily: plan.display, fontSize: 18, lineHeight: 24, letterSpacing: -0.4, paddingHorizontal: plan.padding, paddingVertical: 10 },
  slide: { flexGrow: 1, gap: 22, paddingHorizontal: plan.padding, paddingTop: 10, paddingBottom: 16 },
  heading: { gap: 10 },
  bottom: { paddingHorizontal: plan.padding, paddingTop: 12, gap: 4 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 14 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)' },
  dotOn: { width: 22, backgroundColor: plan.lime },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },

  meals: { borderRadius: 20, backgroundColor: CARD, paddingHorizontal: 16 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 18 },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  kcal: { fontFamily: plan.display, fontSize: 20, lineHeight: 24 },
  macros: { flex: 1, gap: 9 },
  macro: { gap: 4 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: plan.line },
  fill: { height: 5, borderRadius: 3 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: plan.line },
  letter: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(193,237,0,0.12)' },

  exercises: { flexDirection: 'row', gap: 8 },
  exercise: { flex: 1, aspectRatio: 1, borderRadius: 14, backgroundColor: '#FFFFFF' },

  paths: { gap: 12 },
  path: { gap: 8, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: 'transparent', backgroundColor: CARD },
  pathPro: { borderColor: 'rgba(193,237,0,0.45)', backgroundColor: 'rgba(193,237,0,0.06)' },
  badge: { borderRadius: 100, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: plan.lime },
  badgeText: { fontFamily: plan.display },
});
