import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { AppText } from '../common';

interface ProfileCountersProps {
  workouts: number;
  followers: number;
  following: number;
  disabled?: boolean;
  onPress: (kind: 'followers' | 'following') => void;
}

export function ProfileCounters({ workouts, followers, following, disabled = false, onPress }: ProfileCountersProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const counter = (label: string, value: number, kind?: 'followers' | 'following') => (
    <Pressable key={label} accessibilityRole={kind ? 'button' : 'text'} accessibilityLabel={`${label}: ${value}`} disabled={!kind || disabled} hitSlop={8} onPress={() => { if (kind) onPress(kind); }} style={styles.counter}>
      <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</AppText>
      <AppText variant="body17SemiBold" color={colors.text.primary}>{value}</AppText>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {counter(t.social.workouts, workouts)}
      {counter(t.social.followers, followers, 'followers')}
      {counter(t.social.following, following, 'following')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, maxWidth: 216 },
  counter: { flexShrink: 1 },
});
