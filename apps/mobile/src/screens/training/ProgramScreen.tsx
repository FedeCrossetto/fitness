import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { TrainingStackParamList } from '../../types/navigation';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import {
  AppText,
  Button,
  CardSkeleton,
  EmptyState,
  ErrorState,
  HeaderAvatar,
  ProgressBar,
} from '../../components/common';
import { ActiveSessionBanner } from '../../components/training/ActiveSessionBanner';
import { ActiveIntervalSessionBanner } from '../../components/training/ActiveIntervalSessionBanner';
import { RecentWorkoutFeed } from '../../components/training/RecentWorkoutFeed';
import { useClientConfig } from '../../config/useClientConfig';
import {
  getCompletedWorkoutNames,
  getNextWorkoutDay,
  getPhaseProgress,
  isCardioDay,
  isDayCompleted,
  isRestDay,
  isTrainableDay,
} from '../../lib/trainingProgram';
import { addDays, todayISO } from '../../lib/dates';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore, type PhaseWithDays } from '../../stores/trainingStore';
import { DAY_TYPE_META } from './trainingMeta';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';

type Props = NativeStackScreenProps<TrainingStackParamList, 'Program'>;

// day_of_week: 0=Lunes .. 6=Domingo (convención de la DB)
const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Índice de hoy en la convención de la DB (0=Lunes..6=Domingo). */
function todayWeekdayIndex(): number {
  return (new Date().getDay() + 6) % 7;
}

/** Etiqueta de día: día de semana asignado, o "Día N" si no tiene uno fijo. */
function dayLabel(day: PhaseWithDays['days'][number], fallback: string): string {
  if (day.day_of_week != null && day.day_of_week >= 0 && day.day_of_week <= 6) {
    return WEEKDAYS[day.day_of_week]!;
  }
  return fallback;
}

export function ProgramScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const { programKey } = useClientConfig();

  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();

  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;

  const phases = useTrainingStore((s) => s.phases);
  const phasesLoading = useTrainingStore((s) => s.phasesLoading);
  const phasesError = useTrainingStore((s) => s.phasesError);
  const loadProgram = useTrainingStore((s) => s.loadProgram);
  const recentLogs = useTrainingStore((s) => s.recentLogs);
  const logsLoading = useTrainingStore((s) => s.logsLoading);
  const loadRecentLogs = useTrainingStore((s) => s.loadRecentLogs);
  const restoreActiveSession = useTrainingStore((s) => s.restoreActiveSession);

  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const todayYRef = useRef<number | null>(null);
  const autoScrolledRef = useRef(false);

  const refresh = useCallback(() => {
    void loadProgram();
    void restoreActiveSession();
    if (userId) void loadRecentLogs(userId);
  }, [loadProgram, restoreActiveSession, loadRecentLogs, userId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadProgram(),
        restoreActiveSession(),
        ...(userId ? [loadRecentLogs(userId)] : []),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [loadProgram, restoreActiveSession, loadRecentLogs, userId]);

  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  useEffect(() => {
    void loadProgram();
  }, [programKey, loadProgram]);

  // Solo cuentan los entrenamientos de ESTA semana (desde el lunes): el plan
  // es un ciclo semanal, un log viejo no puede dejar el día como completado.
  const completedWorkoutNames = useMemo(() => {
    const weekStart = addDays(todayISO(), -todayWeekdayIndex());
    return getCompletedWorkoutNames(recentLogs.filter((l) => l.date >= weekStart));
  }, [recentLogs]);
  const nextWorkoutDay = useMemo(
    () => getNextWorkoutDay(phases, completedWorkoutNames),
    [phases, completedWorkoutNames],
  );

  // Fase activa por defecto: la que contiene el próximo entrenamiento pendiente.
  const currentPhase = useMemo(() => {
    const byId = selectedPhaseId ? phases.find((p) => p.id === selectedPhaseId) : null;
    return byId ?? (nextWorkoutDay ? phases.find((p) => p.id === nextWorkoutDay.phase.id) : null) ?? phases[0] ?? null;
  }, [phases, selectedPhaseId, nextWorkoutDay]);

  const todayIdx = todayWeekdayIndex();

  // El "día que toca hoy": por day_of_week asignado; si la fase no usa días de
  // semana fijos, es el primer día entrenable pendiente (ej: no hizo el día 1 → toca el 1).
  const todayDayId = useMemo(() => {
    if (!currentPhase) return null;
    const byWeekday = currentPhase.days.find((d) => d.day_of_week === todayIdx);
    if (byWeekday) return byWeekday.id;
    const pending = currentPhase.days.find(
      (d) => isTrainableDay(d) && !isDayCompleted(d, completedWorkoutNames),
    );
    return pending?.id ?? null;
  }, [currentPhase, todayIdx, completedWorkoutNames]);

  // Auto-scroll al día de hoy una sola vez, cuando el layout ya lo midió.
  const maybeAutoScroll = useCallback(() => {
    if (autoScrolledRef.current || todayYRef.current === null) return;
    autoScrolledRef.current = true;
    scrollRef.current?.scrollTo({ y: Math.max(0, todayYRef.current - 96), animated: true });
  }, []);

  const openDay = useCallback((day: PhaseWithDays['days'][number]) => {
    if (isRestDay(day) || !day.workout) return;
    if (isCardioDay(day)) {
      navigation.navigate('CardioLog', {
        activity: day.workout.title,
        durationMin: day.workout.duration_min ?? undefined,
      });
      return;
    }
    navigation.navigate('WorkoutDetail', { workoutId: day.workout.id, dayTitle: day.title });
  }, [navigation]);

  const renderDayCard = (day: PhaseWithDays['days'][number]) => {
    const completed = isDayCompleted(day, completedWorkoutNames);
    const rest = isRestDay(day);
    const isToday = day.id === todayDayId;
    const meta = DAY_TYPE_META[day.day_type];
    const num = String(day.day_number).padStart(2, '0');
    const weekday = dayLabel(day, i18n(t.training.day_label, { n: day.day_number }));
    const cardio = isCardioDay(day);

    const body = (
      <View style={styles.dayCardRow}>
        {/* Bloque izquierdo: número grande + día */}
        <View
          style={[
            styles.dayNumBlock,
            completed && !isToday && { backgroundColor: colors.primary.muted },
            isToday && { backgroundColor: colors.primary.default },
          ]}
        >
          <AppText
            variant="metricMedium"
            color={
              isToday
                ? colors.primary.onText
                : completed
                  ? colors.primary.default
                  : rest
                    ? colors.text.disabled
                    : colors.text.tertiary
            }
          >
            {num}
          </AppText>
          <AppText
            variant="caps11"
            color={
              isToday
                ? colors.primary.onText
                : completed
                  ? colors.primary.default
                  : rest
                    ? colors.text.disabled
                    : colors.text.tertiary
            }
          >
            {weekday}
          </AppText>
        </View>

        {/* Contenido del día */}
        <View style={styles.dayBody}>
          <AppText
            variant="body16SemiBold"
            color={rest ? colors.text.tertiary : colors.text.primary}
            numberOfLines={2}
          >
            {day.workout ? day.workout.title : day.title}
          </AppText>
          <View style={styles.dayMetaRow}>
            <Ionicons
              name={meta.icon}
              size={13}
              color={rest ? colors.text.disabled : colors.text.tertiary}
            />
            <AppText variant="caps11" color={rest ? colors.text.disabled : colors.text.tertiary}>
              {meta.label}
            </AppText>
            {day.workout?.duration_min != null ? (
              <>
                <Ionicons name="time-outline" size={13} color={colors.text.tertiary} />
                <AppText variant="caps11" color={colors.text.tertiary}>
                  {day.workout.duration_min} min
                </AppText>
              </>
            ) : null}
          </View>

          {/* CTA solo en el día de hoy: entrar directo sin buscar */}
          {isToday && !rest && day.workout ? (
            <Button
              label={cardio ? t.training.register_cardio : t.training.start_workout}
              icon={cardio ? 'pulse-outline' : 'play'}
              onPress={() => openDay(day)}
              style={styles.todayCta}
            />
          ) : null}
        </View>

        {!rest && !isToday ? (
          <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} style={styles.dayChevron} />
        ) : null}
        {rest ? (
          <Ionicons name="moon-outline" size={16} color={colors.text.disabled} style={styles.dayChevron} />
        ) : null}
      </View>
    );

    const cardStyle = [
      styles.dayCard,
      completed && styles.dayCardDone,
      isToday && styles.dayCardToday,
      rest && styles.dayCardRest,
    ];

    const onLayout = isToday
      ? (e: { nativeEvent: { layout: { y: number } } }) => {
          todayYRef.current = e.nativeEvent.layout.y;
          maybeAutoScroll();
        }
      : undefined;

    if (rest) {
      return (
        <View key={day.id} style={cardStyle} onLayout={onLayout}>
          {body}
        </View>
      );
    }
    return (
      <Pressable
        key={day.id}
        accessibilityRole="button"
        accessibilityLabel={`${weekday} — ${day.workout?.title ?? day.title}`}
        onPress={() => openDay(day)}
        onLayout={onLayout}
        style={({ pressed }) => [...cardStyle, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    );
  };

  const renderProgram = () => {
    if (phasesLoading && phases.length === 0) {
      return (
        <View style={styles.body}>
          <CardSkeleton />
          <CardSkeleton />
        </View>
      );
    }

    if (phasesError && phases.length === 0) {
      return <ErrorState message={phasesError} onRetry={() => void loadProgram()} />;
    }

    if (phases.length === 0) {
      return (
        <EmptyState
          pillar="training"
          hideIllustration
          title={t.training.no_program}
          message={t.training.empty_program_message}
          actionLabel={t.training.register_cardio}
          onAction={() => navigation.navigate('CardioLog')}
        />
      );
    }

    if (!currentPhase) return null;
    const phaseProgress = getPhaseProgress(currentPhase, completedWorkoutNames);

    return (
      <View style={styles.body}>
        {/* Hero de la fase actual */}
        <View style={styles.phaseHero}>
          <View style={styles.phaseBadgeRow}>
            <View style={styles.phaseBadge}>
              <AppText variant="caps11" color={colors.primary.onText}>
                {t.training.program} {String(currentPhase.phase_number).padStart(2, '0')}
              </AppText>
            </View>
            <AppText variant="caps11" color={colors.text.tertiary}>
              {Math.round(phaseProgress * 100)}%
            </AppText>
          </View>
          <AppText variant="h1" color={colors.text.primary} style={styles.phaseName}>
            {currentPhase.name.toUpperCase()}
          </AppText>
          {currentPhase.description ? (
            <AppText variant="body14" color={colors.text.secondary} style={styles.phaseDesc}>
              {currentPhase.description}
            </AppText>
          ) : null}
          <ProgressBar progress={phaseProgress} height={4} style={styles.phaseProgress} />
        </View>

        {/* Selector de fase (solo si hay más de una) */}
        {phases.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.phaseTabs}>
            {phases.map((phase) => {
              const active = phase.id === currentPhase.id;
              return (
                <Pressable
                  key={phase.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSelectedPhaseId(phase.id)}
                  style={[styles.phaseTab, active && { backgroundColor: colors.surface.elevated, borderColor: colors.border.strong }]}
                >
                  <AppText variant="caps11" color={active ? colors.text.primary : colors.text.tertiary}>
                    {t.training.program} {phase.phase_number}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Cronograma semanal */}
        <AppText variant="caps12" color={colors.text.tertiary} style={styles.scheduleTitle}>
          {t.training.weekly_schedule}
        </AppText>
        {currentPhase.days.length === 0 ? (
          <AppText variant="body13" color={colors.text.tertiary}>
            {t.training.empty_phase_days}
          </AppText>
        ) : (
          currentPhase.days.map(renderDayCard)
        )}

        {/* Cardio libre fuera del plan */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.training.register_cardio}
          onPress={() => navigation.navigate('CardioLog')}
          style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
        >
          <Ionicons name="pulse-outline" size={18} color={colors.text.secondary} />
          <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.secondaryActionLabel}>
            {t.training.register_cardio}
          </AppText>
          <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} />
        </Pressable>

        <RecentWorkoutFeed logs={recentLogs} loading={logsLoading} limit={5} compact />
      </View>
    );
  };

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: scrollBottom,
        paddingHorizontal: layout.screenPadding,
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary.default} />
      }
    >
      <View style={styles.header}>
        <HeaderAvatar />
        <AppText variant="h1" color={colors.text.primary} style={styles.headerTitle}>
          {t.training.title}
        </AppText>
      </View>

      <ActiveSessionBanner />
      <ActiveIntervalSessionBanner />

      {renderProgram()}
    </ScrollView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  headerTitle: { flex: 1 },
  body: { gap: spacing.sm },

  phaseHero: { marginBottom: spacing.xs },
  phaseBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  phaseBadge: {
    backgroundColor: colors.primary.default,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  phaseName: { letterSpacing: -0.5 },
  phaseDesc: { marginTop: spacing.xs },
  phaseProgress: { marginTop: spacing.md },

  phaseTabs: { gap: spacing.xs, paddingVertical: spacing.xxs },
  phaseTab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },

  scheduleTitle: { marginTop: spacing.sm },

  dayCard: {
    backgroundColor: colors.surface.base,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    overflow: 'hidden',
  },
  dayCardToday: {
    borderColor: colors.primary.default,
  },
  // Completado: la card se "ilumina" con un glow lima en vez de un tilde (sin borde).
  dayCardDone: {
    borderColor: 'transparent',
    backgroundColor: colors.primary.muted,
    shadowColor: colors.primary.default,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  dayCardRest: { opacity: 0.65 },
  dayCardRow: { flexDirection: 'row', alignItems: 'stretch' },
  dayNumBlock: {
    width: 76,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    backgroundColor: colors.surface.elevated,
    gap: spacing.xs,
  },
  dayBody: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  dayMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  todayCta: { marginTop: spacing.sm, alignSelf: 'flex-start' },
  dayChevron: { alignSelf: 'center', marginRight: spacing.sm },

  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    marginTop: spacing.xs,
  },
  secondaryActionLabel: { flex: 1 },
  pressed: { opacity: 0.8 },
});
