import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, useTheme } from '../../theme';
import { AppText } from '../common';
import { hapticMedium } from '../../lib/haptics';

const PARTICLE_COUNT = 12;
const HERO_SIZE = 200;

interface Particle {
  t: Animated.Value;
  angle: number;
  dist: number;
  size: number;
}

/**
 * Celebración animada al completar un entreno (estilo Duolingo): el badge
 * estalla con anillos de energía y partículas, y late con un glow continuo.
 * Tocarlo la reproduce de nuevo — está pensada para que den ganas de volver a verla.
 */
export function CompletionHero({ weeklyCount }: { weeklyCount: number }): React.JSX.Element {
  const { colors } = useTheme();

  const badgeScale = useRef(new Animated.Value(0)).current;
  const badgeRotate = useRef(new Animated.Value(0)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const ring3 = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const chip = useRef(new Animated.Value(0)).current;
  const glowLoopStarted = useRef(false);

  const particles = useMemo<Particle[]>(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        t: new Animated.Value(0),
        angle: (i / PARTICLE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.5,
        dist: 82 + Math.random() * 46,
        size: 5 + Math.random() * 6,
      })),
    []
  );

  const play = useCallback(() => {
    badgeScale.setValue(0);
    badgeRotate.setValue(0);
    chip.setValue(0);
    ring1.setValue(0);
    ring2.setValue(0);
    ring3.setValue(0);
    particles.forEach((p) => p.t.setValue(0));

    Animated.sequence([
      Animated.parallel([
        Animated.spring(badgeScale, { toValue: 1, friction: 4, tension: 90, useNativeDriver: true }),
        Animated.timing(badgeRotate, {
          toValue: 1,
          duration: 550,
          easing: Easing.out(Easing.back(1.6)),
          useNativeDriver: true,
        }),
        Animated.stagger(
          130,
          [ring1, ring2, ring3].map((r) =>
            Animated.timing(r, { toValue: 1, duration: 750, easing: Easing.out(Easing.quad), useNativeDriver: true })
          )
        ),
        Animated.stagger(
          26,
          particles.map((p) =>
            Animated.timing(p.t, { toValue: 1, duration: 680, easing: Easing.out(Easing.cubic), useNativeDriver: true })
          )
        ),
      ]),
      Animated.spring(chip, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
    ]).start();

    // Latido continuo del glow: arranca una sola vez y queda vivo.
    if (!glowLoopStarted.current) {
      glowLoopStarted.current = true;
      Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(glow, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ])
      ).start();
    }
  }, [badgeScale, badgeRotate, chip, ring1, ring2, ring3, glow, particles]);

  useEffect(() => {
    play();
  }, [play]);

  const rotate = badgeRotate.interpolate({ inputRange: [0, 1], outputRange: ['-140deg', '0deg'] });
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.95] });

  const renderRing = (v: Animated.Value) => (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          borderColor: colors.primary.default,
          opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.8, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2.2] }) }],
        },
      ]}
    />
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Repetir celebración"
      onPress={() => {
        hapticMedium();
        play();
      }}
      style={styles.container}
    >
      {/* Glow que late */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          { backgroundColor: colors.primary.muted, opacity: glowOpacity, transform: [{ scale: glowScale }] },
        ]}
      />

      {renderRing(ring1)}
      {renderRing(ring2)}
      {renderRing(ring3)}

      {/* Partículas que salen disparadas */}
      {particles.map((p, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: p.size,
            height: p.size,
            borderRadius: p.size / 2,
            backgroundColor: i % 3 === 0 ? colors.primary.light : colors.primary.default,
            opacity: p.t.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 0] }),
            transform: [
              { translateX: p.t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(p.angle) * p.dist] }) },
              { translateY: p.t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(p.angle) * p.dist] }) },
              { scale: p.t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0.4] }) },
            ],
          }}
        />
      ))}

      {/* Badge central */}
      <Animated.View
        style={[
          styles.badge,
          {
            borderColor: colors.primary.default,
            backgroundColor: colors.background,
            shadowColor: colors.primary.default,
            transform: [{ scale: badgeScale }, { rotate }],
          },
        ]}
      >
        <Ionicons name="checkmark" size={46} color={colors.primary.default} />
      </Animated.View>

      {/* Chip motivacional */}
      <Animated.View
        style={[
          styles.chip,
          {
            backgroundColor: colors.primary.default,
            opacity: chip,
            transform: [
              { scale: chip.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
              { translateY: chip.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
            ],
          },
        ]}
      >
        <Ionicons name="flame" size={14} color={colors.primary.onText} />
        <AppText variant="caps12" color={colors.primary.onText}>
          {weeklyCount}º entreno de la semana
        </AppText>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    height: HERO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  glow: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
  },
  ring: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
  },
  badge: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.55,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  chip: {
    position: 'absolute',
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
});
