import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { formatWorkoutDuration, type WeekTotals } from '@reset-fitness/shared';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Chip } from '../common';
import { formatShortDate } from '../../lib/dates';
import { needsPro } from '../../lib/freeLimits';
import { hapticSelect } from '../../lib/haptics';
import { fetchWeekly } from '../../services/social';
import { useIsFree } from '../../stores/accessStore';
import { useTranslation } from '../../stores/i18nStore';
import { kilos } from '../../lib/number';

const HEIGHT = 110;
/** Semanas. La primera es la de la versión gratis. */
const RANGES = [4, 12, 26, 52] as const;
type Metric = 'seconds' | 'volume_kg' | 'reps';

/** Barras por semana: horas, volumen o repeticiones. Tocar una muestra su valor. */
export function WeeklyChart({ userId, controls = true }: { userId: string; controls?: boolean }): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const free = useIsFree();
  const [chosen, setRange] = useState<(typeof RANGES)[number]>(12);
  const range = free ? RANGES[0] : chosen;
  const [metric, setMetric] = useState<Metric>('seconds');
  const [weeks, setWeeks] = useState<WeekTotals[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    void fetchWeekly(userId, range).then((rows) => { if (live) setWeeks(rows); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId, range]));

  if (!weeks || weeks.length === 0) return <View style={styles.empty} />;
  const max = Math.max(1, ...weeks.map((week) => week[metric]));
  const index = Math.max(0, picked ? weeks.findIndex((week) => week.week === picked) : weeks.length - 1);
  const current = weeks[index]!;
  const ago = weeks.length - 1 - index;
  const value = metric === 'seconds'
    ? formatWorkoutDuration(current.seconds)
    : metric === 'volume_kg' ? kilos(current.volume_kg) : `${current.reps} reps`;
  const text = i18n(ago === 0 ? t.social.this_week : ago === 1 ? t.social.last_week : t.social.weeks_ago, { v: value, n: ago });
  const every = Math.ceil(weeks.length / 4);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="body16SemiBold" color={colors.text.primary} style={styles.flex}>{text}</AppText>
        {controls ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => {
              hapticSelect();
              if (needsPro('charts')) return;
              setPicked(null);
              setRange(RANGES[(RANGES.indexOf(range) + 1) % RANGES.length]!);
            }}
            style={styles.range}
          >
            <AppText variant="body13Medium" color={colors.primary.text}>{t.social[`range_${range}` as const]}</AppText>
            <Ionicons name={free ? 'lock-closed' : 'chevron-expand'} size={free ? 11 : 14} color={colors.primary.text} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.bars}>
        {weeks.map((week, i) => (
          <Pressable
            key={week.week}
            accessibilityRole="button"
            accessibilityLabel={formatShortDate(week.week)}
            onPress={() => { hapticSelect(); setPicked(week.week); }}
            style={styles.barTouch}
          >
            <View style={[styles.bar, { height: Math.max(3, (week[metric] / max) * HEIGHT) }, week[metric] === 0 && styles.barEmpty, i !== index && styles.barIdle]} />
          </Pressable>
        ))}
      </View>
      <View style={styles.labels}>
        {weeks.filter((_, i) => i % every === 0).map((week) => (
          <AppText key={week.week} variant="body12" color={colors.text.tertiary} style={styles.flex}>{formatShortDate(week.week)}</AppText>
        ))}
      </View>
      {controls ? (
        <View style={styles.chips}>
          {([['seconds', t.social.duration], ['volume_kg', t.social.volume], ['reps', t.social.reps]] as const).map(([key, label]) => (
            <Chip key={key} label={label} active={metric === key} onPress={() => setMetric(key)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  empty: { height: HEIGHT },
  wrap: { gap: spacing.sm },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  range: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: HEIGHT, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  barTouch: { flex: 1, height: HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '80%', borderTopLeftRadius: radius.sm / 2, borderTopRightRadius: radius.sm / 2, backgroundColor: colors.primary.default },
  barIdle: { opacity: 0.55 },
  barEmpty: { backgroundColor: colors.border.strong },
  labels: { flexDirection: 'row' },
  chips: { flexDirection: 'row', gap: spacing.xs },
});
