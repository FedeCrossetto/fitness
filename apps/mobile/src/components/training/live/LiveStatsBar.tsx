import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { computeSessionVolumeKg, countCompletedSets } from '@reset-fitness/shared';
import { Colors, layout, spacing, useTheme, useThemedStyles } from '../../../theme';
import { formatDuration } from '../../../lib/dates';
import { decimal } from '../../../lib/number';
import { sessionDetailFromActive, type ActiveSession } from '../../../lib/trainingSession';
import { useTranslation } from '../../../stores/i18nStore';
import { useBodySex } from '../../../hooks/useBodySex';
import { AppText } from '../../common';
import { WorkedBodyMap } from '../WorkedBodyMap';
import { useNow } from './useNow';

/** Duración · Volumen · Series · músculos trabajados hasta ahora. */
export function LiveStatsBar({ session }: { session: ActiveSession }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const now = useNow();
  const gender = useBodySex();

  const { detail, volume, sets } = useMemo(() => {
    const current = sessionDetailFromActive(session);
    return {
      detail: current,
      volume: computeSessionVolumeKg(current),
      sets: countCompletedSets(current),
    };
  }, [session]);

  const stats = [
    {
      label: t.training.duration,
      value: formatDuration(Math.max(0, Math.floor((now - session.startedAt) / 1000))),
      color: colors.primary.text,
    },
    { label: t.training.volume, value: i18n(t.training.weight_kg, { n: decimal(volume, 0) }), color: colors.text.primary },
    { label: t.training.sets_completed, value: String(sets), color: colors.text.primary },
  ];

  return (
    <View style={styles.bar}>
      {stats.map((stat) => (
        <View key={stat.label} style={styles.stat}>
          <AppText variant="body12" color={colors.text.tertiary}>{stat.label}</AppText>
          <AppText variant="body16SemiBold" color={stat.color} style={styles.value} numberOfLines={1}>{stat.value}</AppText>
        </View>
      ))}
      <View style={styles.figure}>
        <WorkedBodyMap sessionDetail={detail} gender={gender} variant="mini" />
      </View>
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: layout.screenPadding,
      paddingVertical: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border.default,
    },
    stat: { flex: 1, gap: 2 },
    value: { fontVariant: ['tabular-nums'] },
    figure: { width: 44, height: 54 },
  });
