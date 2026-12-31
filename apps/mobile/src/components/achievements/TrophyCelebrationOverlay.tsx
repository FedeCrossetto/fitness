import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, Ellipse, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { radius, spacing } from '../../theme';
import { AppText, Button } from '../common';
import { hapticMedium, hapticSuccess } from '../../lib/haptics';
import { getTrophyStats, type TrophyStats } from '../../services/trophies';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { SpinningAward } from './SpinningAward';
import { TrophyBadge } from './TrophyBadge';

const GOLD = '#FFC83D';
const STAGE = 340;
const TROPHY = 236;
/** Cuándo se asienta: ahí salen el papel picado y el destello. */
const LAND = 620;
const PAPER = [GOLD, '#FFE9A8', '#C1ED00', '#FFFFFF', '#FF8A1F'];
const SPARK = 'M12 0C12.9 7.6 16.4 11.1 24 12 16.4 12.9 12.9 16.4 12 24 11.1 16.4 7.6 12.9 0 12 7.6 11.1 11.1 7.6 12 0Z';
const SPARKS = [{ x: 46, y: 70, size: 22 }, { x: 278, y: 52, size: 28 }, { x: 294, y: 176, size: 16 }, { x: 34, y: 192, size: 18 }, { x: 226, y: 14, size: 14 }];

/** Rayos de luz: triángulos desde el centro que se apagan hacia afuera. */
const RAYS = Array.from({ length: 18 }, (_, i) => {
  const at = (i / 18) * Math.PI * 2;
  const half = [0.05, 0.022, 0.085][i % 3];
  const point = (angle: number) => `${200 + Math.cos(angle) * 200} ${200 + Math.sin(angle) * 200}`;
  return `M200 200L${point(at - half)}L${point(at + half)}Z`;
}).join('');

interface Paper { vx: number; vy: number; spin: number; flip: number; width: number; height: number; color: string; round: boolean }

function Confetti({ paper, clock }: { paper: Paper; clock: SharedValue<number> }): React.JSX.Element {
  const style = useAnimatedStyle(() => {
    const s = clock.value * 3.4;
    // Sale con fuerza, el aire lo frena y después cae.
    const push = (1 - Math.exp(-2.6 * s)) / 2.6;
    return {
      opacity: s <= 0 ? 0 : Math.min(1, (3.4 - s) / 0.9),
      transform: [
        { translateX: paper.vx * push + Math.sin(s * 3 + paper.flip) * 9 },
        { translateY: paper.vy * push + 62 * s * s },
        { rotate: `${paper.spin * s}deg` },
        { scaleY: Math.cos(s * paper.flip) },
      ],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.paper, { width: paper.width, height: paper.height, borderRadius: paper.round ? paper.width / 2 : 1.5, backgroundColor: paper.color }, style]} />;
}

function Spark({ x, y, size, delay }: { x: number; y: number; size: number; delay: number }): React.JSX.Element {
  const shine = useSharedValue(0);
  useEffect(() => {
    shine.set(withDelay(delay, withRepeat(withSequence(
      withTiming(1, { duration: 380, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 520, easing: Easing.in(Easing.quad) }),
      withDelay(1500, withTiming(0, { duration: 1 })),
    ), -1)));
  }, [shine, delay]);
  const style = useAnimatedStyle(() => ({ opacity: shine.value, transform: [{ scale: 0.3 + shine.value * 0.7 }, { rotate: `${shine.value * 40}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.spark, { left: x, top: y }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={SPARK} fill="#FFF6D6" /></Svg>
    </Animated.View>
  );
}

/** Papelitos de colores: cada uno sale con su ángulo, fuerza y giro. */
const throwPapers = (width: number): Paper[] => Array.from({ length: 48 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.25;
  const force = 420 + Math.random() * 620;
  return {
    vx: Math.cos(angle) * force * Math.min(1, width / 430), vy: Math.sin(angle) * force,
    spin: (Math.random() - 0.5) * 520, flip: 4 + Math.random() * 6,
    width: i % 4 === 0 ? 7 : 6 + Math.random() * 4, height: i % 4 === 0 ? 7 : 9 + Math.random() * 7,
    color: PAPER[i % PAPER.length], round: i % 4 === 0,
  };
});

function Celebration({ goalCount, onClose }: { goalCount: number; onClose: () => void }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const userId = useAuthStore((s) => s.session?.user.id);
  const [play, setPlay] = useState(1);
  const [stats, setStats] = useState<TrophyStats | null>(null);

  const drop = useSharedValue(0);
  const light = useSharedValue(0);
  const flash = useSharedValue(0);
  const turn = useSharedValue(0);
  const float = useSharedValue(0);
  const clock = useSharedValue(0);
  const text = useSharedValue(0);

  const papers = useMemo(() => throwPapers(width), [width]);

  useEffect(() => {
    hapticSuccess();
    drop.set(0); drop.set(withSpring(1, { damping: 11, stiffness: 95, mass: 0.9 }));
    light.set(0); light.set(withDelay(LAND - 200, withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) })));
    flash.set(0); flash.set(withDelay(LAND, withSequence(withTiming(1, { duration: 110 }), withTiming(0, { duration: 700, easing: Easing.out(Easing.quad) }))));
    clock.set(0); clock.set(withDelay(LAND, withTiming(1, { duration: 3400, easing: Easing.linear })));
    text.set(0); text.set(withDelay(LAND + 180, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })));
    const landed = setTimeout(hapticMedium, LAND);
    return () => clearTimeout(landed);
  }, [play, drop, light, flash, clock, text]);

  useEffect(() => {
    turn.set(withRepeat(withTiming(360, { duration: 32000, easing: Easing.linear }), -1));
    float.set(withRepeat(withTiming(1, { duration: 2100, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [turn, float]);

  useEffect(() => {
    if (userId) void getTrophyStats(userId).then(setStats).catch(() => undefined);
  }, [userId]);

  const rays = useAnimatedStyle(() => ({ opacity: light.value, transform: [{ rotate: `${turn.value}deg` }, { scale: 0.6 + light.value * 0.4 }] }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.25 + light.value * 0.6 + flash.value * 0.4, transform: [{ scale: 0.8 + light.value * 0.2 + flash.value * 0.25 }] }));
  const trophy = useAnimatedStyle(() => ({ opacity: Math.min(1, drop.value * 3), transform: [{ translateY: (1 - drop.value) * 90 - float.value * 7 }, { scale: 0.25 + drop.value * 0.75 }] }));
  const shadow = useAnimatedStyle(() => ({ opacity: light.value * (1 - float.value * 0.3), transform: [{ scaleX: 1 - float.value * 0.07 }] }));
  const words = useAnimatedStyle(() => ({ opacity: text.value, transform: [{ translateY: (1 - text.value) * 18 }] }));

  return (
    <View style={styles.backdrop}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.achievements.celebrate_again} onPress={() => setPlay((n) => n + 1)} style={styles.stage}>
        <Animated.View pointerEvents="none" style={[styles.light, rays]}>
          <Svg width="100%" height="100%" viewBox="0 0 400 400">
            <Defs>
              <RadialGradient id="trophyRay" gradientUnits="userSpaceOnUse" cx="200" cy="200" r="200">
                <Stop offset="0.2" stopColor="#FFE3A0" stopOpacity={0.3} />
                <Stop offset="0.6" stopColor={GOLD} stopOpacity={0.1} />
                <Stop offset="0.95" stopColor={GOLD} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Path d={RAYS} fill="url(#trophyRay)" />
          </Svg>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.light, halo]}>
          <Svg width="100%" height="100%" viewBox="0 0 400 400">
            <Defs>
              <RadialGradient id="trophyHalo" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#FFD977" stopOpacity={0.55} />
                <Stop offset="0.45" stopColor={GOLD} stopOpacity={0.16} />
                <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="400" height="400" fill="url(#trophyHalo)" />
          </Svg>
        </Animated.View>
        {papers.map((paper, i) => <Confetti key={i} paper={paper} clock={clock} />)}
        <Animated.View pointerEvents="none" style={[styles.shadow, shadow]}>
          <Svg width="100%" height="100%" viewBox="0 0 200 40" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id="trophyShadow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#000" stopOpacity={0.85} />
                <Stop offset="1" stopColor="#000" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx="100" cy="20" rx="100" ry="20" fill="url(#trophyShadow)" />
          </Svg>
        </Animated.View>
        <Animated.View style={trophy}><SpinningAward size={TROPHY} play={play} turns={2.5} duration={2100} draggable /></Animated.View>
        {SPARKS.map((spark, i) => <Spark key={i} {...spark} delay={LAND + 500 + i * 430} />)}
      </Pressable>

      <Animated.View style={[styles.words, words]}>
        <AppText variant="caps12" color={GOLD} align="center">{t.achievements.trophy_today}</AppText>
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
 * Festejo del trofeo del día, al completar todas las metas. Se monta una sola vez en la raíz
 * y escucha `uiStore.celebrateTrophy`. Tocar el trofeo repite la animación; arrastrarlo lo gira.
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
  light: { position: 'absolute', width: STAGE * 1.55, height: STAGE * 1.55 },
  shadow: { position: 'absolute', bottom: 34, width: 190, height: 30 },
  paper: { position: 'absolute', left: STAGE / 2, top: STAGE / 2 - 30 },
  spark: { position: 'absolute' },
  words: { alignItems: 'center', gap: spacing.xs, minHeight: 230 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs, marginTop: spacing.sm, minHeight: 36 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, height: 36, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.09)' },
  cta: { alignSelf: 'center', marginTop: spacing.md, minWidth: 180 },
});
