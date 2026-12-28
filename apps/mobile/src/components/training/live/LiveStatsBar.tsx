import React, { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { collectWorkedZones, computeSessionVolumeKg, countCompletedSets } from '@reset-fitness/shared';
import { Colors, layout, spacing, useTheme, useThemedStyles } from '../../../theme';
import { bodyBaseModel } from '../../../theme/bodyZoneAssets';
import { formatDuration } from '../../../lib/dates';
import { sessionDetailFromActive, type ActiveSession } from '../../../lib/trainingSession';
import { useTranslation } from '../../../stores/i18nStore';
import { useProgressStore } from '../../../stores/progressStore';
import { AppText } from '../../common';
import { WorkedBodyMap } from '../WorkedBodyMap';
import { useNow } from './useNow';

/** Duración · Volumen · Series · músculos trabajados hasta ahora. */
export function LiveStatsBar({ session }: { session: ActiveSession }): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const now = useNow();
  const gender = useProgressStore((s) => (s.measurements[0]?.gender === 'female' ? 'female' : 'male'));

  const { detail, volume, sets, hasZones } = useMemo(() => {
    const current = sessionDetailFromActive(session);
    return {
      detail: current,
      volume: computeSessionVolumeKg(current),
      sets: countCompletedSets(current),
      hasZones: collectWorkedZones(current).length > 0,
    };
  }, [session]);

  const stats = [
    {
      label: t.training.duration,
      value: formatDuration(Math.max(0, Math.floor((now - session.startedAt) / 1000))),
      color: isDark ? colors.primary.default : colors.primary.deep,
    },
    { label: t.training.volume, value: i18n(t.training.weight_kg, { n: volume.toLocaleString('es-AR') }), color: colors.text.primary },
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
        {hasZones ? (
          <WorkedBodyMap sessionDetail={detail} gender={gender} variant="mini" />
        ) : (
          <Image source={bodyBaseModel(gender)} style={styles.baseFigure} resizeMode="contain" accessibilityIgnoresInvertColors />
        )}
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
    figure: { width: 36, height: 48 },
    baseFigure: { width: '100%', height: '100%' },
  });
