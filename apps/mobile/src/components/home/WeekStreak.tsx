import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { weekStreak } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { addDays, todayISO, weekdayLetter } from '../../lib/dates';
import { shareText } from '../../lib/share';
import { todayWeekdayIndex } from '../../lib/trainingProgram';
import { supabase } from '../../lib/supabase';
import { useTranslation } from '../../stores/i18nStore';
import { AppText } from '../common';

const FLAME = '#FC5200';

/** Semanas seguidas entrenando y los días de esta semana. */
export function WeekStreak({ userId, onPress }: { userId: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const [days, setDays] = useState<Map<string, string | null>>(new Map());
  const today = todayISO();

  useFocusEffect(useCallback(() => {
    let live = true;
    void supabase.from('workout_logs').select('date, workout_type').eq('user_id', userId).gte('date', addDays(todayISO(), -730)).order('date', { ascending: false }).limit(1000)
      .then(({ data }) => { if (live && data) setDays(new Map(data.map((log) => [log.date, log.workout_type]))); });
    return () => { live = false; };
  }, [userId]));

  const weeks = weekStreak([...days.keys()], today);
  const monday = addDays(today, -todayWeekdayIndex());
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="body17SemiBold" color={colors.text.primary} style={styles.flex}>{t.social.streak_title}</AppText>
        {weeks > 0 ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => shareText(weeks === 1 ? `${t.social.streak_title}: 1 ${t.social.week} 🔥` : i18n(t.social.streak_share, { n: weeks }))}>
            <AppText variant="body14SemiBold" color={colors.primary.text}>{t.social.share}</AppText>
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t.social.streak_title}: ${weeks} ${weeks === 1 ? t.social.week : t.social.weeks}`} onPress={onPress} style={styles.row}>
        <View style={styles.flame}>
          <Ionicons name={weeks > 0 ? 'flame' : 'flame-outline'} size={52} color={weeks > 0 ? FLAME : colors.text.tertiary} />
          {weeks > 0 ? <AppText variant="body14SemiBold" color="#fff" style={styles.count}>{weeks}</AppText> : null}
          <AppText variant="body12" color={colors.text.tertiary}>{weeks === 1 ? t.social.week : t.social.weeks}</AppText>
        </View>
        <View style={styles.week}>
          {[0, 1, 2, 3, 4, 5, 6].map(weekdayLetter).map((letter, i) => {
            const date = addDays(monday, i);
            const done = days.has(date);
            const isToday = date === today;
            return (
              <View key={date} style={styles.day}>
                <AppText variant="body12" color={isToday ? colors.text.primary : colors.text.tertiary}>{letter}</AppText>
                <View style={[styles.circle, done && styles.circleDone, isToday && !done && styles.circleToday]}>
                  {done ? (
                    <Ionicons name={days.get(date) === 'cardio' ? 'walk' : 'barbell'} size={15} color={colors.primary.onText} />
                  ) : (
                    <AppText variant="body12Medium" color={isToday ? colors.text.primary : colors.text.tertiary}>{Number(date.slice(8))}</AppText>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </Pressable>
      {weeks === 0 ? <AppText variant="body13" color={colors.text.tertiary}>{t.social.streak_start}</AppText> : null}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, gap: spacing.sm, paddingTop: spacing.xs },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flame: { width: 64, alignItems: 'center' },
  count: { position: 'absolute', top: 24 },
  week: { flex: 1, flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: spacing.xs },
  circle: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border.default },
  circleDone: { backgroundColor: colors.primary.default, borderColor: colors.primary.default },
  circleToday: { borderColor: colors.text.primary, borderWidth: 1.5 },
});
