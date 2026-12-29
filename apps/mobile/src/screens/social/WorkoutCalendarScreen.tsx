import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { formatWorkoutDuration, monthName, workoutSeconds } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, ErrorState, IconButton, ScreenHeader } from '../../components/common';
import { formatShortDate, todayISO, toISODate, weekdayLetter } from '../../lib/dates';
import { hapticSelect } from '../../lib/haptics';
import { weekdayIndex } from '../../lib/trainingProgram';
import { supabase } from '../../lib/supabase';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import type { SocialStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<SocialStackParamList, 'WorkoutCalendar'>;
interface DayLog { id: string; date: string; workout_name: string; workout_type: string | null; elapsed_seconds: number | null; duration_seconds: number | null; duration_min: number | null }

/** Los días entrenados de cada mes. */
export function WorkoutCalendarScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n, language } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const today = todayISO();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [logs, setLogs] = useState<{ month: string; list: DayLog[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<string | null>(null);

  const [year, number] = month.split('-').map(Number) as [number, number];
  const length = new Date(year, number, 0).getDate();
  const load = useCallback(() => {
    if (!userId) return;
    let live = true;
    void supabase.from('workout_logs').select('id, date, workout_name, workout_type, elapsed_seconds, duration_seconds, duration_min').eq('user_id', userId)
      .gte('date', `${month}-01`).lte('date', `${month}-${String(length).padStart(2, '0')}`).order('date', { ascending: false })
      .then(({ data, error }) => {
        if (!live) return;
        setFailed(Boolean(error));
        if (data) setLogs({ month, list: data });
      });
    return () => { live = false; };
  }, [userId, month, length]);
  useFocusEffect(load);

  const move = (by: number) => { setDay(null); setMonth(toISODate(new Date(year, number - 1 + by, 1)).slice(0, 7)); };
  const list = logs?.month === month ? logs.list : [];
  const trained = new Set(list.map((log) => log.date));
  const blanks = weekdayIndex(`${month}-01`);
  const cells = [...Array<null>(blanks).fill(null), ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const shown = day ? list.filter((log) => log.date === day) : list;

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.social.calendar} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom }]}>
        <View style={styles.month}>
          <IconButton icon="chevron-back" onPress={() => move(-1)} accessibilityLabel={t.social.month_prev} />
          <View style={styles.grow}>
            <AppText variant="body17SemiBold" color={colors.text.primary} align="center">{monthName(number, language)} {year}</AppText>
            <AppText variant="body13" color={colors.text.tertiary} align="center">
              {list.length === 0 ? t.social.cal_none : list.length === 1 ? t.social.cal_one : i18n(t.social.cal_n, { n: list.length })}
            </AppText>
          </View>
          {month < today.slice(0, 7) ? <IconButton icon="chevron-forward" onPress={() => move(1)} accessibilityLabel={t.social.month_next} /> : <View style={styles.spacer} />}
        </View>
        <View style={styles.grid}>
          {[0, 1, 2, 3, 4, 5, 6].map(weekdayLetter).map((letter, i) => <View key={i} style={styles.cell}><AppText variant="body12" color={colors.text.tertiary}>{letter}</AppText></View>)}
          {cells.map((date, i) => (
            <View key={date ?? `b${i}`} style={styles.cell}>
              {date ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={formatShortDate(date)}
                  accessibilityState={{ selected: day === date }}
                  disabled={!trained.has(date)}
                  onPress={() => { hapticSelect(); setDay(day === date ? null : date); }}
                  style={[styles.day, trained.has(date) && styles.dayDone, date === today && !trained.has(date) && styles.dayToday, day !== null && day !== date && trained.has(date) && styles.dim]}
                >
                  <AppText variant="body14Medium" color={trained.has(date) ? colors.primary.onText : date > today ? colors.text.disabled : colors.text.secondary}>{Number(date.slice(8))}</AppText>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
        {failed ? <ErrorState message={t.social.load_error} onRetry={load} /> : shown.map((log) => (
          <Pressable key={log.id} accessibilityRole="button" onPress={() => navigation.push('SharedWorkout', { logId: log.id })} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Ionicons name={log.workout_type === 'cardio' ? 'walk-outline' : 'barbell-outline'} size={22} color={colors.text.primary} />
            <View style={styles.grow}>
              <AppText variant="body16" color={colors.text.primary} numberOfLines={1}>{log.workout_name}</AppText>
              <AppText variant="body13" color={colors.text.tertiary}>{formatShortDate(log.date)} · {formatWorkoutDuration(workoutSeconds(log))}</AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  content: { paddingHorizontal: layout.screenPadding },
  month: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  spacer: { width: layout.minHitTarget },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 },
  day: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dayDone: { backgroundColor: colors.primary.default },
  dayToday: { borderWidth: 1.5, borderColor: colors.text.primary },
  dim: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.default },
  pressed: { opacity: 0.6 },
});
