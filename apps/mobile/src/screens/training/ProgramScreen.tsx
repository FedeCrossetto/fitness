import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { cardioSportLabel, parseCardioPlan, summarizeCardioPlan, weekdayName } from '@reset-fitness/shared';
import type { StravaActivityRow } from '@reset-fitness/shared/types/database';
import type { TrainingStackParamList } from '../../types/navigation';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { AppText, BottomSheet, Button, CardSkeleton, ErrorState, HeaderAvatar, ListRow } from '../../components/common';
import { ActiveSessionBanner } from '../../components/training/ActiveSessionBanner';
import { MyRoutines } from '../../components/training/MyRoutines';
import { StravaRecent, stravaSport } from '../../components/health/Strava';
import { useTabReselect } from '../../lib/tabReselect';
import { useStravaStore } from '../../stores/stravaStore';
import { useClientConfig } from '../../config/useClientConfig';
import {
  getCompletedThisWeek, getCurrentPhase, isCardioDay, isDayCompleted, isRestDay, isTrainableDay, todayWeekdayIndex, weekdayIndex,
} from '../../lib/trainingProgram';
import { hapticSelect } from '../../lib/haptics';
import { fetchMyPrograms, followProgram } from '../../services/explore';
import { useStartGuard } from '../../hooks/useStartGuard';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore, type PhaseWithDays } from '../../stores/trainingStore';
import { useUiStore } from '../../stores/uiStore';
import type { MyProgram } from '../../types/database';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';

type Props = NativeStackScreenProps<TrainingStackParamList, 'Program'>;
type Day = PhaseWithDays['days'][number];

export function ProgramScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const { programKey } = useClientConfig();
  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();
  const guard = useStartGuard();
  const userId = useAuthStore((s) => s.session?.user.id);

  const phases = useTrainingStore((s) => s.phases);
  const phasesLoading = useTrainingStore((s) => s.phasesLoading);
  const phasesError = useTrainingStore((s) => s.phasesError);
  const recentLogs = useTrainingStore((s) => s.recentLogs);
  const loadProgram = useTrainingStore((s) => s.loadProgram);
  const loadRecentLogs = useTrainingStore((s) => s.loadRecentLogs);
  const loadRoutines = useTrainingStore((s) => s.loadRoutines);
  const restoreActiveSession = useTrainingStore((s) => s.restoreActiveSession);
  const startEmptySession = useTrainingStore((s) => s.startEmptySession);
  const loadStrava = useStravaStore((s) => s.load);

  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [programs, setPrograms] = useState<MyProgram[]>([]);
  const [switching, setSwitching] = useState(false);
  const program = programs.find((item) => item.active);

  const refresh = useCallback(() => Promise.all([
    loadProgram(),
    fetchMyPrograms().then(setPrograms),
    restoreActiveSession(),
    ...(userId ? [loadRecentLogs(userId), loadRoutines(userId)] : []),
  ]), [loadProgram, restoreActiveSession, loadRecentLogs, loadRoutines, userId]);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const onRefresh = () => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)); };
  const scroller = useRef<ScrollView>(null);
  useTabReselect('TrainingTab', scroller, refresh);
  useEffect(() => { void loadProgram(); }, [programKey, loadProgram]);
  useEffect(() => { void loadStrava(); }, [loadStrava]);

  const completed = useMemo(() => getCompletedThisWeek(recentLogs), [recentLogs]);
  const phase = phases.find((p) => p.id === selectedPhaseId) ?? getCurrentPhase(phases, recentLogs);
  // De lunes a domingo; si el plan no usa días fijos, en el orden en que se cargaron.
  const days = useMemo(
    () => [...(phase?.days ?? [])].sort((a, b) => (a.day_of_week ?? 7) - (b.day_of_week ?? 7) || a.day_number - b.day_number),
    [phase],
  );
  // Lo que toca hoy; si el plan no usa días de la semana, el primero que falta hacer.
  const today = days.find((d) => d.day_of_week === todayWeekdayIndex())
    ?? (days.some((d) => d.day_of_week != null) ? null : days.find((d) => isTrainableDay(d) && !isDayCompleted(d, completed)) ?? null);

  const openDay = useCallback((day: Day) => {
    if (isRestDay(day) || !day.workout) return;
    // Cardio cargado sin pasos (rutinas anteriores): solo se puede registrar.
    if (isCardioDay(day) && day.workout.format !== 'cardio') {
      navigation.navigate('CardioLog', {
        durationMin: day.workout.duration_min ?? undefined,
        workout: { id: day.workout.id, title: day.workout.title },
      });
      return;
    }
    navigation.navigate('WorkoutDetail', { workoutId: day.workout.id, dayTitle: day.title });
  }, [navigation]);

  // Una actividad de Strava se registra contra la sesión de cardio de ese día.
  const registerStrava = (activity: StravaActivityRow) => {
    const weekday = weekdayIndex(activity.local_date);
    const planned = days.find(
      (d) => isCardioDay(d) && d.day_of_week === weekday && !isDayCompleted(d, completed),
    )?.workout;
    navigation.navigate('CardioLog', {
      activity: cardioSportLabel(stravaSport(activity.sport_type)),
      stravaId: activity.id,
      workout: planned ? { id: planned.id, title: planned.title } : undefined,
    });
  };

  const follow = async (item: MyProgram) => {
    setSwitching(false);
    if (item.active) return;
    if (!(await followProgram(item.id))) {
      useUiStore.getState().showToast('error', t.explore.switch_error);
      return;
    }
    setSelectedPhaseId(null);
    void refresh();
  };

  const startEmpty = () => {
    hapticSelect();
    guard(() => { startEmptySession(t.routines.empty_title); navigation.navigate('LiveSession'); });
  };

  const dayMeta = (day: Day): string => {
    const plan = day.workout?.format === 'cardio' ? parseCardioPlan(day.workout.cardio_plan) : null;
    const length = plan?.steps.length ? summarizeCardioPlan(plan, language) : day.workout?.duration_min != null ? `${day.workout.duration_min} min` : null;
    return [day.workout?.format === 'interval' ? t.training.type_interval : t.training[`type_${day.day_type}`], length].filter(Boolean).join(' · ');
  };

  const renderDay = (day: Day, index: number) => {
    const done = isDayCompleted(day, completed);
    const rest = isRestDay(day);
    const isToday = day.id === today?.id;
    const weekday = day.day_of_week != null ? weekdayName((day.day_of_week + 1) % 7, language).slice(0, 3) : String(index + 1);
    return (
      <Pressable
        key={day.id}
        accessibilityRole="button"
        accessibilityLabel={`${weekday}: ${day.workout?.title ?? day.title}${done ? `, ${t.training.completed_tag}` : ''}`}
        disabled={rest}
        onPress={() => { hapticSelect(); openDay(day); }}
        style={({ pressed }) => [styles.day, pressed && styles.pressed]}
      >
        <AppText variant="body13SemiBold" color={isToday ? colors.primary.text : colors.text.tertiary} style={styles.weekday}>{weekday}</AppText>
        <AppText variant="body16" color={rest ? colors.text.tertiary : colors.text.primary} numberOfLines={1} style={styles.grow}>
          {rest ? t.training.rest_day : day.workout?.title ?? day.title}
        </AppText>
        {done ? <Ionicons name="checkmark-circle" size={20} color={colors.primary.text} />
          : rest ? null : <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />}
      </Pressable>
    );
  };

  const renderPlan = () => {
    if (phasesLoading && phases.length === 0) return <CardSkeleton />;
    if (phasesError && phases.length === 0) return <ErrorState message={phasesError} onRetry={() => void loadProgram()} />;
    if (!phase) return null;
    const todayWorkout = today && !isRestDay(today) && !isDayCompleted(today, completed) ? today : null;
    const logOnly = todayWorkout && isCardioDay(todayWorkout) && todayWorkout.workout?.format !== 'cardio';
    return (
      <View style={styles.section}>
        <Pressable
          accessibilityRole={programs.length > 1 ? 'button' : 'text'}
          accessibilityHint={programs.length > 1 ? t.explore.switch : undefined}
          disabled={programs.length < 2}
          onPress={() => { hapticSelect(); setSwitching(true); }}
          style={({ pressed }) => [styles.program, pressed && styles.pressed]}
        >
          <View style={styles.grow}>
            <AppText variant="body17SemiBold" color={colors.text.primary}>{program?.purchased ? program.title : t.routines.plan}</AppText>
            {phases.length === 1 ? <AppText variant="body13" color={colors.text.tertiary}>{phase.name}</AppText> : null}
          </View>
          {programs.length > 1 ? <AppText variant="body14SemiBold" color={colors.primary.text}>{t.explore.change}</AppText> : null}
        </Pressable>
        {phases.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.phases}>
            {phases.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: item.id === phase.id }}
                onPress={() => { hapticSelect(); setNoteOpen(false); setSelectedPhaseId(item.id); }}
                style={[styles.phase, item.id === phase.id && styles.phaseOn]}
              >
                <AppText variant="body13SemiBold" color={item.id === phase.id ? colors.primary.onText : colors.text.primary}>{item.name}</AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {phase.description?.trim() ? (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: noteOpen }} onPress={() => { hapticSelect(); setNoteOpen(!noteOpen); }}>
            <AppText variant="body14" color={colors.text.secondary} numberOfLines={noteOpen ? undefined : 3}>{phase.description.trim()}</AppText>
          </Pressable>
        ) : null}

        {todayWorkout ? (
          <View style={styles.today}>
            <AppText variant="body13" color={colors.text.tertiary}>{t.routines.today} · {dayMeta(todayWorkout)}</AppText>
            <AppText variant="h3" color={colors.text.primary} numberOfLines={2}>{todayWorkout.workout?.title ?? todayWorkout.title}</AppText>
            <Button label={logOnly ? t.training.register_cardio : t.training.start} size="md" fullWidth onPress={() => openDay(todayWorkout)} style={styles.todayCta} />
          </View>
        ) : null}

        {days.length === 0
          ? <AppText variant="body14" color={colors.text.tertiary}>{t.training.empty_phase_days}</AppText>
          : <View>{days.map(renderDay)}</View>}
      </View>
    );
  };

  return (
    <ScrollView
      ref={scroller}
      style={styles.flex}
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: scrollBottom, paddingHorizontal: layout.screenPadding, gap: spacing.lg }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.primary.text}
          onRefresh={onRefresh}
        />
      }
    >
      <View style={styles.header}>
        <HeaderAvatar />
        <AppText variant="h1" color={colors.text.primary} style={styles.grow}>{t.training.title}</AppText>
      </View>
      <View>
        <ActiveSessionBanner />
        <Pressable accessibilityRole="button" onPress={startEmpty} style={({ pressed }) => [styles.empty, pressed && styles.pressed]}>
          <Ionicons name="add" size={22} color={colors.text.primary} />
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.routines.start_empty}</AppText>
        </Pressable>
      </View>

      {renderPlan()}
      <MyRoutines />
      <View>
        <ListRow icon="pulse-outline" label={t.training.register_cardio} onPress={() => navigation.navigate('CardioLog')} />
        <StravaRecent onRegister={registerStrava} />
      </View>

      <BottomSheet visible={switching} onClose={() => setSwitching(false)} title={t.explore.switch}>
        {programs.map((item) => (
          <ListRow key={item.id} label={item.purchased ? item.title : t.explore.coach_plan} checked={item.active} onPress={() => void follow(item)} />
        ))}
      </BottomSheet>
    </ScrollView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  empty: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, paddingHorizontal: spacing.md,
    borderRadius: radius.md, backgroundColor: colors.surface.elevated,
  },
  section: { gap: spacing.sm },
  program: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  phases: { gap: spacing.xs },
  phase: { minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.surface.elevated },
  phaseOn: { backgroundColor: colors.primary.default },
  today: { gap: spacing.xxs, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface.base, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border.default },
  todayCta: { marginTop: spacing.sm },
  day: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default,
  },
  weekday: { width: 40 },
  pressed: { opacity: 0.6 },
});
