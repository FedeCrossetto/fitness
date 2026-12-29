import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { TrainingStackParamList } from '../../types/navigation';
import { layout, radius, spacing, typography, Colors, useThemedStyles, useTheme } from '../../theme';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { formatShortDate, formatTime, toISODate } from '../../lib/dates';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  CardSkeleton,
  Confetti,
  ErrorState,
  FadeInView,
  IconButton,
  Input,
} from '../../components/common';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useSyncStore } from '../../stores/syncStore';
import { useUiStore } from '../../stores/uiStore';
import {
  RECORD_LABELS,
  formatPace,
  formatWorkoutDuration,
  formatWorkoutVolume,
  sessionRecords,
  setMarks,
  summarizeWorkoutForFeed,
} from '@reset-fitness/shared';
import type { WorkoutLogRow } from '../../types/database';
import { CardioResultCard } from '../../components/training/CardioSteps';
import { formatKg } from '../../components/training/ExerciseProgress';
import { WorkedBodyMap } from '../../components/training/WorkedBodyMap';
import { CompletionHero } from '../../components/training/CompletionHero';
import type { BodyGender } from '../../components/progress';
import { useProgressStore } from '../../stores/progressStore';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { signedUrl, uploadPrivateImage } from '../../services/storage';
import { findNearbyGyms, hasLocationPermission, type NearbyGym } from '../../services/gyms';
import { saveWorkoutToHealth } from '../../services/health';

type Props = NativeStackScreenProps<TrainingStackParamList, 'SessionSummary'>;

const RPE_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Selector de esfuerzo estilo ecualizador: barras crecientes 1-10, tocables. */
function RpeScale({ value, onChange }: { value: number | null; onChange: (v: number) => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={rpeStyles.row}>
      {RPE_LEVELS.map((level, i) => {
        const active = value === level;
        const barH = 10 + i * 4.5;
        return (
          <Pressable
            key={level}
            accessibilityRole="button"
            accessibilityLabel={`RPE ${level}`}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(level)}
            style={rpeStyles.col}
            hitSlop={4}
          >
            <View
              style={[
                rpeStyles.bar,
                {
                  height: barH,
                  backgroundColor: active ? colors.primary.default : colors.surface.elevated,
                },
                active && {
                  shadowColor: colors.primary.default,
                  shadowOpacity: 0.6,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 0 },
                  elevation: 5,
                },
              ]}
            />
            <AppText
              variant={active ? 'caps11' : 'body12'}
              color={active ? colors.primary.default : colors.text.disabled}
            >
              {level}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const rpeStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xxs,
  },
  col: { flex: 1, alignItems: 'center', gap: spacing.xs },
  bar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
});

type GymSheetState =
  | { status: 'idle' | 'loading' }
  | { status: 'denied' }
  | { status: 'error' }
  | { status: 'ready'; gyms: NearbyGym[] };

export function SessionSummaryScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const { logId, celebrate = true } = route.params;
  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();
  const loadLogById = useTrainingStore((s) => s.loadLogById);
  const updateLogFeedback = useTrainingStore((s) => s.updateLogFeedback);
  const deleteLog = useTrainingStore((s) => s.deleteLog);
  const measurements = useProgressStore((s) => s.measurements);
  const userId = useAuthStore((s) => s.session?.user.id);

  const recentLogs = useTrainingStore((s) => s.recentLogs);
  const appleHealth = useSyncStore((s) => s.appleHealth);
  const setAppleHealth = useSyncStore((s) => s.setAppleHealth);

  const bodyGender: BodyGender =
    measurements[0]?.gender === 'female' ? 'female' : 'male';

  const [log, setLog] = useState<WorkoutLogRow | null>(null);
  const [loading, setLoading] = useState(true);

  // Campos editables estilo Hevy
  const [rpe, setRpe] = useState<number | null>(null);
  const [comments, setComments] = useState('');
  const [distance, setDistance] = useState('');
  const [workoutName, setWorkoutName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [performedAt, setPerformedAt] = useState<Date>(new Date());
  const [gymName, setGymName] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sheets / pickers
  const [datePickerMode, setDatePickerMode] = useState<'date' | 'time' | null>(null);
  const [gymSheetVisible, setGymSheetVisible] = useState(false);
  const [gymState, setGymState] = useState<GymSheetState>({ status: 'idle' });
  const [gymSearch, setGymSearch] = useState('');
  const [syncSheetVisible, setSyncSheetVisible] = useState(false);
  const scrollRef = React.useRef<ScrollView>(null);

  const load = useCallback(async () => {
    const result = await loadLogById(logId);
    setLog(result);
    if (result) {
      setRpe(result.rpe);
      setComments(result.comments ?? '');
      setDistance(result.distance ? String(result.distance).replace('.', ',') : '');
      setWorkoutName(result.workout_name);
      setPerformedAt(new Date(result.performed_at ?? result.created_at));
      setGymName(result.gym_name);
      setIsPublic(result.visibility === 'public');
      if (result.photo_url) {
        const url = await signedUrl('progress-photos', result.photo_url);
        setExistingPhotoUrl(url);
      }
    }
    setLoading(false);
  }, [logId, loadLogById]);

  useEffect(() => {
    if (celebrate) hapticSuccess();
    void load();
  }, [celebrate, load]);

  // Entrenos completados esta semana (desde el lunes), para el chip de racha.
  const weeklyCount = React.useMemo(() => {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const weekStartIso = toISODate(weekStart);
    const ids = new Set(recentLogs.filter((l) => l.date >= weekStartIso).map((l) => l.id));
    if (log) ids.add(log.id);
    return Math.max(1, ids.size);
  }, [recentLogs, log]);

  const goToProgram = useCallback(() => {
    navigation.reset({ index: 0, routes: [{ name: 'Program' }] });
  }, [navigation]);

  const pickPhoto = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: true,
    });
    if (!result.canceled && result.assets[0]) {
      hapticSelect();
      setPhotoUri(result.assets[0].uri);
    }
  }, []);

  const loadGyms = useCallback(async () => {
    setGymState({ status: 'loading' });
    const result = await findNearbyGyms();
    if (result.ok) setGymState({ status: 'ready', gyms: result.gyms });
    else setGymState({ status: result.reason === 'denied' ? 'denied' : 'error' });
  }, []);

  // Prefetch: si el permiso de ubicación ya está dado, buscamos gimnasios en
  // segundo plano al entrar — abrir la fila "Gimnasio" es instantáneo.
  useEffect(() => {
    if (!celebrate) return;
    void (async () => {
      if (await hasLocationPermission()) void loadGyms();
    })();
  }, [celebrate, loadGyms]);

  const openGymSheet = useCallback(() => {
    setGymSheetVisible(true);
    // Reusar el prefetch si ya está listo o cargando; si no, buscar ahora.
    setGymState((prev) => {
      if (prev.status === 'ready' || prev.status === 'loading') return prev;
      void loadGyms();
      return { status: 'loading' };
    });
  }, [loadGyms]);

  const onPickerChange = useCallback(
    (event: DateTimePickerEvent, selected?: Date) => {
      if (Platform.OS === 'android') {
        const mode = datePickerMode;
        setDatePickerMode(null);
        if (event.type !== 'set' || !selected) return;
        setPerformedAt(selected);
        // Android no tiene modo datetime: primero fecha, después hora.
        if (mode === 'date') setTimeout(() => setDatePickerMode('time'), 250);
      } else if (selected) {
        setPerformedAt(selected);
      }
    },
    [datePickerMode]
  );

  const isCardioLog = log?.workout_type === 'cardio';
  const parsedDistance = parseFloat(distance.replace(',', '.'));
  const distanceValue = Number.isFinite(parsedDistance) && parsedDistance > 0 ? Math.round(parsedDistance * 1000) / 1000 : null;

  /** ¿El alumno cargó algo que todavía no está en la DB? */
  const hasUnsavedChanges = useCallback((): boolean => {
    if (!log) return false;
    return (
      rpe !== log.rpe ||
      (comments.trim() || null) !== log.comments ||
      workoutName.trim() !== log.workout_name ||
      gymName !== log.gym_name ||
      (isPublic ? 'public' : 'private') !== log.visibility ||
      photoUri !== null ||
      (isCardioLog && distanceValue !== (log.distance || null)) ||
      performedAt.getTime() !== new Date(log.performed_at ?? log.created_at).getTime()
    );
  }, [log, rpe, comments, workoutName, gymName, isPublic, photoUri, performedAt, isCardioLog, distanceValue]);

  const onSave = useCallback(async () => {
    if (!log || !userId || saving) return;
    setSaving(true);
    try {
      let photoPath = log.photo_url;
      if (photoUri) {
        try {
          photoPath = await uploadPrivateImage('progress-photos', userId, photoUri, `workout-${Date.now()}`);
        } catch {
          useUiStore.getState().showToast('error', t.training.log_save_error);
          setSaving(false);
          return;
        }
      }
      const ok = await updateLogFeedback(log.id, userId, {
        rpe,
        workout_name: workoutName.trim() || log.workout_name,
        comments: comments.trim() || null,
        performed_at: performedAt.toISOString(),
        date: toISODate(performedAt),
        gym_name: gymName,
        visibility: isPublic ? 'public' : 'private',
        photo_url: photoPath,
        ...(isCardioLog ? { distance: distanceValue, distance_unit: log.distance_unit ?? 'km' } : {}),
      });
      if (!ok) {
        useUiStore.getState().showToast('error', t.training.log_save_error);
        return;
      }
      if (appleHealth && Platform.OS === 'ios') {
        const durationMs = (log.elapsed_seconds ?? (log.duration_min ?? 0) * 60) * 1000;
        void saveWorkoutToHealth({
          workoutType: log.workout_type,
          start: performedAt,
          end: new Date(performedAt.getTime() + Math.max(durationMs, 60000)),
        });
      }
      hapticSuccess();
      useUiStore.getState().showToast('success', t.training.log_saved_toast);
      goToProgram();
    } finally {
      setSaving(false);
    }
  }, [log, userId, saving, photoUri, rpe, workoutName, comments, performedAt, gymName, isPublic, appleHealth, updateLogFeedback, goToProgram, t, isCardioLog, distanceValue]);

  /** Salir del resumen sin perder lo cargado: si hay cambios, se guardan solos. */
  const exitSaving = useCallback(async () => {
    if (hasUnsavedChanges()) {
      await onSave();
      return;
    }
    goToProgram();
  }, [hasUnsavedChanges, onSave, goToProgram]);

  const onShare = useCallback(async () => {
    if (!log) return;
    const durationLabel = formatWorkoutDuration(log.duration_min, log.elapsed_seconds);
    const volumeLabel = formatWorkoutVolume(log.total_volume_kg);
    const parts = isCardioLog
      ? [durationLabel, distanceValue ? `${distance} ${log.distance_unit ?? 'km'}` : null].filter(Boolean)
      : [durationLabel, volumeLabel, `${log.completed_sets} ${t.training.sets}`].filter(Boolean);
    await Share.share({
      message: `💪 ${log.workout_name} · ${parts.join(' · ')} — METODO R3SET`,
    });
  }, [log, t, isCardioLog, distance, distanceValue]);

  const onDiscard = useCallback(() => {
    if (!log || !userId) return;
    Alert.alert(t.training.discard_workout, t.training.discard_message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: t.training.discard_workout,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const ok = await deleteLog(log.id, userId);
            useUiStore.getState().showToast(
              ok ? 'success' : 'error',
              ok ? t.training.log_discarded_toast : t.training.log_discard_error,
            );
            if (ok) goToProgram();
          })();
        },
      },
    ]);
  }, [log, userId, deleteLog, goToProgram, t]);

  const renderSettingRow = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    value: string,
    onPress: () => void,
    highlighted = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.settingRow, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={18} color={colors.text.secondary} />
      <AppText variant="body14Medium" color={colors.text.primary} style={styles.settingLabel}>
        {label}
      </AppText>
      <AppText variant="body14" color={highlighted ? colors.primary.default : colors.text.tertiary}>
        {value}
      </AppText>
      <Ionicons name="chevron-forward" size={15} color={colors.text.tertiary} />
    </Pressable>
  );

  const renderContent = () => {
    if (loading) {
      return (
        <View>
          <CardSkeleton />
          <CardSkeleton />
        </View>
      );
    }
    if (!log) {
      return (
        <ErrorState
          message={t.training.log_not_found}
          onRetry={() => {
            setLoading(true);
            void load();
          }}
        />
      );
    }

    const exerciseLines = summarizeWorkoutForFeed(log.session_detail);
    const records = (log.session_detail?.exercises ?? []).flatMap((exercise) =>
      [...sessionRecords(exercise)].flatMap(([setId, kinds]) => {
        const set = exercise.sets.find((item) => item.id === setId);
        return kinds.map((kind) => ({ key: `${setId}-${kind}`, name: exercise.exerciseName, kind, set: set! }));
      }),
    );
    const durationLabel = formatWorkoutDuration(log.duration_min, log.elapsed_seconds ?? log.duration_seconds);
    const volumeLabel = isCardioLog ? null : formatWorkoutVolume(log.total_volume_kg);
    const cardioSeconds = log.elapsed_seconds ?? log.duration_seconds ?? 0;
    const shownDistance = celebrate ? distanceValue : log.distance || null;
    const pace = isCardioLog && shownDistance && log.distance_unit !== 'mi' && cardioSeconds > 0 ? cardioSeconds / shownDistance : null;
    const cardioResult = log.session_detail?.cardio ?? null;
    const completedSets =
      log.completed_sets ?? exerciseLines.reduce((s, l) => s + l.completedSets, 0);
    // session_detail sólo existe en logs de gym (series/reps) — un log de
    // intervalos puede tener workout_type='fuerza' heredado de la rutina
    // pero no tiene ese detalle, así que no debe intentar el body map.
    const isStrength = log.workout_type === 'fuerza' && !!log.session_detail;
    const photoPreview = photoUri ?? existingPhotoUrl;
    const dateValue = `${formatShortDate(toISODate(performedAt))} · ${formatTime(performedAt.toISOString())}`;

    return (
      <View style={styles.content}>
        {/* Celebración animada (tocable para repetirla) */}
        {celebrate ? <CompletionHero weeklyCount={weeklyCount} /> : null}

        {/* Nombre del entreno: editable al tocarlo */}
        {celebrate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.training.edit_name}
            onPress={() => {
              hapticSelect();
              setEditingName(true);
            }}
            style={styles.nameRow}
          >
            {editingName ? (
              <TextInput
                value={workoutName}
                onChangeText={setWorkoutName}
                onBlur={() => setEditingName(false)}
                autoFocus
                selectTextOnFocus
                style={styles.nameInput}
                accessibilityLabel={t.training.edit_name}
              />
            ) : (
              <>
                <AppText variant="h2" color={colors.text.primary} numberOfLines={2} style={styles.nameText}>
                  {workoutName}
                </AppText>
                <Ionicons name="pencil" size={16} color={colors.text.tertiary} />
              </>
            )}
          </Pressable>
        ) : (
          <View style={styles.nameRow}>
            <AppText variant="h2" color={colors.text.primary} numberOfLines={2} style={styles.nameText}>
              {log.workout_name}
            </AppText>
            <AppText variant="body13" color={colors.text.tertiary}>
              {formatShortDate(log.date)}
            </AppText>
          </View>
        )}

        {/* Métricas compactas estilo Hevy: una sola fila */}
        <Card style={styles.statsCard}>
          <View style={styles.statCell}>
            <AppText variant="caps11" color={colors.text.tertiary}>
              {t.training.duration}
            </AppText>
            <AppText variant="metricSmall" color={colors.text.primary}>
              {durationLabel}
            </AppText>
          </View>
          {volumeLabel ? (
            <View style={styles.statCell}>
              <AppText variant="caps11" color={colors.text.tertiary}>
                {t.training.volume}
              </AppText>
              <AppText variant="metricSmall" color={colors.text.primary}>
                {volumeLabel}
              </AppText>
            </View>
          ) : null}
          {isCardioLog ? null : (
            <View style={styles.statCell}>
              <AppText variant="caps11" color={colors.text.tertiary}>
                {t.training.sets_completed}
              </AppText>
              <AppText variant="metricSmall" color={colors.text.primary}>
                {completedSets}
              </AppText>
            </View>
          )}
          {shownDistance ? (
            <View style={styles.statCell}>
              <AppText variant="caps11" color={colors.text.tertiary}>
                {t.training.distance}
              </AppText>
              <AppText variant="metricSmall" color={colors.text.primary}>
                {String(shownDistance).replace('.', ',')} {log.distance_unit ?? 'km'}
              </AppText>
            </View>
          ) : null}
          {pace ? (
            <View style={styles.statCell}>
              <AppText variant="caps11" color={colors.text.tertiary}>
                {t.cardio.pace}
              </AppText>
              <AppText variant="metricSmall" color={colors.text.primary}>
                {formatPace(pace)} /km
              </AppText>
            </View>
          ) : null}
        </Card>

        {/* La app no mide distancia: la pasa el alumno desde su reloj. */}
        {celebrate && isCardioLog ? (
          <Card>
            <Input
              label={log.distance_unit === 'mi' ? `${t.training.distance} (mi)` : t.cardio.distance_km}
              placeholder="0,0"
              keyboardType="decimal-pad"
              icon="navigate-outline"
              value={distance}
              onChangeText={setDistance}
            />
            {distanceValue ? null : (
              <AppText variant="body12" color={colors.text.tertiary} style={styles.distanceHint}>
                {t.cardio.distance_hint}
              </AppText>
            )}
          </Card>
        ) : null}

        {/* Récords batidos en esta sesión */}
        {records.length > 0 ? (
          <Card style={styles.recordsCard}>
            <View style={styles.recordsHead}>
              <Ionicons name="trophy" size={18} color="#F59E0B" />
              <AppText variant="body16SemiBold" color={colors.text.primary}>
                {records.length === 1 ? t.training.record_one : i18n(t.training.records_count, { n: records.length })}
              </AppText>
            </View>
            {records.map(({ key, name, kind, set }) => (
              <View key={key} style={styles.recordLine}>
                <View style={styles.exerciseLineName}>
                  <AppText variant="body13Medium" color={colors.text.primary}>{name}</AppText>
                  <AppText variant="body12" color={colors.text.tertiary}>{RECORD_LABELS[kind][language]}</AppText>
                </View>
                <AppText variant="body13SemiBold" color={colors.text.primary}>
                  {kind === 'oneRm' ? formatKg(setMarks(set.weightKg!, set.reps!).oneRm) : `${formatKg(set.weightKg!)} × ${set.reps}`}
                </AppText>
              </View>
            ))}
          </Card>
        ) : null}

        {/* RPE */}
        <Card style={styles.rpeCard}>
          <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.rpeTitle}>
            {t.training.rpe_label.toUpperCase()}
          </AppText>
          {celebrate ? (
            <>
              <RpeScale value={rpe} onChange={(v) => { hapticSelect(); setRpe(v); }} />
              <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.rpeHint}>
                {t.training.rpe_question}
              </AppText>
            </>
          ) : (
            <RpeScale value={log.rpe} onChange={() => {}} />
          )}
        </Card>

        {/* Foto del entreno */}
        {celebrate || photoPreview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={photoPreview ? t.training.change_photo : t.training.add_photo}
            onPress={celebrate ? () => void pickPhoto() : undefined}
            style={({ pressed }) => [
              styles.photoBox,
              { borderColor: `${colors.primary.default}44` },
              photoPreview !== null && styles.photoBoxFilled,
              celebrate && pressed && { opacity: 0.8 },
            ]}
          >
            {photoPreview ? (
              <>
                <Image source={{ uri: photoPreview }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                {celebrate ? (
                  <View style={styles.photoChangeBadge}>
                    <Ionicons name="camera-outline" size={14} color="#fff" />
                    <AppText variant="caps11" color="#fff">
                      {t.training.change_photo}
                    </AppText>
                  </View>
                ) : null}
              </>
            ) : (
              <View style={styles.photoEmpty}>
                <Ionicons name="image-outline" size={22} color={colors.text.tertiary} />
                <AppText variant="body14Medium" color={colors.text.secondary}>
                  {t.training.add_photo}
                </AppText>
              </View>
            )}
          </Pressable>
        ) : null}

        {/* Ajustes estilo Hevy: fecha, gimnasio, visibilidad, sync */}
        {celebrate ? (
          <Card style={styles.settingsCard}>
            {renderSettingRow('calendar-outline', t.training.date_time, dateValue, () => {
              hapticSelect();
              // Segundo toque sobre la fila cierra el picker.
              setDatePickerMode((m) => (m ? null : 'date'));
            })}
            {Platform.OS === 'ios' && datePickerMode ? (
              <DateTimePicker
                value={performedAt}
                mode="datetime"
                display="spinner"
                maximumDate={new Date()}
                onChange={onPickerChange}
                themeVariant="dark"
              />
            ) : null}
            <View style={styles.settingDivider} />
            {isCardioLog ? null : (
              <>
                {renderSettingRow(
                  'location-outline',
                  t.training.gym,
                  gymName ?? t.training.select_label,
                  () => {
                    hapticSelect();
                    openGymSheet();
                  },
                  gymName != null,
                )}
                <View style={styles.settingDivider} />
              </>
            )}
            <View style={styles.settingRow}>
              <Ionicons name="eye-outline" size={18} color={colors.text.secondary} />
              <AppText variant="body14Medium" color={colors.text.primary} style={styles.settingLabel}>
                {t.training.visibility}
              </AppText>
              <AppText variant="body14" color={colors.text.tertiary}>
                {isPublic ? t.training.vis_public : t.training.vis_private}
              </AppText>
              <Switch
                value={isPublic}
                onValueChange={(v) => {
                  hapticSelect();
                  setIsPublic(v);
                }}
                trackColor={{ true: colors.primary.dark, false: colors.surface.elevated }}
                thumbColor={isPublic ? colors.primary.default : colors.text.tertiary}
              />
            </View>
            <View style={styles.settingDivider} />
            {renderSettingRow(
              'sync-outline',
              t.training.sync_with,
              appleHealth && Platform.OS === 'ios' ? 'Apple Health' : t.training.select_label,
              () => {
                hapticSelect();
                setSyncSheetVisible(true);
              },
              appleHealth,
            )}
          </Card>
        ) : null}

        {cardioResult ? <CardioResultCard result={cardioResult} /> : null}

        {/* Zonas trabajadas */}
        {isStrength ? (
          <WorkedBodyMap sessionDetail={log.session_detail} gender={bodyGender} />
        ) : null}

        {/* Ejercicios */}
        {exerciseLines.length > 0 ? (
          <Card elevated style={styles.exerciseCard}>
            <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionLabel}>
              {i18n(t.training.exercises_count, { n: exerciseLines.length })}
            </AppText>
            {exerciseLines.map((line, index) => (
              <View
                key={line.name}
                style={[styles.exerciseLine, index < exerciseLines.length - 1 && styles.exerciseLineBorder]}
              >
                <AppText variant="body13Medium" color={colors.text.primary} style={styles.exerciseLineName}>
                  {line.name}
                </AppText>
                <AppText variant="body12" color={colors.text.secondary}>
                  {i18n(t.training.sets_count_line, { n: line.completedSets })}
                </AppText>
              </View>
            ))}
          </Card>
        ) : null}

        {/* Comentarios */}
        {celebrate ? (
          <View style={styles.commentsBlock}>
            <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionLabel}>
              {t.training.comments_section}
            </AppText>
            <TextInput
              value={comments}
              onChangeText={setComments}
              placeholder={t.training.comments_ph}
              placeholderTextColor={colors.text.disabled}
              multiline
              style={styles.commentsInput}
              accessibilityLabel={t.training.comments_section}
              // Al abrir el teclado, sube el contenido para dejar el campo visible.
              onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250)}
            />
          </View>
        ) : log.comments ? (
          <Card style={styles.commentsCard}>
            <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionLabel}>
              {t.training.comments}
            </AppText>
            <AppText variant="body14" color={colors.text.secondary}>
              {log.comments}
            </AppText>
          </Card>
        ) : null}

        {/* Acciones */}
        {celebrate ? (
          <View style={styles.actions}>
            <Button
              label={t.training.save_workout}
              icon="save-outline"
              loading={saving}
              onPress={() => void onSave()}
              fullWidth
            />
            <Button
              label={t.training.share_achievement}
              icon="share-social-outline"
              variant="outline"
              onPress={() => void onShare()}
              fullWidth
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.training.discard_workout}
              onPress={onDiscard}
              style={({ pressed }) => [styles.discardBtn, pressed && { opacity: 0.7 }]}
            >
              <AppText variant="body14Medium" color={colors.states.error}>
                {t.training.discard_workout}
              </AppText>
            </Pressable>
          </View>
        ) : (
          <Button
            label={t.training.go_back}
            icon="chevron-back"
            onPress={() => navigation.goBack()}
            fullWidth
            style={styles.cta}
          />
        )}
      </View>
    );
  };

  const filteredGyms =
    gymState.status === 'ready'
      ? gymState.gyms.filter((g) => g.name.toLowerCase().includes(gymSearch.trim().toLowerCase()))
      : [];

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      // iOS ya ajusta el inset del ScrollView; en Android hace falta el resize.
      behavior={Platform.OS === 'android' ? 'height' : undefined}
    >
      {celebrate ? <Confetti active /> : null}
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.sm,
          paddingBottom: scrollBottom,
          paddingHorizontal: layout.screenPadding,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // El teclado no tapa el campo de comentarios: iOS ajusta el inset solo,
        // y arrastrar la lista lo cierra sin tener que tocar afuera.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        <View style={styles.navRow}>
          <IconButton
            icon="chevron-back"
            onPress={() => (celebrate ? void exitSaving() : navigation.goBack())}
            accessibilityLabel={t.training.go_back}
          />
          <AppText variant="caps12" color={colors.text.primary} numberOfLines={1} style={styles.navTitle}>
            {celebrate ? t.training.summary_completed : t.training.summary_header}
          </AppText>
          {celebrate ? (
            <IconButton icon="close" onPress={() => void exitSaving()} accessibilityLabel={t.training.back_to_program} />
          ) : (
            <View style={styles.navSpacer} />
          )}
        </View>
        <FadeInView delay={120}>{renderContent()}</FadeInView>
      </ScrollView>

      {/* Picker de fecha/hora en Android (diálogos nativos secuenciales) */}
      {Platform.OS === 'android' && datePickerMode ? (
        <DateTimePicker
          value={performedAt}
          mode={datePickerMode}
          maximumDate={datePickerMode === 'date' ? new Date() : undefined}
          onChange={onPickerChange}
        />
      ) : null}

      {/* Selector de gimnasio por cercanía */}
      <BottomSheet visible={gymSheetVisible} onClose={() => setGymSheetVisible(false)} title={t.training.gym}>
        <Input
          icon="search-outline"
          value={gymSearch}
          onChangeText={setGymSearch}
          placeholder={t.training.gym_search_ph}
          containerStyle={styles.gymSearch}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            hapticSelect();
            setGymName(t.training.home_gym);
            setGymSheetVisible(false);
          }}
          style={({ pressed }) => [styles.gymRow, pressed && { opacity: 0.7 }]}
        >
          <View style={styles.gymIcon}>
            <Ionicons name="home-outline" size={18} color={colors.text.secondary} />
          </View>
          <View style={styles.gymInfo}>
            <AppText variant="body14SemiBold" color={colors.text.primary}>
              {t.training.home_gym}
            </AppText>
          </View>
        </Pressable>
        <ScrollView style={styles.gymList} showsVerticalScrollIndicator={false}>
          {gymState.status === 'loading' ? <CardSkeleton /> : null}
          {gymState.status === 'denied' ? (
            <View style={styles.gymMessage}>
              <AppText variant="body14" color={colors.text.secondary} align="center">
                {t.training.gym_location_needed}
              </AppText>
              <Button
                label={t.training.gym_allow_location}
                variant="outline"
                icon="location-outline"
                onPress={openGymSheet}
              />
            </View>
          ) : null}
          {gymState.status === 'error' ? (
            <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.gymMessage}>
              {t.training.gym_empty}
            </AppText>
          ) : null}
          {gymState.status === 'ready' && filteredGyms.length === 0 ? (
            <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.gymMessage}>
              {t.training.gym_empty}
            </AppText>
          ) : null}
          {filteredGyms.map((gym) => (
            <Pressable
              key={gym.id}
              accessibilityRole="button"
              accessibilityLabel={gym.name}
              onPress={() => {
                hapticSelect();
                setGymName(gym.name);
                setGymSheetVisible(false);
              }}
              style={({ pressed }) => [styles.gymRow, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.gymIcon}>
                <Ionicons name="location-outline" size={18} color={colors.text.secondary} />
              </View>
              <View style={styles.gymInfo}>
                <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={1}>
                  {gym.name}
                </AppText>
                <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1}>
                  {gym.distanceKm.toFixed(2)} km{gym.address ? ` — ${gym.address}` : ''}
                </AppText>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </BottomSheet>

      {/* Sincronización con servicios externos */}
      <BottomSheet visible={syncSheetVisible} onClose={() => setSyncSheetVisible(false)} title={t.training.sync_with}>
        <View style={styles.syncRow}>
          <Ionicons name="heart-outline" size={20} color={colors.text.secondary} />
          <View style={styles.gymInfo}>
            <AppText variant="body14SemiBold" color={colors.text.primary}>
              Apple Health
            </AppText>
            {Platform.OS !== 'ios' ? (
              <AppText variant="body12" color={colors.text.tertiary}>
                {t.training.sync_ios_only}
              </AppText>
            ) : null}
          </View>
          <Switch
            value={appleHealth && Platform.OS === 'ios'}
            disabled={Platform.OS !== 'ios'}
            onValueChange={(v) => {
              hapticSelect();
              setAppleHealth(v);
            }}
            trackColor={{ true: colors.primary.dark, false: colors.surface.elevated }}
            thumbColor={appleHealth && Platform.OS === 'ios' ? colors.primary.default : colors.text.tertiary}
          />
        </View>
      </BottomSheet>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  navSpacer: { width: layout.minHitTarget },
  content: { gap: spacing.sm },

  navTitle: { flex: 1, textAlign: 'center' },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: layout.minHitTarget,
  },
  nameText: { flex: 1, letterSpacing: -0.4 },
  nameInput: {
    flex: 1,
    color: colors.text.primary,
    fontFamily: typography.h2.fontFamily,
    fontSize: typography.h2.fontSize,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.primary.default,
    paddingVertical: spacing.xxs,
  },

  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  statCell: { flex: 1, gap: 2 },
  distanceHint: { marginTop: spacing.xs },

  recordsCard: { gap: spacing.sm },
  recordsHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  recordLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rpeCard: { gap: spacing.sm, paddingVertical: spacing.sm },
  rpeTitle: { letterSpacing: 0.4 },
  rpeHint: { marginTop: spacing.xxs },

  photoBox: {
    height: 72,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    backgroundColor: colors.surface.base,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Con foto elegida, el box crece para mostrar la preview.
  photoBoxFilled: { height: 150, borderStyle: 'solid' },
  photoEmpty: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  photoChangeBadge: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },

  settingsCard: { paddingVertical: spacing.xs },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: layout.minHitTarget,
  },
  settingLabel: { flex: 1 },
  settingDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border.subtle,
  },

  exerciseCard: {},
  exerciseLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  exerciseLineBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.subtle,
  },
  exerciseLineName: { flex: 1 },

  commentsBlock: { gap: spacing.xs },
  commentsInput: {
    minHeight: 110,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    padding: spacing.md,
    color: colors.text.primary,
    fontFamily: typography.body14.fontFamily,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  commentsCard: {},
  sectionLabel: { marginBottom: spacing.xs },

  actions: { gap: spacing.sm, marginTop: spacing.sm },
  discardBtn: {
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: layout.minHitTarget - 8,
    justifyContent: 'center',
  },
  cta: { marginTop: spacing.lg },

  gymSearch: { marginBottom: spacing.sm },
  gymList: { maxHeight: 340 },
  gymMessage: { paddingVertical: spacing.md, gap: spacing.md },
  gymRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: layout.minHitTarget,
  },
  gymIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gymInfo: { flex: 1, minWidth: 0 },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: layout.minHitTarget,
  },
});
