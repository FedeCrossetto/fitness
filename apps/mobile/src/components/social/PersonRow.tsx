import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SocialPerson } from '@reset-fitness/shared';
import { spacing, useTheme } from '../../theme';
import { AppText, Avatar } from '../common';
import { useSocialNavigation } from '../../hooks/useSocialNavigation';
import { useHasCoach } from '../../stores/accessStore';
import { useTranslation } from '../../stores/i18nStore';
import { FollowButton } from './FollowButton';

export function useReason(): (person: SocialPerson) => string | null {
  const { t } = useTranslation();
  const hasCoach = useHasCoach();
  return (person) => (!person.reason ? null : person.reason === 'coach' && !hasCoach ? t.social.reason_coach_free : t.social[`reason_${person.reason}` as const]);
}

interface PersonRowProps {
  person: SocialPerson;
  /** Segunda línea. Si no viene, el usuario. */
  sub?: string | null;
  /** Reemplaza al botón de seguir. */
  right?: React.ReactNode;
}

export function PersonRow({ person, sub, right }: PersonRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const navigation = useSocialNavigation();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={person.name || person.username}
        onPress={() => navigation.push('UserProfile', { userId: person.id })}
        style={({ pressed }) => [styles.person, pressed && styles.pressed]}
      >
        <Avatar name={person.name || person.username} imageUrl={person.avatar_url} size={48} />
        <View style={styles.text}>
          <AppText variant="body16Medium" color={colors.text.primary} numberOfLines={1}>{person.name || person.username}</AppText>
          <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>{sub ?? `@${person.username}`}</AppText>
        </View>
      </Pressable>
      {right === undefined ? <FollowButton person={person} /> : right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  text: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
});
