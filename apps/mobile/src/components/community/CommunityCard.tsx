import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import type { Community } from '../../services/community';
import { useTranslation } from '../../stores/i18nStore';
import { AppText, Avatar } from '../common';

/** Tres caras superpuestas y cuántas personas son. */
export function CommunityFaces({ community, ring }: { community: Community; ring: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const total = community.people.length;
  return (
    <View style={styles.faces}>
      {community.people.slice(0, 3).map((person, i) => (
        <View key={person.id} style={[styles.face, { borderColor: ring, backgroundColor: ring }, i > 0 && styles.overlap]}>
          {/* Con una sola inicial: dos no entran en este tamaño. */}
          <Avatar name={(person.name ?? person.username ?? '').trim().split(' ')[0] ?? ''} imageUrl={person.avatar_url} size={24} />
        </View>
      ))}
      <AppText variant="body13" color={colors.text.secondary} style={styles.total}>{total === 1 ? t.community.person : i18n(t.community.people_n, { n: total })}</AppText>
    </View>
  );
}

/** La comunidad en el perfil, con lo que falta leer. */
export function CommunityCard({ community, onPress }: { community: Community; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const themed = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={community.unread > 0 ? `${community.name}. ${i18n(t.community.unread_n, { n: community.unread })}` : community.name}
      onPress={onPress}
      style={({ pressed }) => [themed.card, pressed && themed.pressed]}
    >
      <Avatar name={community.name} imageUrl={community.avatar_url} size={56} shape="rounded" />
      <View style={themed.text}>
        <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={2}>{community.name}</AppText>
        <CommunityFaces community={community} ring={colors.surface.base} />
      </View>
      {community.unread > 0 ? (
        <View style={themed.badge}><AppText variant="caps11" color={colors.primary.onText}>{community.unread > 99 ? '99+' : String(community.unread)}</AppText></View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderWidth: 2, borderRadius: radius.pill },
  overlap: { marginLeft: -9 },
  total: { marginLeft: spacing.xs },
});

const createStyles = (colors: Colors) => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface.base },
  pressed: { opacity: 0.7 },
  text: { flex: 1, minWidth: 0, gap: 4 },
  badge: { minWidth: 22, height: 22, borderRadius: radius.pill, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary.default },
});
