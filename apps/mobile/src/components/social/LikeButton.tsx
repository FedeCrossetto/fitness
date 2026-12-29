import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { hapticSelect } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { layout, useTheme } from '../../theme';
import { AppText } from '../common';

const SIZE = 24;
const HAND = 'M10.2 10.6 13 3.4c.2-.6.7-.9 1.3-.9 1.5 0 2.7 1.2 2.7 2.7V9h3.3c1.4 0 2.4 1.3 2.1 2.6l-1.7 7.3c-.3 1.2-1.3 2.1-2.6 2.1h-5.9c-.7 0-1.3-.2-1.8-.6l-.2-.2z';
const CUFF = 'M3 10.6h3.2c.6 0 1 .4 1 1V20c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1v-8.4c0-.6.4-1 1-1z';

interface LikeButtonProps { liked: boolean; count: number; onPress: () => void }

/** Pulgar que rebota con un giro corto y suelta un aro al dar me gusta. */
export function LikeButton({ liked, count, onPress }: LikeButtonProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const scale = useSharedValue(1);
  const turn = useSharedValue(0);
  const ring = useSharedValue(1);

  const press = (): void => {
    hapticSelect();
    if (liked) {
      scale.value = withSequence(withTiming(0.88, { duration: 80 }), withSpring(1));
    } else {
      // Toma impulso hacia atrás y sube.
      scale.value = withSequence(withTiming(0.78, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 260, mass: 0.6 }));
      turn.value = withSequence(withTiming(14, { duration: 90 }), withTiming(-16, { duration: 130, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 8, stiffness: 200, mass: 0.6 }));
      ring.value = 0;
      ring.value = withDelay(90, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    }
    onPress();
  };
  const hand = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }, { scale: scale.value }] }));
  const wave = useAnimatedStyle(() => ({ opacity: ring.value === 0 ? 0 : 0.55 * (1 - ring.value), transform: [{ scale: 0.5 + ring.value * 1.2 }] }));
  const color = liked ? colors.primary.text : colors.text.primary;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t.social.like} accessibilityState={{ selected: liked }} hitSlop={6} onPress={press} style={styles.button}>
      <View>
        <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: colors.primary.text }, wave]} />
        <Animated.View style={[styles.hand, hand]}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24">
            {[CUFF, HAND].map((d) => <Path key={d} d={d} fill={liked ? color : 'none'} stroke={color} strokeWidth={liked ? 0.8 : 1.7} strokeLinejoin="round" />)}
          </Svg>
        </Animated.View>
      </View>
      {count > 0 ? <AppText variant="body13Medium" color={colors.text.secondary}>{count}</AppText> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: layout.minHitTarget, minWidth: 32 },
  // Gira desde la muñeca.
  hand: { transformOrigin: 'left bottom' },
  ring: { ...StyleSheet.absoluteFill, borderRadius: SIZE / 2, borderWidth: 2 },
});
