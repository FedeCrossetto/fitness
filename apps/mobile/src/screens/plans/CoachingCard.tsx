import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { AppText, Avatar } from '../../components/common';
import { hapticSelect } from '../../lib/haptics';
import { fetchExplore } from '../../services/explore';
import { useTranslation } from '../../stores/i18nStore';
import { Headline, plan } from './planParts';

const PHOTO = 72;

/** Invitación al coaching: la cara del coach con un latido alrededor y una luz que cruza la tarjeta. */
export function CoachingCard({ onPress }: { onPress: () => void }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [coach, setCoach] = useState<{ name: string | null; avatar_url: string | null } | null>(null);
  const [width, setWidth] = useState(0);
  const pulse = useSharedValue(0);
  const sweep = useSharedValue(0);

  useEffect(() => {
    let live = true;
    void fetchExplore().then((explore) => { if (live) setCoach(explore.coach); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1));
    sweep.set(withDelay(600, withRepeat(withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.cubic) }), -1)));
  }, [pulse, sweep]);

  const ring = useAnimatedStyle(() => ({ opacity: 0.7 * (1 - pulse.value), transform: [{ scale: 1 + 0.42 * pulse.value }] }));
  const light = useAnimatedStyle(() => ({ transform: [{ translateX: (-0.6 + 2.2 * sweep.value) * width }, { skewX: '-15deg' }] }));
  const name = coach?.name?.split(' ')[0];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.plans.coaching}
      onPress={() => { hapticSelect(); onPress(); }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={({ pressed }) => [styles.frame, pressed && styles.pressed]}
    >
      {/* El borde es este degradé, que asoma alrededor de la tarjeta. */}
      <LinearGradient colors={[plan.lime, 'rgba(193,237,0,0.15)', plan.orange]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['#1B2106', '#111111', '#22130D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
        <Animated.View pointerEvents="none" style={[styles.light, { width: width * 0.4 }, light]}>
          <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={styles.top}>
          <View style={styles.text}>
            <AppText style={styles.eyebrow} color={plan.lime}>{t.plans.coaching}</AppText>
            <Headline small first={t.plans.coaching_title} accent={t.plans.coaching_accent} />
          </View>
          <View style={styles.photo}>
            <Animated.View pointerEvents="none" style={[styles.ring, ring]} />
            <Avatar name={coach?.name ?? 'Coach'} imageUrl={coach?.avatar_url ?? null} size={PHOTO} />
          </View>
        </View>
        <View style={styles.bottom}>
          <AppText variant="body13" color={plan.soft} style={styles.text}>{name ? i18n(t.plans.coaching_sub, { name }) : t.plans.coaching_sub_any}</AppText>
          <View style={styles.arrow}><Ionicons name="arrow-forward" size={18} color={plan.background} /></View>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { padding: 1, overflow: 'hidden' },
  pressed: { opacity: 0.85 },
  card: { padding: 18, gap: 14, overflow: 'hidden' },
  light: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  text: { flex: 1, gap: 8 },
  eyebrow: { fontFamily: plan.display, fontSize: 10, lineHeight: 14, letterSpacing: 2.4, textTransform: 'uppercase' },
  photo: { width: PHOTO, height: PHOTO, marginRight: 8 },
  ring: { ...StyleSheet.absoluteFill, borderRadius: PHOTO / 2, borderWidth: 2, borderColor: plan.lime },
  arrow: { width: 38, height: 38, borderRadius: 19, backgroundColor: plan.lime, alignItems: 'center', justifyContent: 'center' },
});
