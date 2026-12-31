import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from './AppText';
import { Avatar } from './Avatar';
import { useAccessStore } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { radius, useTheme } from '../../theme';

/** El naranja de la Mentoría 1-1, el mismo de su tarjeta en Planes. */
const MENTORIA = '#FF734A';
const INK = '#1A0D07';

/** Mi foto. Con Mentoría 1-1 lleva un anillo naranja y su sello; si no, el anillo de marca (si se pide). */
export function MyAvatar({ size, ring = false }: { size: number; ring?: boolean }): React.JSX.Element {
  const profile = useAuthStore((s) => s.profile);
  const mentoria = useAccessStore((s) => s.mentoria);
  const { colors } = useTheme();
  const photo = <Avatar name={profile?.full_name} imageUrl={profile?.avatar_url} size={size} />;

  if (!mentoria) return ring ? <View style={[styles.ring, { borderColor: colors.primary.default }]}>{photo}</View> : photo;
  const seal = Math.max(9, Math.round(size * 0.17));
  return (
    <View style={styles.center}>
      <LinearGradient colors={['#FFC2A6', MENTORIA, '#C23A12']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradient}>
        <View style={[styles.gap, { backgroundColor: colors.background }]}>{photo}</View>
      </LinearGradient>
      <View style={[styles.seal, { borderColor: colors.background }]}>
        <AppText style={{ fontSize: seal, lineHeight: seal + 3, fontWeight: '800' }} color={INK}>1-1</AppText>
      </View>
    </View>
  );
}

/** "Mentoría 1-1", para el perfil. No dibuja nada con otro plan. */
export function MentoriaTag(): React.JSX.Element | null {
  const mentoria = useAccessStore((s) => s.mentoria);
  const { t } = useTranslation();
  if (!mentoria) return null;
  return (
    <LinearGradient colors={['#FFA380', MENTORIA]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tag}>
      <AppText variant="body13SemiBold" color={INK}>{t.plans.mentoria_short}</AppText>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  ring: { borderRadius: radius.pill, borderWidth: 2, padding: 2 },
  gradient: { borderRadius: radius.pill, padding: 2 },
  gap: { borderRadius: radius.pill, padding: 2 },
  seal: { position: 'absolute', bottom: -5, paddingHorizontal: 5, borderRadius: radius.pill, borderWidth: 2, backgroundColor: MENTORIA },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 2, borderRadius: radius.pill, marginBottom: 2 },
});
