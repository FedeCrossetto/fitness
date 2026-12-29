import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '../../theme';
import { AppText, Button } from '../common';
import { hapticMedium, hapticSuccess } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { TrophyBadge } from './TrophyBadge';

const PARTICLE_COUNT = 14;

interface Particle {
  t: Animated.Value;
  angle: number;
  dist: number;
  size: number;
}

/**
 * Overlay global (estilo Duolingo) que festeja el "trofeo del día" apenas se
 * completan las 4 metas. Se monta una sola vez en la raíz de la app y
 * escucha `uiStore.celebrateTrophy` — cualquier pantalla puede dispararlo.
 * Tocar la insignia repite la animación, para invitar a volver a verla.
 */
export function TrophyCelebrationOverlay(): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const visible = useUiStore((s) => s.celebrateTrophy);
  const goalCount = useUiStore((s) => s.celebrateGoalCount);
  const dismiss = useUiStore((s) => s.dismissTrophyCelebration);

  const badgeScale = useRef(new Animated.Value(0)).current;
  const badgeRotate = useRef(new Animated.Value(0)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const ring3 = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(0)).current;
  const glowLoopStarted = useRef(false);
  const glowLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  const particles = useMemo<Particle[]>(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        t: new Animated.Value(0),
        angle: (i / PARTICLE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.5,
        dist: 90 + Math.random() * 50,
        size: 5 + Math.random() * 6,
      })),
    []
  );

  const play = useCallback(() => {
    badgeScale.setValue(0);
    badgeRotate.setValue(0);
    textFade.setValue(0);
    ring1.setValue(0);
    ring2.setValue(0);
    ring3.setValue(0);
    particles.forEach((p) => p.t.setValue(0));

    Animated.sequence([
      Animated.parallel([
        Animated.spring(badgeScale, { toValue: 1, friction: 4, tension: 90, useNativeDriver: true }),
        Animated.timing(badgeRotate, {
          toValue: 1,
          duration: 600,
          easing: Easing.out(Easing.back(1.7)),
          useNativeDriver: true,
        }),
        Animated.stagger(
          130,
          [ring1, ring2, ring3].map((r) =>
            Animated.timing(r, { toValue: 1, duration: 800, easing: Easing.out(Easing.quad), useNativeDriver: true })
          )
        ),
        Animated.stagger(
          24,
          particles.map((p) =>
            Animated.timing(p.t, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true })
          )
        ),
      ]),
      Animated.timing(textFade, { toValue: 1, duration: 350, useNativeDriver: true }),
    ]).start();

    if (!glowLoopStarted.current) {
      glowLoopStarted.current = true;
      glowLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(glow, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ])
      );
      glowLoopRef.current.start();
    }
  }, [badgeScale, badgeRotate, textFade, ring1, ring2, ring3, glow, particles]);

  // Un Animated.loop con useNativeDriver nunca termina solo: si no se detiene
  // explícitamente al ocultar el modal o desmontar, sigue mutando la vista
  // nativa después de que el Modal la destruye — eso puede tirar abajo la app
  // de forma nativa, sin ningún error visible en la consola de JS.
  useEffect(() => {
    if (visible) {
      hapticSuccess();
      play();
    } else {
      glowLoopStarted.current = false;
      glowLoopRef.current?.stop();
      glowLoopRef.current = null;
    }
  }, [visible, play]);

  useEffect(() => {
    return () => {
      glowLoopRef.current?.stop();
      glowLoopRef.current = null;
    };
  }, []);

  const rotate = badgeRotate.interpolate({ inputRange: [0, 1], outputRange: ['-150deg', '0deg'] });
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.95] });

  const renderRing = (v: Animated.Value) => (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          borderColor: colors.primary.default,
          opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.85, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2.4] }) }],
        },
      ]}
    />
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(6,8,4,0.92)' }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.achievements.celebrate_again}
          onPress={() => {
            hapticMedium();
            play();
          }}
          style={styles.stage}
        >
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

          <Animated.View style={{ transform: [{ scale: badgeScale }, { rotate }] }}>
            <TrophyBadge size={128} icon="trophy" />
          </Animated.View>
        </Pressable>

        <Animated.View style={{ opacity: textFade, alignItems: 'center' }}>
          <AppText variant="h1" color="#fff" align="center" style={styles.title}>
            {t.achievements.celebrate_title}
          </AppText>
          <AppText variant="body14" color="rgba(255,255,255,0.75)" align="center" style={styles.subtitle}>
            {goalCount > 1 ? i18n(t.achievements.celebrate_n, { n: goalCount }) : t.achievements.celebrate_all}
          </AppText>
          <Button label={t.achievements.celebrate_ok} onPress={dismiss} style={styles.cta} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  stage: {
    width: 260,
    height: 260,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  glow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
  },
  ring: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 2,
  },
  title: {
    letterSpacing: -0.5,
    textShadowColor: 'rgba(193,237,0,0.4)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  subtitle: { marginTop: spacing.xs },
  cta: { marginTop: spacing.lg, minWidth: 160 },
});
