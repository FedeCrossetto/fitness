import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { exerciseVideo } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, BottomSheet, Button, EmptyState, IconButton } from '../../components/common';
import { Exercise3DView } from '../../components/training/Exercise3DView';
import { ExerciseDetail } from '../../components/training/ExerciseDetail';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { ExerciseVideo, TvButton } from '../../components/training/ExerciseVideo';
import { usePreloadExercises } from '../../hooks/usePreloadExercises';
import { hapticMedium, hapticSelect, hapticSuccess, hapticTap } from '../../lib/haptics';
import { playStepSound } from '../../lib/sounds';
import { buildIntervalTimeline, formatClock, intervalSessionDetail, type IntervalSegment } from '../../lib/trainingIntervals';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useWorkoutPrefs } from '../../stores/workoutPrefsStore';
import type { TrainingStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<TrainingStackParamList, 'IntervalSession'>;

const ROW_HEIGHT = 64;
/** Pasado este rato, "atrás" vuelve a empezar el ejercicio en vez de ir al anterior. */
const RESTART_AFTER_MS = 2_000;

export function IntervalSessionScreen({ navigation, route }: Props): React.JSX.Element {
  const { workoutId, workoutTitle } = route.params;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const workoutDetail = useTrainingStore((s) => s.workoutDetail);
  const loadWorkoutDetail = useTrainingStore((s) => s.loadWorkoutDetail);
  const logIntervalWorkout = useTrainingStore((s) => s.logIntervalWorkout);
  const activeInterval = useTrainingStore((s) => s.activeIntervalSession);
  const startIntervalSession = useTrainingStore((s) => s.startIntervalSession);
  const updateIntervalSession = useTrainingStore((s) => s.updateIntervalSession);
  const discardIntervalSession = useTrainingStore((s) => s.discardIntervalSession);
  const userId = useAuthStore((s) => s.session?.user.id);
  const keepAwake = useWorkoutPrefs((s) => s.keepAwake);
  const sound = useWorkoutPrefs((s) => s.restSound);
  const setPrefs = useWorkoutPrefs((s) => s.set);

  useEffect(() => {
    if (workoutDetail?.id !== workoutId) void loadWorkoutDetail(workoutId);
  }, [workoutId, workoutDetail?.id, loadWorkoutDetail]);

  const detail = workoutDetail?.id === workoutId ? workoutDetail : null;
  const timeline = useMemo<IntervalSegment[]>(() => (detail ? buildIntervalTimeline(detail.exercises, language) : []), [detail, language]);
  usePreloadExercises(detail?.exercises.map((item) => item.exercise_id).filter(Boolean).join(','));

  // Arranca recién con la rutina a la vista. Si venimos de minimizarla, sigue donde estaba.
  const ready = timeline.length > 0;
  useEffect(() => {
    if (ready && useTrainingStore.getState().activeIntervalSession?.workoutId !== workoutId) startIntervalSession(workoutId, workoutTitle ?? '');
  }, [ready, workoutId, workoutTitle, startIntervalSession]);

  useEffect(() => {
    if (!keepAwake || Platform.OS === 'web') return;
    void activateKeepAwakeAsync('workout').catch(() => undefined);
    return () => { void deactivateKeepAwake('workout').catch(() => undefined); };
  }, [keepAwake]);

  /** En qué momento termina cada tramo. */
  const ends = useMemo(() => {
    const list: number[] = [];
    for (const segment of timeline) list.push((list[list.length - 1] ?? 0) + segment.seconds * 1000);
    return list;
  }, [timeline]);
  const totalMs = ends[ends.length - 1] ?? 0;
  const startOf = (index: number): number => (index <= 0 ? 0 : ends[index - 1] ?? 0);

  const [preview, setPreview] = useState<IntervalSegment | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const paused = activeInterval?.paused ?? false;

  // El reloj sale de la hora de inicio guardada, no de un contador: sigue bien al minimizar o bloquear el teléfono.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (paused) return;
    const tick = () => setNowMs(Date.now());
    const id = setInterval(tick, 200);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') tick(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [paused]);

  const session = activeInterval?.workoutId === workoutId ? activeInterval : null;
  const sinceStart = !session ? 0 : session.paused ? session.pausedElapsedMs : nowMs - session.startedAt;
  const elapsedMs = Math.min(totalMs, Math.max(0, sinceStart));
  const trainedSeconds = Math.max(0, Math.round((elapsedMs - (session?.skippedMs ?? 0)) / 1000));
  const prepSeconds = session && !session.paused && sinceStart < 0 ? Math.ceil(-sinceStart / 1000) : 0;
  const passed = ends.findIndex((end) => end > elapsedMs);
  const index = passed === -1 ? timeline.length : passed;
  const finished = ready && index >= timeline.length;
  const current = timeline[index] ?? null;
  const next = timeline[index + 1] ?? null;
  const isRest = current?.kind === 'rest';
  const remaining = prepSeconds || (current ? Math.ceil((ends[index]! - elapsedMs) / 1000) : 0);
  // El video acompaña el trabajo; en el descanso no se muestra ninguno.
  const shown = isRest ? null : current;
  // Abajo va el ejercicio que sigue, no el descanso del medio: es para lo que hay que prepararse.
  const upcoming = timeline.slice(index + 1).find((segment) => segment.kind === 'exercise') ?? null;
  const upcomingLabel = next?.kind === 'rest' ? i18n(t.training.interval_up_next_rest, { n: next.seconds }) : t.training.interval_up_next;
  const exerciseCount = timeline.filter((segment) => segment.kind === 'exercise').length;
  const exerciseNumber = timeline.slice(0, index + 1).filter((segment) => segment.kind === 'exercise').length;

  // Tres, dos, uno y cambio. Solo de lo que se vio correr: al volver a la app no suena lo que ya pasó.
  const cue = useRef({ index: -1, second: 0 });
  useEffect(() => {
    if (!session || paused || !ready) return;
    const last = cue.current;
    const position = prepSeconds ? -1 : index;
    if (last.index === position && last.second === remaining) return;
    const changed = position === last.index + 1 && last.second <= 1 && last.second > 0;
    cue.current = { index: position, second: remaining };
    if (changed) {
      hapticSuccess();
      if (sound) void playStepSound('change');
    } else if (last.index === position && remaining <= 3 && remaining >= 1 && remaining === last.second - 1) {
      hapticTap();
      if (sound) void playStepSound('count');
    }
  }, [session, paused, ready, prepSeconds, index, remaining, sound]);

  const jumpTo = (targetMs: number) => {
    const target = Math.max(0, Math.min(totalMs, targetMs));
    const skippedMs = (session?.skippedMs ?? 0) + target - elapsedMs;
    updateIntervalSession(paused ? { pausedElapsedMs: target, skippedMs } : { startedAt: Date.now() - target, skippedMs });
    setNowMs(Date.now());
  };
  const goBack = () => {
    hapticMedium();
    jumpTo(startOf(elapsedMs - startOf(index) > RESTART_AFTER_MS ? index : index - 1));
  };
  const goNext = () => { hapticMedium(); jumpTo(prepSeconds ? 0 : ends[index] ?? totalMs); };
  const togglePause = () => {
    hapticSelect();
    if (paused) updateIntervalSession({ startedAt: Date.now() - (session?.pausedElapsedMs ?? 0), paused: false });
    else updateIntervalSession({ pausedElapsedMs: elapsedMs, paused: true });
    setNowMs(Date.now());
  };

  // Mientras se mira cómo se hace, el reloj espera. Al volver sigue, salvo que ya estuviera en pausa.
  const heldRef = useRef(false);
  const openPreview = (segment: IntervalSegment) => {
    if (session && !paused) {
      heldRef.current = true;
      // Sin recortar: en la cuenta de preparación todavía es negativo.
      updateIntervalSession({ pausedElapsedMs: Math.min(totalMs, Date.now() - session.startedAt), paused: true });
    }
    setPreview(segment);
  };
  const closePreview = () => {
    setPreview(null);
    if (!heldRef.current) return;
    heldRef.current = false;
    updateIntervalSession({ startedAt: Date.now() - (session?.pausedElapsedMs ?? 0), paused: false });
    setNowMs(Date.now());
  };

  // Guarda y pasa al resumen. Si falla no se pierde nada: la sesión sigue y se puede reintentar.
  // Primero se navega y después se descarta: al revés, la pantalla revive un instante en cero.
  const triedRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const save = async (upTo: number, seconds: number) => {
    if (!userId || !detail) return;
    setSaving(true);
    setSaveFailed(false);
    const log = await logIntervalWorkout(userId, {
      workoutName: detail.title,
      workoutType: detail.workout_type,
      durationSeconds: seconds,
      detail: intervalSessionDetail(detail.id, detail.exercises, timeline.slice(0, upTo)),
    });
    setSaving(false);
    if (!log) { setSaveFailed(true); return; }
    navigation.replace('SessionSummary', { logId: log.id });
    void discardIntervalSession();
  };
  useEffect(() => {
    if (!finished || triedRef.current || !userId) return;
    triedRef.current = true;
    void save(timeline.length, trainedSeconds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, userId]);

  const discard = () => { navigation.goBack(); void discardIntervalSession(); };
  const finish = () => {
    if (!timeline.slice(0, index).some((segment) => segment.kind === 'exercise')) {
      Alert.alert(t.training.nothing_done, t.training.nothing_done_msg, [
        { text: t.training.continue_workout, style: 'cancel' },
        { text: t.training.discard_workout, style: 'destructive', onPress: discard },
      ]);
      return;
    }
    Alert.alert(t.training.interval_stop_title, t.training.interval_stop_q, [
      { text: t.training.interval_keep, style: 'cancel' },
      { text: t.training.interval_finish, onPress: () => void save(index, trainedSeconds) },
      { text: t.training.discard_workout, style: 'destructive', onPress: discard },
    ]);
  };

  if (!detail || !ready) {
    return (
      <View style={[styles.screen, styles.center]}>
        {detail ? (
          <EmptyState pillar="training" hideIllustration title={detail.title} message={t.training.interval_empty} actionLabel={t.ui.back} onAction={discard} />
        ) : <ActivityIndicator color={colors.text.secondary} />}
      </View>
    );
  }

  if (finished) {
    return (
      <View style={[styles.screen, styles.center, styles.done, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Ionicons name={saveFailed ? 'cloud-offline-outline' : 'checkmark-circle'} size={56} color={colors.primary.text} />
        <AppText variant="h1" color={colors.text.primary} align="center">{t.training.interval_done}</AppText>
        <AppText variant="body16" color={colors.text.secondary} align="center">
          {saveFailed ? t.training.save_error : i18n(t.training.interval_saving, { time: formatClock(trainedSeconds) })}
        </AppText>
        {saveFailed ? (
          <View style={styles.doneActions}>
            <Button label={t.ui.retry} loading={saving} fullWidth onPress={() => void save(timeline.length, trainedSeconds)} />
            <Button label={t.training.discard_workout} variant="ghost" fullWidth onPress={discard} />
          </View>
        ) : null}
      </View>
    );
  }

  const stats = [
    { label: t.training.interval_elapsed, value: formatClock(trainedSeconds), color: colors.primary.text },
    { label: t.training.interval_left, value: formatClock(Math.ceil((totalMs - elapsedMs) / 1000)), color: colors.text.primary },
    { label: t.training.interval_count, value: `${exerciseNumber}/${exerciseCount}`, color: colors.text.primary },
  ];
  // iPhone SE y parecidos: todo entra sin que el botón pise el reloj.
  const compact = height < 720;
  const mediaHeight = Math.min(width * (9 / 16), height * (compact ? 0.26 : 0.3));
  const status = prepSeconds ? t.training.interval_ready : null;
  const context = [current?.roundLabel, isRest ? null : current?.note].filter(Boolean).join(' · ');

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.sm }]}>
      <View style={styles.topBar}>
        <IconButton icon="chevron-down" onPress={() => navigation.goBack()} accessibilityLabel={t.training.minimize} />
        <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={2} style={styles.grow}>{workoutTitle || detail.title}</AppText>
        <IconButton
          icon={sound ? 'volume-high-outline' : 'volume-mute-outline'}
          onPress={() => setPrefs({ restSound: !sound })}
          accessibilityLabel={sound ? t.training.sound_off : t.training.sound_on}
        />
        <Button label={t.training.finish_short} size="md" loading={saving} disabled={saving} onPress={finish} />
      </View>

      <View style={styles.stats}>
        {stats.map((stat) => (
          <View key={stat.label} style={styles.stat}>
            <AppText variant="body12" color={colors.text.tertiary}>{stat.label}</AppText>
            <AppText variant="body16SemiBold" color={stat.color} style={styles.tabular} numberOfLines={1}>{stat.value}</AppText>
          </View>
        ))}
      </View>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round((elapsedMs / totalMs) * 100) }}>
        <View style={[styles.trackFill, { width: `${(elapsedMs / totalMs) * 100}%` }]} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown ? `${t.training.view_exercise}: ${shown.name}` : undefined}
        disabled={!shown}
        onPress={() => { if (shown) openPreview(shown); }}
        style={[styles.media, { height: mediaHeight }]}
      >
        {shown ? <SegmentMedia key={shown.exerciseId ?? shown.key} segment={shown} playing={!paused && preview === null} /> : <Ionicons name="pause" size={44} color={colors.text.tertiary} />}
        {shown?.videoUrl && exerciseVideo(shown.videoUrl)?.kind !== 'youtube' ? <TvButton style={styles.tv} /> : null}
      </Pressable>

      <View style={styles.main}>
        <View style={styles.names}>
          {status ? <AppText variant="body16SemiBold" color={colors.primary.text} align="center">{status}</AppText> : null}
          <AppText variant="h1" color={colors.text.primary} align="center" numberOfLines={2}>
            {current?.name}
          </AppText>
          {context ? <AppText variant="body14" color={colors.text.secondary} align="center" numberOfLines={2}>{context}</AppText> : null}
        </View>
        <AppText variant="metricLarge" color={isRest || prepSeconds ? colors.primary.text : colors.text.primary} align="center" style={[styles.clock, compact && styles.clockCompact]} accessibilityLiveRegion="none">
          {remaining >= 60 ? formatClock(remaining) : remaining}
        </AppText>
        <SegmentBar
          id={`${index}:${prepSeconds > 0}:${session?.startedAt}:${session?.pausedElapsedMs}`}
          progress={current && !prepSeconds ? (elapsedMs - startOf(index)) / (current.seconds * 1000) : 0}
          remainingMs={current ? ends[index]! - elapsedMs : 0}
          running={!paused && !prepSeconds}
        />
      </View>

      <View style={styles.controls}>
        <IconButton icon="play-skip-back" size={22} onPress={goBack} accessibilityLabel={t.training.interval_prev} style={styles.side} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? t.training.interval_resume : t.training.interval_pause}
          onPress={togglePause}
          style={({ pressed }) => [styles.play, compact && styles.playCompact, pressed && styles.pressed]}
        >
          <Ionicons name={paused ? 'play' : 'pause'} size={30} color={colors.primary.onText} style={paused ? styles.playGlyph : undefined} />
        </Pressable>
        <IconButton icon="play-skip-forward" size={22} onPress={goNext} accessibilityLabel={t.training.interval_next} style={styles.side} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.training.interval_list}
        onPress={() => { hapticSelect(); setListOpen(true); }}
        style={({ pressed }) => [styles.next, pressed && styles.pressed]}
      >
        {upcoming ? <SegmentThumb segment={upcoming} /> : null}
        <View style={styles.grow}>
          <AppText variant="body12" color={colors.text.tertiary}>{upcoming ? upcomingLabel : t.training.interval_last}</AppText>
          {upcoming ? <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={1}>{upcoming.name}</AppText> : null}
        </View>
        {upcoming ? <AppText variant="body14Medium" color={colors.text.secondary} style={styles.tabular}>{upcoming.seconds} s</AppText> : null}
        <Ionicons name="chevron-up" size={18} color={colors.text.tertiary} />
      </Pressable>

      <BottomSheet visible={listOpen} onClose={() => setListOpen(false)} title={t.training.interval_list}>
        <FlatList
          data={timeline}
          keyExtractor={(segment) => segment.key}
          style={{ maxHeight: height * 0.62 }}
          initialScrollIndex={Math.max(0, index - 1)}
          getItemLayout={(_, i) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * i, index: i })}
          renderItem={({ item, index: i }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: i === index }}
              onPress={() => { hapticSelect(); jumpTo(startOf(i)); setListOpen(false); }}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <SegmentThumb segment={item} />
              <View style={styles.grow}>
                <AppText variant={i === index ? 'body16SemiBold' : 'body16'} color={i === index ? colors.primary.text : i < index ? colors.text.tertiary : colors.text.primary} numberOfLines={1}>{item.name}</AppText>
                <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>{[`${item.seconds} s`, item.roundLabel, item.note].filter(Boolean).join(' · ')}</AppText>
              </View>
              {i < index ? <Ionicons name="checkmark" size={18} color={colors.text.tertiary} /> : null}
            </Pressable>
          )}
        />
      </BottomSheet>

      <ExerciseDetail
        visible={preview !== null}
        onClose={closePreview}
        exerciseId={preview?.exerciseId ?? null}
        initialTab="how"
        fallback={preview ? { name: preview.name, image_url: preview.imageUrl } : undefined}
      />
    </View>
  );
}

/** Lo que se ve del ejercicio: el video del entrenador, el modelo 3D o su imagen. */
function SegmentMedia({ segment, playing }: { segment: IntervalSegment; playing: boolean }): React.JSX.Element {
  const [failed3d, setFailed3d] = useState(false);
  if (segment.videoUrl && exerciseVideo(segment.videoUrl)?.kind !== 'youtube') {
    return <View pointerEvents="none" style={StyleSheet.absoluteFill}><ExerciseVideo videoUrl={segment.videoUrl} poster={segment.imageUrl} playing={playing} style={StyleSheet.absoluteFill} /></View>;
  }
  if (segment.model3d && !failed3d) {
    return <Exercise3DView model={segment.model3d} controls={false} thumbnail={segment.imageUrl} style={StyleSheet.absoluteFill} onError={() => setFailed3d(true)} />;
  }
  return <ExerciseIcon imageUrl={segment.imageUrl} size={140} contentFit="contain" />;
}

function SegmentThumb({ segment }: { segment: IntervalSegment }): React.JSX.Element {
  return <ExerciseIcon icon={segment.kind === 'rest' ? 'pause' : 'barbell-outline'} imageUrl={segment.imageUrl} size={44} muted={segment.kind === 'rest'} />;
}

/** Cuánto va del ejercicio actual. Se anima sola entre un tramo y otro, sin depender del reloj de la pantalla. */
function SegmentBar({ id, progress, remainingMs, running }: { id: string; progress: number; remainingMs: number; running: boolean }): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const value = useSharedValue(progress);
  useEffect(() => {
    value.set(progress);
    if (running) value.set(withTiming(1, { duration: remainingMs, easing: Easing.linear }));
    return () => cancelAnimation(value);
    // Solo al cambiar de tramo, pausar o saltar: en el medio la lleva la animación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, running]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.min(1, Math.max(0, value.get())) * 100}%` }));
  return <View style={styles.bar}><Animated.View style={[styles.barFill, fill]} /></View>;
}

const createStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  topBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: layout.screenPadding, paddingTop: spacing.xxs, paddingBottom: spacing.sm,
  },
  stats: {
    flexDirection: 'row', paddingHorizontal: layout.screenPadding, paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.default,
  },
  stat: { flex: 1, gap: 2 },
  track: { height: 3, backgroundColor: colors.surface.elevated },
  trackFill: { height: '100%', backgroundColor: colors.primary.default },
  tv: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  media: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surface.elevated },
  main: { flex: 1, justifyContent: 'space-evenly', paddingHorizontal: layout.screenPadding, paddingVertical: spacing.sm },
  names: { gap: spacing.xxs },
  clock: { fontSize: 84, lineHeight: 92, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  clockCompact: { fontSize: 60, lineHeight: 64 },
  bar: { height: 8, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.surface.elevated },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary.default },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.sm },
  side: { width: 52, height: 52 },
  play: { width: 72, height: 72, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary.default },
  playCompact: { width: 60, height: 60 },
  playGlyph: { marginLeft: 4 },
  next: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60,
    paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.default,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: ROW_HEIGHT },
  done: { gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  doneActions: { alignSelf: 'stretch', gap: spacing.xs, marginTop: spacing.md },
});
