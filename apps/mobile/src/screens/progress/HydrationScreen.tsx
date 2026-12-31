import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { hapticMedium, hapticSelect, hapticSuccess } from '../../lib/haptics';
import { addDays, getDayInfo, todayISO } from '../../lib/dates';
import { watchMotion } from '../../lib/motion';
import { decimal } from '../../lib/number';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  CardSkeleton,
  CountUp,
  IconButton,
  Input,
  ListRow,
  WaterLevelBox,
} from '../../components/common';
import { useAuthStore } from '../../stores/authStore';
import { useGoalsStore, waterGoalMl } from '../../stores/goalsStore';
import { useProgressStore } from '../../stores/progressStore';
import { useUiStore } from '../../stores/uiStore';
import { useTranslation } from '../../stores/i18nStore';
import { useWaterStatus } from '../../hooks/useWaterStatus';
import type { HomeStackParamList } from '../../types/navigation';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';

const CHART_HEIGHT = 120;

/** Overlay que da volumen 3D de esfera de vidrio: brillo especular arriba-izquierda,
 * viñeta oscura en el borde (curvatura) y luz reflejada abajo. Los reflejos hacen
 * parallax con el acelerómetro: la "luz" queda quieta cuando movés el teléfono. */
function GlassSphereOverlay({ size }: { size: number }): React.JSX.Element {
  const r = size / 2;
  const shift = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  useEffect(() => watchMotion(80, ({ x, z }) => {
    // El reflejo se corre opuesto al tilt, como una fuente de luz fija.
    Animated.spring(shift, {
      toValue: {
        x: Math.max(-1, Math.min(1, -x)) * size * 0.12,
        y: Math.max(-1, Math.min(1, z)) * size * 0.08,
      },
      useNativeDriver: true,
      damping: 12,
      stiffness: 50,
    }).start();
  }), [shift, size]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Capa fija: curvatura y bordes del vaso */}
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="glassVignette" cx="50%" cy="45%" r="55%">
            <Stop offset="68%" stopColor="#000" stopOpacity="0" />
            <Stop offset="90%" stopColor="#000" stopOpacity="0.22" />
            <Stop offset="100%" stopColor="#000" stopOpacity="0.5" />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#glassVignette)" />
        {/* Doble borde: canto exterior brillante + grosor interno del vidrio */}
        <Circle cx={r} cy={r} r={r - 1} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} fill="none" />
        <Circle cx={r} cy={r} r={r - 5} stroke="rgba(255,255,255,0.1)" strokeWidth={6} fill="none" />
      </Svg>
      {/* Capa con parallax: reflejos que se mueven con el teléfono */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { transform: [{ translateX: shift.x }, { translateY: shift.y }] }]}
      >
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="glassSpecular" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#fff" stopOpacity="0.45" />
              <Stop offset="60%" stopColor="#fff" stopOpacity="0.12" />
              <Stop offset="100%" stopColor="#fff" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="glassBottom" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#fff" stopOpacity="0.16" />
              <Stop offset="100%" stopColor="#fff" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          {/* Reflejo especular de la luz */}
          <Ellipse cx={size * 0.32} cy={size * 0.2} rx={size * 0.26} ry={size * 0.14} fill="url(#glassSpecular)" />
          {/* Luz rebotada en la base del vidrio */}
          <Ellipse cx={r} cy={size * 0.9} rx={size * 0.3} ry={size * 0.08} fill="url(#glassBottom)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Mini vaso circular: se llena según la cantidad que suma el botón. */
function DropBadge({ fillPct, color, size }: { fillPct: number; color: string; size: number }): React.JSX.Element {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: `${color}66`,
        backgroundColor: `${color}1A`,
        overflow: 'hidden',
        justifyContent: 'flex-end',
      }}
    >
      <View style={{ height: `${Math.min(fillPct, 100)}%`, backgroundColor: color, opacity: 0.85 }} />
    </View>
  );
}

export function HydrationScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();

  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { text: nextReminder } = useWaterStatus();

  // El nivel de llenado del badge refleja cuánto suma cada botón (sobre 1 L).
  const QUICK_ACTIONS = [
    { label: '+250', ml: 250, fillPct: 25 },
    { label: '+500', ml: 500, fillPct: 50 },
    { label: '+1 L', ml: 1000, fillPct: 100 },
  ] as const;

  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;

  const hydration = useProgressStore((s) => s.hydrationToday);
  const hydrationLoading = useProgressStore((s) => s.hydrationLoading);
  const hydrationWeek = useProgressStore((s) => s.hydrationWeek);
  const loadHydration = useProgressStore((s) => s.loadHydration);
  const loadHydrationWeek = useProgressStore((s) => s.loadHydrationWeek);
  const addWater = useProgressStore((s) => s.addWater);

  const [customVisible, setCustomVisible] = useState(false);
  const [customInput, setCustomInput] = useState('');

  const { width: screenW } = useWindowDimensions();
  const ringSize = Math.min(screenW - layout.screenPadding * 2 - spacing.xl * 2, 280);

  const totalMl = hydration?.total_ml ?? 0;
  const goalMl = useGoalsStore(waterGoalMl);
  const progress = Math.min(totalMl / Math.max(goalMl, 1), 1);

  // Últimos 7 días (termina hoy) mapeados desde el store.
  const week = useMemo(() => {
    const today = todayISO();
    const byDate = new Map(hydrationWeek.map((r) => [r.date, r]));
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      const row = byDate.get(date);
      return {
        date,
        isToday: date === today,
        totalMl: date === today ? totalMl : row?.total_ml ?? 0,
        dayAbbr: getDayInfo(date).dayAbbr,
      };
    });
  }, [hydrationWeek, totalMl]);

  const weekScaleMl = Math.max(goalMl, ...week.map((d) => d.totalMl), 1);
  const daysWithData = week.filter((d) => d.totalMl > 0);
  const avgLiters = daysWithData.length
    ? daysWithData.reduce((sum, d) => sum + d.totalMl, 0) / daysWithData.length / 1000
    : 0;

  // Evita repetir la celebración: si ya arrancó cumplida, no vuelve a sonar
  const celebratedRef = useRef(false);
  useEffect(() => {
    if (hydration && hydration.total_ml >= goalMl) celebratedRef.current = true;
  }, [hydration, goalMl]);

  useEffect(() => {
    if (userId) {
      void loadHydration(userId);
      void loadHydrationWeek(userId);
    }
  }, [userId, loadHydration, loadHydrationWeek]);

  const onAddWater = useCallback(
    async (ml: number) => {
      if (!userId) return;
      const newTotal = await addWater(userId, ml, goalMl);
      if (newTotal === null) {
        useUiStore.getState().showToast('error', t.hydration.add_error);
        return;
      }
      if (ml > 0) {
        hapticMedium();
      } else {
        hapticSelect();
      }
      void useGoalsStore.getState().syncAutoGoal(userId, 'hydration', newTotal);
      if (newTotal >= goalMl && !celebratedRef.current) {
        celebratedRef.current = true;
        hapticSuccess();
        useUiStore.getState().showToast('success', t.hydration.met_toast);
      }
    },
    [userId, addWater, goalMl, t]
  );

  // Mantener apretado "Corregir" resta de a 250 en forma continua y acelerando:
  // arranca cada 300 ms y cada tick es más rápido, hasta un piso de 70 ms.
  const undoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopUndoRepeat = useCallback(() => {
    if (undoTimeoutRef.current) {
      clearTimeout(undoTimeoutRef.current);
      undoTimeoutRef.current = null;
    }
  }, []);
  const startUndoRepeat = useCallback(() => {
    stopUndoRepeat();
    // El monto solo escala si queda más de 1 L (para bajar excesos grandes);
    // con poca agua siempre resta de a 250 para no pasarse.
    const tick = (delay: number, count: number) => {
      const total = useProgressStore.getState().hydrationToday?.total_ml ?? 0;
      if (total <= 0) {
        stopUndoRepeat();
        return;
      }
      const amount =
        total > 1000 ? Math.min(250 * 2 ** Math.floor(count / 4), 10000) : 250;
      void onAddWater(-Math.min(amount, total));
      undoTimeoutRef.current = setTimeout(() => tick(Math.max(60, delay * 0.75), count + 1), delay);
    };
    tick(250, 0);
  }, [onAddWater, stopUndoRepeat]);
  useEffect(() => stopUndoRepeat, [stopUndoRepeat]);

  const onAddCustom = useCallback(async () => {
    const parsed = Number.parseInt(customInput, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      useUiStore.getState().showToast('error', t.hydration.goal_error);
      return;
    }
    setCustomVisible(false);
    setCustomInput('');
    await onAddWater(parsed);
  }, [customInput, onAddWater, t]);

  const isLoading = hydrationLoading && hydration === null;

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel={t.ui.back} />
        <AppText variant="h3" color={colors.text.primary}>
          {t.hydration.title}
        </AppText>
        <IconButton icon="options-outline" onPress={() => navigation.navigate('WaterSettings')} accessibilityLabel={t.hydration.settings_title} />
      </View>

      {isLoading ? (
        <View style={styles.content}>
          <CardSkeleton />
          <CardSkeleton />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottom }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Anillo circular con nivel de agua */}
          <View style={styles.heroSection}>
            {(() => {
              const water = (
                <WaterLevelBox
                  progress={progress}
                  width={ringSize}
                  height={ringSize}
                  borderRadius={ringSize / 2}
                  interactive
                  color={colors.water}
                  surfaceColor="transparent"
                >
                  <View style={styles.valueRow}>
                    <CountUp
                      value={totalMl / 1000}
                      decimals={2}
                      trimZeros
                      duration={300}
                      style={{ fontFamily: 'Inter_700Bold', fontSize: 52, lineHeight: 58, letterSpacing: -1.4, color: colors.text.primary }}
                    />
                    <AppText variant="h3" color={colors.text.tertiary}>
                      / {decimal(goalMl / 1000, 2)}
                    </AppText>
                  </View>
                  <AppText variant="caps12" color={colors.water} style={styles.litrosLabel}>
                    {t.hydration.daily_liters}
                  </AppText>
                </WaterLevelBox>
              );
              const glassDepth = <GlassSphereOverlay size={ringSize} />;
              const ringStyle = [styles.ring, { width: ringSize, height: ringSize, borderRadius: ringSize / 2 }];
              // Liquid Glass nativo (iOS 26+); en el resto, blur translúcido.
              return isLiquidGlassAvailable() ? (
                <GlassView glassEffectStyle="clear" style={ringStyle}>
                  {water}
                  {glassDepth}
                </GlassView>
              ) : (
                <BlurView intensity={30} tint="dark" experimentalBlurMethod="dimezisBlurView" style={ringStyle}>
                  {water}
                  {glassDepth}
                </BlurView>
              );
            })()}

            <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.waterSub}>
              {progress >= 1 ? (
                <>
                  {t.hydration.goal_met_pre}
                  <AppText variant="body14" color={colors.primary.text}>
                    {t.hydration.goal_word}
                  </AppText>
                  {t.hydration.goal_met_post}
                </>
              ) : (
                <>
                  {t.hydration.remaining_pre.replace('{{amount}}', decimal((goalMl - totalMl) / 1000, 2))}
                  <AppText variant="body14" color={colors.primary.text}>
                    {t.hydration.remaining_word}
                  </AppText>
                </>
              )}
            </AppText>
          </View>

          {/* Botones rápidos: un toque = registrado */}
          <View style={styles.quickRow}>
            {QUICK_ACTIONS.map((action) => (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                onPress={() => void onAddWater(action.ml)}
                style={({ pressed }) => [styles.quickItem, pressed && styles.quickPressed]}
              >
                <View style={styles.quickIcon}>
                  <DropBadge fillPct={action.fillPct} color={colors.water} size={32} />
                </View>
                <AppText variant="body14SemiBold" color={colors.text.primary}>
                  {action.label}
                </AppText>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.hydration.custom_title}
              onPress={() => setCustomVisible(true)}
              style={({ pressed }) => [styles.quickItem, pressed && styles.quickPressed]}
            >
              <View style={styles.quickIcon}>
                <View style={[styles.customBadge, { borderColor: `${colors.water}66` }]}>
                  <Ionicons name="add" size={20} color={colors.water} />
                </View>
              </View>
              <AppText variant="body14SemiBold" color={colors.text.primary}>
                {t.hydration.custom}
              </AppText>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.hydration.remove} (${t.hydration.fix})`}
            onPress={() => void onAddWater(-250)}
            delayLongPress={350}
            onLongPress={startUndoRepeat}
            onPressOut={stopUndoRepeat}
            style={({ pressed }) => [styles.undoButton, pressed && styles.quickPressed]}
          >
            <Ionicons name="remove-circle-outline" size={16} color={colors.text.tertiary} />
            <AppText variant="body13Medium" color={colors.text.tertiary}>
              {t.hydration.remove} · {t.hydration.fix}
            </AppText>
          </Pressable>

          <ListRow icon="notifications-outline" label={t.hydration.reminder} sub={nextReminder ?? t.hydration.reminder_sub} onPress={() => navigation.navigate('WaterSettings')} />

          {/* Últimos 7 días */}
          <Card style={styles.weekCard}>
            <View style={styles.weekHeader}>
              <AppText variant="caps12" color={colors.text.primary}>
                {t.hydration.last_7_days}
              </AppText>
              <View style={styles.avgBadge}>
                <AppText variant="caps11" color={colors.water}>
                  {t.hydration.average}: {decimal(avgLiters)} L
                </AppText>
              </View>
            </View>
            <View style={styles.chartRow}>
              {week.map((day) => {
                const pct = Math.min(day.totalMl / weekScaleMl, 1);
                const barH = Math.max(pct * CHART_HEIGHT, 4);
                return (
                  <View key={day.date} style={styles.chartCol}>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.bar,
                          {
                            height: barH,
                            backgroundColor: day.isToday ? colors.water : colors.surface.elevated,
                          },
                        ]}
                      />
                    </View>
                    <AppText
                      variant="caps11"
                      color={day.isToday ? colors.water : colors.text.tertiary}
                    >
                      {day.dayAbbr}
                    </AppText>
                  </View>
                );
              })}
            </View>
          </Card>

        </ScrollView>
      )}

      <BottomSheet visible={customVisible} onClose={() => setCustomVisible(false)} title={t.hydration.custom_title}>
        <Input
          label={t.hydration.custom_label}
          icon="water-outline"
          keyboardType="number-pad"
          value={customInput}
          onChangeText={setCustomInput}
          placeholder={t.hydration.custom_ph}
          containerStyle={styles.sheetInput}
        />
        <Button label={t.hydration.custom_add} onPress={() => void onAddCustom()} fullWidth />
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
    marginBottom: spacing.md,
  },
  content: { paddingHorizontal: layout.screenPadding },
  scrollContent: {
    paddingHorizontal: layout.screenPadding,
  },
  heroSection: { alignItems: 'center', paddingVertical: spacing.lg },
  ring: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  litrosLabel: { marginTop: spacing.xxs, letterSpacing: 2 },
  waterSub: { marginTop: spacing.lg },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  quickItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xxs,
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    minHeight: layout.minHitTarget,
  },
  quickPressed: { opacity: 0.8 },
  quickIcon: {
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetInput: { marginBottom: spacing.md },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    minHeight: layout.minHitTarget,
  },
  weekCard: { marginTop: spacing.lg, marginBottom: spacing.md },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  avgBadge: {
    backgroundColor: 'rgba(79,176,247,0.14)',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  chartRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  chartCol: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  barTrack: {
    height: CHART_HEIGHT,
    width: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
  },
});
