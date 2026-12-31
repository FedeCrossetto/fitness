import React, { useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { radius, spacing } from '../../theme';
import { AppText, Button } from '../common';
import { hapticSuccess } from '../../lib/haptics';
import { getTrophyStats, type TrophyStats } from '../../services/trophies';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { SpinningAward } from './SpinningAward';
import { TrophyBadge } from './TrophyBadge';

const STAGE = 320;
const TROPHY = 224;
/** Media vuelta lenta: la copa aparece girando y queda de frente. */
const TURN = 2200;
const OUT = Easing.out(Easing.cubic);

function Celebration({ goalCount, onClose }: { goalCount: number; onClose: () => void }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const userId = useAuthStore((s) => s.session?.user.id);
  const [play, setPlay] = useState(1);
  const [stats, setStats] = useState<TrophyStats | null>(null);
  const shown = useSharedValue(0);
  const text = useSharedValue(0);
  const again = useCallback(() => setPlay((n) => n + 1), []);

  useEffect(() => {
    shown.set(withTiming(1, { duration: 900, easing: OUT }));
    text.set(withDelay(500, withTiming(1, { duration: 600, easing: OUT })));
    const done = setTimeout(hapticSuccess, 500);
    return () => clearTimeout(done);
  }, [shown, text]);

  useEffect(() => {
    if (userId) void getTrophyStats(userId).then(setStats).catch(() => undefined);
  }, [userId]);

  const trophy = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 16 }, { scale: 0.96 + shown.value * 0.04 }] }));
  const light = useAnimatedStyle(() => ({ opacity: shown.value }));
  const words = useAnimatedStyle(() => ({ opacity: text.value, transform: [{ translateY: (1 - text.value) * 12 }] }));

  return (
    <View style={styles.backdrop}>
      <View style={styles.stage}>
        <Animated.View pointerEvents="none" style={[styles.light, light]}>
          <Svg width="100%" height="100%" viewBox="0 0 400 400">
            <Defs>
              <RadialGradient id="trophyHalo" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#DCE3E8" stopOpacity={0.16} />
                <Stop offset="0.5" stopColor="#DCE3E8" stopOpacity={0.05} />
                <Stop offset="1" stopColor="#DCE3E8" stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id="trophyShadow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#000" stopOpacity={0.8} />
                <Stop offset="1" stopColor="#000" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="400" height="400" fill="url(#trophyHalo)" />
            <Ellipse cx="200" cy="286" rx="78" ry="11" fill="url(#trophyShadow)" />
          </Svg>
        </Animated.View>
        <Animated.View accessible accessibilityRole="button" accessibilityLabel={t.achievements.celebrate_again} style={trophy}>
          <SpinningAward size={TROPHY} play={play} turns={0.5} duration={TURN} draggable onPress={again} />
        </Animated.View>
      </View>

      <Animated.View style={[styles.words, words]}>
        <AppText variant="caps12" color="rgba(255,255,255,0.56)" align="center">{t.achievements.trophy_today}</AppText>
        <AppText variant="h1" color="#fff" align="center">{t.achievements.celebrate_title}</AppText>
        <AppText variant="body16" color="rgba(255,255,255,0.72)" align="center">
          {goalCount > 1 ? i18n(t.achievements.celebrate_n, { n: goalCount }) : t.achievements.celebrate_all}
        </AppText>
        <View style={styles.pills}>
          {stats && stats.total > 0 ? (
            <View style={styles.pill}><TrophyBadge size={22} /><AppText variant="body14SemiBold" color="#fff">{stats.total === 1 ? `1 ${t.achievements.trophy}` : i18n(t.social.trophies_n, { n: stats.total })}</AppText></View>
          ) : null}
          {stats && stats.currentStreak > 1 ? (
            <View style={styles.pill}><TrophyBadge size={22} kind="flame" /><AppText variant="body14SemiBold" color="#fff">{i18n(t.achievements.in_a_row, { n: stats.currentStreak })}</AppText></View>
          ) : null}
        </View>
        <Button label={t.achievements.celebrate_ok} onPress={onClose} style={styles.cta} />
      </Animated.View>
    </View>
  );
}

/**
 * Trofeo del día, al completar todas las metas. Se monta una sola vez en la raíz y escucha
 * `uiStore.celebrateTrophy`. Tocar el trofeo repite el giro; arrastrarlo lo gira con el dedo.
 * El contenido existe solo mientras se ve, así las animaciones no siguen corriendo atrás.
 */
export function TrophyCelebrationOverlay(): React.JSX.Element {
  const visible = useUiStore((s) => s.celebrateTrophy);
  const goalCount = useUiStore((s) => s.celebrateGoalCount);
  const dismiss = useUiStore((s) => s.dismissTrophyCelebration);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      {visible ? <Celebration goalCount={goalCount} onClose={dismiss} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, backgroundColor: 'rgba(7,9,10,0.98)', overflow: 'hidden' },
  stage: { width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center' },
  light: { position: 'absolute', width: STAGE * 1.5, height: STAGE * 1.5 },
  words: { alignItems: 'center', gap: spacing.xs, minHeight: 230 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs, marginTop: spacing.sm, minHeight: 36 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, height: 36, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.09)' },
  cta: { alignSelf: 'center', marginTop: spacing.md, minWidth: 180 },
});
