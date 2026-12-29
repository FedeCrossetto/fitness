import React from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import type { SocialPerson } from '@reset-fitness/shared';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { hapticSelect } from '../../lib/haptics';
import { useFollowState, useSocialStore } from '../../stores/socialStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { AppText } from '../common';

interface FollowButtonProps {
  person: Pick<SocialPerson, 'id' | 'follow' | 'is_private' | 'follows_me' | 'name' | 'username'>;
  fullWidth?: boolean;
  onChanged?: () => void;
}

export function FollowButton({ person, fullWidth = false, onChanged }: FollowButtonProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const state = useFollowState(person);
  const setFollow = useSocialStore((s) => s.setFollow);
  const active = state !== 'none';
  const label = state === 'accepted' ? t.social.following : state === 'pending' ? t.social.requested : person.follows_me ? t.social.follow_back : t.social.follow;

  const change = (value: boolean) => {
    void setFollow(person, value).then((ok) => {
      if (ok) onChanged?.();
      else useUiStore.getState().showToast('error', t.social.action_error);
    });
  };
  const onPress = () => {
    hapticSelect();
    if (!active) { change(true); return; }
    const name = person.name || person.username;
    const pending = state === 'pending';
    Alert.alert(i18n(pending ? t.social.cancel_request_q : t.social.unfollow_q, { name }), undefined, [
      { text: t.ui.cancel, style: 'cancel' },
      { text: pending ? t.social.cancel_request : t.social.unfollow, style: 'destructive', onPress: () => change(false) },
    ]);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${person.name || person.username}`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.button, active && styles.active, fullWidth && styles.full, pressed && styles.pressed]}
    >
      <AppText variant="body14SemiBold" color={active ? colors.text.primary : colors.primary.onText} numberOfLines={1}>{label}</AppText>
    </Pressable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  button: { minHeight: 36, minWidth: 92, paddingHorizontal: spacing.md, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary.default },
  active: { backgroundColor: colors.surface.elevated },
  full: { alignSelf: 'stretch', minHeight: 44 },
  pressed: { opacity: 0.7 },
});
