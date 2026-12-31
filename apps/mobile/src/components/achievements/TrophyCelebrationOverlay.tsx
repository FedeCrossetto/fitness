import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, Ellipse, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, useDerivedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { radius, spacing } from '../../theme';
import { AppText, Button } from '../common';
import { hapticMedium, hapticSuccess, hapticTap } from '../../lib/haptics';
import { getTrophyStats, type TrophyStats } from '../../services/trophies';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { GLINT_GRID, SpinningAward } from './SpinningAward';
import { SpriteSheet } from './SpriteSheet';
import { TrophyBadge } from './TrophyBadge';

/** La luz del festejo es blanca y apenas fría, como el metal de la copa. */
const SILVER = '#C9D1D8';
const STAGE = 340;
const TROPHY = 236;
/**
 * La entrada son 81 cuadros del modelo 3D: llega dando vueltas desde el fondo, apoya la base y se
 * tambalea hasta quedar de frente. `LAND` es cuándo toca el piso; ahí salta todo lo demás.
 */
const ENTER = 1900;
const LAND = 860;
const ENTER_SHEET = require('../../../assets/awards/trophy_enter.webp') as number;
/** Los cuadros de la entrada tienen más aire alrededor, para que la copa entre girada. */
const ENTER_SIZE = TROPHY * 1.3;
const ENTER_GRID = 9;
/** Estrella de cinco puntas con las puntas suaves. */
const STAR = 'M12 2.6L14.7 8.6L21.2 9.3L16.3 13.7L17.7 20.1L12 16.8L6.3 20.1L7.7 13.7L2.8 9.3L9.3 8.6Z';
const STARS = 14;
/** Las que titilan alrededor de la copa cuando ya está quieta. */
const TWINKLES = [{ x: 44, y: 78, size: 13 }, { x: 288, y: 60, size: 16 }, { x: 300, y: 178, size: 10 }];

/** Rayos de luz: triángulos desde el centro que se apagan hacia afuera. */
const RAYS = Array.from({ length: 18 }, (_, i) => {
  const at = (i / 18) * Math.PI * 2;
  const half = [0.05, 0.022, 0.085][i % 3];
  const point = (angle: number) => `${200 + Math.cos(angle) * 200} ${200 + Math.sin(angle) * 200}`;
  return `M200 200L${point(at - half)}L${point(at + half)}Z`;
}).join('');

function StarShape({ size, color }: { size: number; color: string }): React.JSX.Element {
  return <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={STAR} fill={color} stroke={color} strokeWidth={2} strokeLinejoin="round" /></Svg>;
}

interface Star { x: number; y: number; size: number; turn: number; wait: number; color: string }

/** Estrella chica que se abre desde la copa, queda flotando y se apaga. */
function SoftStar({ star, clock }: { star: Star; clock: SharedValue<number> }): React.JSX.Element {
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (clock.value - star.wait) / (1 - star.wait)));
    const out = 1 - (1 - p) ** 4;
    return {
      opacity: p <= 0 ? 0 : Math.min(1, p * 9) * Math.min(1, (1 - p) * 2.2) * 0.9,
      transform: [{ translateX: star.x * out }, { translateY: star.y * out - 14 * p }, { rotate: `${star.turn * out}deg` }, { scale: 0.4 + 0.6 * out }],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.star, { marginLeft: -star.size / 2 }, style]}><StarShape size={star.size} color={star.color} /></Animated.View>;
}

/** Onda de luz que corre por el piso cuando la copa apoya. */
function Ripple({ hit, delay }: { hit: SharedValue<number>; delay: number }): React.JSX.Element {
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (hit.value - delay) / (1 - delay)));
    const wide = 1 - (1 - p) ** 3;
    return { opacity: p <= 0 ? 0 : (1 - p) * 0.75, transform: [{ scaleX: 0.25 + wide * 0.75 }, { scaleY: (0.25 + wide * 0.75) * 0.24 }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.ripple, style]} />;
}

function Twinkle({ x, y, size, delay }: { x: number; y: number; size: number; delay: number }): React.JSX.Element {
  const shine = useSharedValue(0);
  useEffect(() => {
    shine.set(withDelay(delay, withRepeat(withSequence(
      withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 900, easing: Easing.in(Easing.quad) }),
      withDelay(1700, withTiming(0, { duration: 1 })),
    ), -1)));
  }, [shine, delay]);
  const style = useAnimatedStyle(() => ({ opacity: shine.value * 0.8, transform: [{ scale: 0.6 + shine.value * 0.4 }] }));
  return <Animated.View pointerEvents="none" style={[styles.twinkle, { left: x, top: y }, style]}><StarShape size={size} color="#F4F5F7" /></Animated.View>;
}

/** Se reparten en abanico, algunas más lejos que otras. */
const openStars = (width: number): Star[] => Array.from({ length: STARS }, (_, i) => {
  const angle = -Math.PI / 2 + ((i + 0.5) / STARS - 0.5) * Math.PI * 1.3 + (Math.random() - 0.5) * 0.12;
  const far = (i % 2 ? 150 : 205) + Math.random() * 30;
  return { x: Math.cos(angle) * far * Math.min(1, width / 430), y: Math.sin(angle) * far * 0.85, size: 8 + (i % 3) * 3, turn: (Math.random() - 0.5) * 120, wait: (i % 4) * 0.035, color: i % 3 === 0 ? '#FFFFFF' : SILVER };
});

function Celebration({ goalCount, onClose }: { goalCount: number; onClose: () => void }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const userId = useAuthStore((s) => s.session?.user.id);
  const [play, setPlay] = useState(1);
  const [stats, setStats] = useState<TrophyStats | null>(null);

  const enter = useSharedValue(0);
  const hit = useSharedValue(0);
  const glint = useSharedValue(-1);
  const [ready, setReady] = useState(false);
  const loaded = useRef(0);
  const light = useSharedValue(0);
  const flash = useSharedValue(0);
  const turn = useSharedValue(0);
  const clock = useSharedValue(0);
  const text = useSharedValue(0);

  const stars = useMemo(() => openStars(width), [width]);
  // Arranca cuando los cuadros ya están: si no, la copa aparecería a mitad de camino.
  const again = useCallback(() => setPlay((n) => n + 1), []);
  const onSheet = useCallback(() => { loaded.current += 1; if (loaded.current >= 2) setReady(true); }, []);
  useEffect(() => {
    const late = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(late);
  }, []);

  useEffect(() => {
    if (!ready) return;
    hapticTap();
    enter.set(0); enter.set(withTiming(1, { duration: ENTER, easing: Easing.linear }));
    hit.set(0); hit.set(withDelay(LAND, withTiming(1, { duration: 1100, easing: Easing.linear })));
    // Una luz cruza el metal apenas se queda quieta, y después cada tanto.
    glint.set(-1); glint.set(withDelay(ENTER + 100, withRepeat(withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(GLINT_GRID * GLINT_GRID, { duration: 1150, easing: Easing.inOut(Easing.quad) }),
      withDelay(2600, withTiming(GLINT_GRID * GLINT_GRID, { duration: 1 })),
    ), -1)));
    light.set(0); light.set(withDelay(LAND - 60, withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) })));
    flash.set(0); flash.set(withDelay(LAND, withSequence(withTiming(1, { duration: 110 }), withTiming(0, { duration: 700, easing: Easing.out(Easing.quad) }))));
    clock.set(0); clock.set(withDelay(LAND, withTiming(1, { duration: 2300, easing: Easing.linear })));
    text.set(0); text.set(withDelay(LAND + 180, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })));
    const landed = setTimeout(hapticMedium, LAND);
    const done = setTimeout(hapticSuccess, LAND + 200);
    return () => { clearTimeout(landed); clearTimeout(done); };
  }, [play, ready, enter, hit, glint, light, flash, clock, text]);

  useEffect(() => {
    turn.set(withRepeat(withTiming(360, { duration: 32000, easing: Easing.linear }), -1));
  }, [turn]);

  useEffect(() => {
    if (userId) void getTrophyStats(userId).then(setStats).catch(() => undefined);
  }, [userId]);

  const rays = useAnimatedStyle(() => ({ opacity: light.value, transform: [{ rotate: `${turn.value}deg` }, { scale: 0.6 + light.value * 0.4 }] }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.25 + light.value * 0.6 + flash.value * 0.4, transform: [{ scale: 0.8 + light.value * 0.2 + flash.value * 0.25 }] }));
  const enterFrame = useDerivedValue(() => (enter.value >= 1 ? -1 : enter.value * (ENTER_GRID * ENTER_GRID - 1)));
  const trophy = useAnimatedStyle(() => {
    const ms = enter.value * ENTER;
    const u = Math.min(1, ms / LAND);
    const after = Math.max(0, ms - LAND) / 1000;
    // Sube desde el fondo, pasa cerca de la cámara y cae con peso.
    const up = Math.min(1, u / 0.56);
    const rise = 1 - (1 - up) ** 2;
    const fall = Math.max(0, (u - 0.56) / 0.44) ** 2;
    const press = after > 0 && ms < ENTER ? 0.075 * Math.exp(-9 * after) * Math.cos(after * 21) : 0;
    const scale = (0.06 + 1.1 * rise) * (1 - fall) + fall;
    return {
      opacity: Math.min(1, u * 9),
      transform: [{ translateY: (96 - 200 * rise) * (1 - fall) }, { scaleX: scale * (1 + press * 0.7) }, { scaleY: scale * (1 - press) }],
    };
  });
  const settled = useAnimatedStyle(() => ({ opacity: enter.value >= 1 ? 1 : 0 }));
  // El golpe mueve apenas el escenario.
  const shake = useAnimatedStyle(() => ({ transform: [{ translateY: hit.value > 0 ? 7 * Math.exp(-13 * hit.value) * Math.sin(hit.value * 46) : 0 }] }));
  const shadow = useAnimatedStyle(() => {
    const near = Math.max(0, (enter.value * ENTER / LAND - 0.56) / 0.44);
    return { opacity: Math.min(1, near * near), transform: [{ scaleX: 1.5 - 0.5 * Math.min(1, near) }] };
  });
  const words = useAnimatedStyle(() => ({ opacity: text.value, transform: [{ translateY: (1 - text.value) * 18 }] }));

  return (
    <View style={styles.backdrop}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.achievements.celebrate_again} onPress={again}>
        <Animated.View style={[styles.stage, shake]}>
        <Animated.View pointerEvents="none" style={[styles.light, rays]}>
          <Svg width="100%" height="100%" viewBox="0 0 400 400">
            <Defs>
              <RadialGradient id="trophyRay" gradientUnits="userSpaceOnUse" cx="200" cy="200" r="200">
                <Stop offset="0.2" stopColor="#E6EBEF" stopOpacity={0.1} />
                <Stop offset="0.6" stopColor={SILVER} stopOpacity={0.035} />
                <Stop offset="0.95" stopColor={SILVER} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Path d={RAYS} fill="url(#trophyRay)" />
          </Svg>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.light, halo]}>
          <Svg width="100%" height="100%" viewBox="0 0 400 400">
            <Defs>
              <RadialGradient id="trophyHalo" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#DCE3E8" stopOpacity={0.3} />
                <Stop offset="0.45" stopColor={SILVER} stopOpacity={0.16} />
                <Stop offset="1" stopColor={SILVER} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="400" height="400" fill="url(#trophyHalo)" />
          </Svg>
        </Animated.View>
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
        {[0, 0.18].map((delay) => <Ripple key={delay} hit={hit} delay={delay} />)}
        {stars.map((star, i) => <SoftStar key={i} star={star} clock={clock} />)}
        <Animated.View style={[styles.trophy, trophy]}>
          <Animated.View style={settled}><SpinningAward size={TROPHY} draggable onPress={again} glint={glint} onGlintLoad={onSheet} /></Animated.View>
          <View pointerEvents="none" style={styles.enter}><SpriteSheet source={ENTER_SHEET} size={ENTER_SIZE} grid={ENTER_GRID} frame={enterFrame} onLoad={onSheet} /></View>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, settled]}>{TWINKLES.map((star, i) => <Twinkle key={i} {...star} delay={ENTER + 500 + i * 900} />)}</Animated.View>
        </Animated.View>
      </Pressable>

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
  shadow: { position: 'absolute', bottom: 45, width: 190, height: 30 },
  twinkle: { position: 'absolute' },
  trophy: { width: TROPHY, height: TROPHY, transformOrigin: '50% 96%' },
  enter: { position: 'absolute', left: (TROPHY - ENTER_SIZE) / 2, top: (TROPHY - ENTER_SIZE) / 2 },
  star: { position: 'absolute', left: STAGE / 2, top: 96 },
  ripple: { position: 'absolute', left: (STAGE - 420) / 2, bottom: 58 - 210, width: 420, height: 420, borderRadius: 210, borderWidth: 5, borderColor: '#DCE3E8' },
  words: { alignItems: 'center', gap: spacing.xs, minHeight: 230 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs, marginTop: spacing.sm, minHeight: 36 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, height: 36, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.09)' },
  cta: { alignSelf: 'center', marginTop: spacing.md, minWidth: 180 },
});
