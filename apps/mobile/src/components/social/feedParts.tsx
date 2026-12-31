import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { layout, spacing, useTheme } from '../../theme';
import type { WorkoutFeed } from '../../hooks/useWorkoutFeed';
import { useTranslation } from '../../stores/i18nStore';
import { CardSkeleton, EmptyState, ErrorState } from '../common';

/** Lo que se ve cuando la lista de entrenamientos está vacía: cargando, error o sin entrenamientos. */
export function FeedEmpty({ feed, title, message, action }: { feed: WorkoutFeed; title?: string; message: string; action?: { label: string; onPress: () => void } }): React.JSX.Element {
  const { t } = useTranslation();
  if (feed.failed) return <ErrorState message={t.social.load_error} onRetry={() => void feed.refresh()} />;
  if (!feed.items) return <View style={styles.loading}><CardSkeleton /><CardSkeleton /></View>;
  return <EmptyState hideIllustration compact title={title ?? t.social.feed_empty_title} message={message} actionLabel={action?.label} onAction={action?.onPress} />;
}

export function FeedFooter({ loading }: { loading: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  return <View style={styles.footer}>{loading ? <ActivityIndicator color={colors.text.tertiary} /> : null}</View>;
}

const styles = StyleSheet.create({
  loading: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.md },
  footer: { height: 56, alignItems: 'center', justifyContent: 'center' },
});
