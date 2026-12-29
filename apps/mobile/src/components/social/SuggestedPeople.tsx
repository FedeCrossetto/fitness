import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { SocialPerson } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar } from '../common';
import { inviteFriend } from '../../lib/share';
import { useSocialNavigation } from '../../hooks/useSocialNavigation';
import { useSocialStore } from '../../stores/socialStore';
import { useTranslation } from '../../stores/i18nStore';
import { FollowButton } from './FollowButton';
import { useReason } from './PersonRow';

/** Carrusel de sugerencias que aparece entre los entrenamientos del Inicio. */
export function SuggestedPeople({ people, onDismiss }: { people: SocialPerson[]; onDismiss: (id: string) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const navigation = useSocialNavigation();
  const username = useSocialStore((s) => s.me?.username);
  const reason = useReason();
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="body14" color={colors.text.secondary} style={styles.flex}>{t.social.suggested}</AppText>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => inviteFriend(username, t.social)}>
          <AppText variant="body14SemiBold" color={colors.primary.text}>+ {t.social.invite_friend}</AppText>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}>
        {people.map((person) => (
          <View key={person.id} style={styles.card}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t.social.dismiss}: ${person.name || person.username}`} hitSlop={10} onPress={() => onDismiss(person.id)} style={styles.close}>
              <Ionicons name="close" size={18} color={colors.text.tertiary} />
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => navigation.push('UserProfile', { userId: person.id })} style={styles.person}>
              <Avatar name={person.name || person.username} imageUrl={person.avatar_url} size={64} />
              <AppText variant="body14Medium" color={colors.text.primary} numberOfLines={1} align="center">{person.name || person.username}</AppText>
              <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1} align="center">{reason(person) ?? `@${person.username}`}</AppText>
            </Pressable>
            <FollowButton person={person} fullWidth />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  wrap: { paddingVertical: spacing.md, gap: spacing.sm, borderBottomWidth: 8, borderBottomColor: colors.surface.base },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  list: { gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  card: { width: 168, padding: spacing.sm, gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border.default },
  close: { position: 'absolute', top: spacing.xs, right: spacing.xs, zIndex: 1 },
  person: { alignItems: 'center', gap: spacing.xxs, paddingTop: spacing.xs },
});
