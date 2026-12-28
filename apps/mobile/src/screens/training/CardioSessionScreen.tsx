import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  CARDIO_KIND_COLOR,
  cardioKindLabel,
  cardioSessionElapsedMs,
  cardioStepElapsedMs,
  formatCardioDuration,
  formatCardioTarget,
  lapCardioSession,
  pauseCardioSession,
  previousCardioStep,
  resumeCardioSession,
  skipCardioStep,
  tickCardioSession,
  type CardioSessionState,
} from '@reset-fitness/shared';
import { AppText } from '../../components/common';
import { hapticMedium, hapticSuccess, hapticTap } from '../../lib/haptics';
import { playStepSound } from '../../lib/sounds';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import type { TrainingStackParamList } from '../../types/navigation';
import { formatClock } from '../../lib/trainingIntervals';

type Props = NativeStackScreenProps<TrainingStackParamList, 'CardioSession'>;

// Misma paleta inmersiva que el player de intervalos.
const C = { bg: '#0e0e0e', lime: '#D1FF26', surface: '#1a1a1a', text: '#ffffff', muted: 'rgba(255,255,255,0.65)', faint: 'rgba(255,255,255,0.12)' };
const UPCOMING = 4;

/** Reproductor de cardio por pasos. Los pasos por tiempo avanzan solos; los de
 * distancia o libres esperan el botón "Listo" (la app no mide distancia). */
export function CardioSessionScreen({ navigation }: Props): React.JSX.Element {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { t, i18n, language } = useTranslation();
  const session = useTrainingStore((s) => s.activeCardioSession);
  const update = useTrainingStore((s) => s.updateCardioSession);
  const discard = useTrainingStore((s) => s.discardCardioSession);
  const save = useTrainingStore((s) => s.saveCardioSession);

  const [now, setNow] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const savingRef = useRef(false);
  const lastCue = useRef('');

  const paused = session?.state.pausedAt != null;
  const finished = session?.state.finishedAt != null;

  // El avance sale de timestamps: al volver de segundo plano se pone al día solo.
  useEffect(() => {
    if (paused || finished) return;
    const step = () => {
      const current = useTrainingStore.getState().activeCardioSession;
      if (!current) return;
      const at = Date.now();
      setNow(at);
      const next = tickCardioSession(current.state, current.segments, at);
      if (next !== current.state) {
        update(next);
        hapticSuccess();
        // Si pasaron varios pasos con la app dormida, un solo aviso alcanza.
        void playStepSound('change');
        return;
      }
      const seg = current.segments[current.state.index];
      if (seg?.duration.type !== 'time') return;
      const left = Math.ceil((seg.duration.seconds * 1000 - cardioStepElapsedMs(current.state, at)) / 1000);
      const cue = `${current.state.index}:${left}`;
      if (left >= 1 && left <= 3 && seg.duration.seconds > 5 && lastCue.current !== cue) {
        lastCue.current = cue;
        hapticTap();
        void playStepSound('count');
      }
    };
    step();
    const id = setInterval(step, 250);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') step(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [paused, finished, update]);

  const finish = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    const log = await save();
    savingRef.current = false;
    setSaving(false);
    if (!log) { setSaveFailed(true); return; }
    // Primero navegar, después descartar: si no, la pantalla se vacía a mitad de camino.
    navigation.replace('SessionSummary', { logId: log.id });
    void discard();
  }, [save, discard, navigation]);

  useEffect(() => {
    if (!finished) return undefined;
    const id = setTimeout(() => void finish(), 0);
    return () => clearTimeout(id);
  }, [finished, finish]);

  if (!session) {
    return (
      <View style={[styles.screen, styles.center]}>
        <AppText variant="body16" color={C.text}>{t.training.no_active_session}</AppText>
        <Pressable accessibilityRole="button" style={styles.doneBtn} onPress={() => navigation.goBack()}>
          <AppText variant="body16SemiBold" color="#000">{t.training.go_back}</AppText>
        </Pressable>
      </View>
    );
  }

  const { state, segments, sport } = session;

  if (finished || saving || saveFailed) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Ionicons name={saveFailed ? 'cloud-offline-outline' : 'checkmark-circle'} size={64} color={C.lime} />
        <AppText variant="h1" color={C.text} align="center">{finished ? t.cardio.finished : state.workoutTitle}</AppText>
        <AppText variant="body14" color={C.muted} align="center">{saveFailed ? t.cardio.save_failed : t.cardio.saving}</AppText>
        {saveFailed ? (
          <>
            <Pressable accessibilityRole="button" style={styles.doneBtn} onPress={() => void finish()}>
              <AppText variant="body16SemiBold" color="#000">{t.cardio.retry}</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.textBtn} onPress={() => navigation.goBack()}>
              <AppText variant="body14Medium" color={C.muted}>{t.training.go_back}</AppText>
            </Pressable>
          </>
        ) : <ActivityIndicator color={C.lime} />}
      </View>
    );
  }

  const segment = segments[state.index]!;
  const upcoming = segments.slice(state.index + 1, state.index + 1 + UPCOMING);
  const color = CARDIO_KIND_COLOR[segment.kind];
  const kind = cardioKindLabel(segment.kind, sport, language);
  const target = formatCardioTarget(segment.target, language);
  const stepSeconds = Math.floor(cardioStepElapsedMs(state, now) / 1000);
  const timed = segment.duration.type === 'time';
  const remaining = segment.duration.type === 'time' ? Math.max(0, Math.ceil((segment.duration.seconds * 1000 - cardioStepElapsedMs(state, now)) / 1000)) : 0;
  const stepProgress = segment.duration.type === 'time' ? Math.min(1, cardioStepElapsedMs(state, now) / (segment.duration.seconds * 1000)) : 0;

  const go = (next: CardioSessionState) => { hapticMedium(); setNow(Date.now()); update(next); };
  const confirmEnd = () => {
    hapticTap();
    Alert.alert(t.cardio.end_title, t.cardio.end_message, [
      { text: t.cardio.keep_going, style: 'cancel' },
      { text: t.cardio.end_discard, style: 'destructive', onPress: () => { navigation.goBack(); void discard(); } },
      { text: t.cardio.end_save, onPress: () => { update(pauseCardioSession(state, Date.now())); void finish(); } },
    ]);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 10 }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.training.go_back} hitSlop={12} onPress={() => { hapticTap(); navigation.goBack(); }}>
          <Ionicons name="chevron-down" size={26} color={C.text} />
        </Pressable>
        <AppText variant="body14SemiBold" color={C.text} numberOfLines={1} align="center" style={styles.flex}>{state.workoutTitle}</AppText>
        <AppText variant="body14SemiBold" color={C.muted} style={styles.tabular}>{formatClock(Math.floor(cardioSessionElapsedMs(state, now) / 1000))}</AppText>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(state.index / segments.length) * 100}%` }]} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.stepCard, { borderColor: color }]}>
          <View style={[styles.kindChip, { backgroundColor: color }]}>
            <AppText variant="body14SemiBold" color="#fff">{kind}</AppText>
          </View>
          {segment.note ? <AppText variant="h2" color={C.text} align="center">{segment.note}</AppText> : null}
          {segment.reps.length > 0 ? (
            <View style={styles.reps}>
              {segment.reps.map((r, i) => (
                <View key={i} style={styles.repChip}>
                  <AppText variant="body13SemiBold" color={C.text}>
                    {i18n(i === segment.reps.length - 1 ? t.cardio.rep : t.cardio.round, { n: r.current, total: r.total })}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}

          {segment.duration.type === 'distance' ? (
            <AppText style={styles.distance}>{formatCardioDuration(segment.duration, language)}</AppText>
          ) : null}
          <AppText style={segment.duration.type === 'distance' ? styles.clockSmall : styles.clock}>
            {formatClock(timed ? remaining : stepSeconds)}
          </AppText>
          <AppText variant="body13" color={C.muted}>{paused ? t.cardio.paused : timed ? t.cardio.remaining : t.cardio.elapsed}</AppText>
          {timed ? (
            <View style={styles.stepTrack}><View style={[styles.stepFill, { width: `${stepProgress * 100}%`, backgroundColor: color }]} /></View>
          ) : null}
          {target ? (
            <View style={styles.target}>
              <Ionicons name="speedometer-outline" size={18} color={C.lime} />
              <AppText variant="body17SemiBold" color={C.lime}>{target}</AppText>
            </View>
          ) : null}
        </View>

        <AppText variant="body13" color={C.muted}>{i18n(t.cardio.step_of, { n: state.index + 1, total: segments.length })}</AppText>
        {upcoming.length === 0 ? (
          <AppText variant="body14SemiBold" color={C.text}>{t.cardio.last_step}</AppText>
        ) : (
          <View style={styles.nextList}>
            {upcoming.map((s, i) => (
              <View key={s.key} style={[styles.nextRow, i > 0 && styles.nextRowLater]}>
                <View style={[styles.dot, { backgroundColor: CARDIO_KIND_COLOR[s.kind] }]} />
                <AppText variant={i === 0 ? 'body16SemiBold' : 'body14'} color={C.text} numberOfLines={1} style={styles.flex}>
                  {i === 0 ? `${t.cardio.next}: ` : ''}{s.note ?? cardioKindLabel(s.kind, sport, language)}
                </AppText>
                <AppText variant="body14" color={C.muted}>{formatCardioDuration(s.duration, language)}</AppText>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {!timed ? (
        <Pressable accessibilityRole="button" style={({ pressed }) => [styles.doneBtn, styles.doneWide, pressed && { opacity: 0.8 }]} onPress={() => go(lapCardioSession(state, segments, Date.now()))}>
          <Ionicons name="checkmark" size={22} color="#000" />
          <AppText variant="body17SemiBold" color="#000">{t.cardio.done}</AppText>
        </Pressable>
      ) : null}

      <View style={styles.controls}>
        <Control icon="play-skip-back" label={t.cardio.previous} onPress={() => go(previousCardioStep(state, Date.now()))} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? t.cardio.resume_short : t.cardio.pause}
          style={({ pressed }) => [styles.pauseBtn, pressed && { opacity: 0.8 }]}
          onPress={() => go(paused ? resumeCardioSession(state, Date.now()) : pauseCardioSession(state, Date.now()))}
        >
          <Ionicons name={paused ? 'play' : 'pause'} size={28} color="#000" />
        </Pressable>
        <Control icon="play-skip-forward" label={t.cardio.skip} onPress={() => go(skipCardioStep(state, segments, Date.now()))} />
        <Control icon="stop" label={t.cardio.end} onPress={confirmEnd} />
      </View>
    </View>
  );
}

function Control({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} style={styles.control} onPress={onPress} hitSlop={6}>
      <Ionicons name={icon} size={24} color={C.text} />
      <AppText variant="body12" color={C.muted}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 12 },
  track: { height: 4, marginHorizontal: 20, borderRadius: 2, backgroundColor: C.faint, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: C.lime },
  content: { flexGrow: 1, justifyContent: 'center', gap: 14, padding: 20 },
  stepCard: { alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: 20, borderWidth: 2, paddingVertical: 22, paddingHorizontal: 16 },
  kindChip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5 },
  reps: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  repChip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: C.faint },
  clock: { color: C.text, fontSize: 68, lineHeight: 78, fontWeight: '800', fontVariant: ['tabular-nums'] },
  distance: { color: C.text, fontSize: 56, lineHeight: 64, fontWeight: '800' },
  clockSmall: { color: C.text, fontSize: 30, lineHeight: 36, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stepTrack: { alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: C.faint, overflow: 'hidden' },
  stepFill: { height: '100%' },
  target: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nextList: { gap: 10 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nextRowLater: { opacity: 0.65 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  doneBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.lime, borderRadius: 16, paddingHorizontal: 28, minHeight: 56 },
  doneWide: { marginHorizontal: 20, marginBottom: 14 },
  textBtn: { padding: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.faint },
  control: { alignItems: 'center', gap: 4, minWidth: 64, paddingVertical: 4 },
  pauseBtn: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center' },
});
