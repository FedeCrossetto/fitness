import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { TrainingStackParamList } from '../../types/navigation';
import { layout, radius, spacing, typography, Colors, useThemedStyles, useTheme } from '../../theme';
import { canAddRoutine } from '../../lib/freeLimits';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { formatShortDate, formatTime, toISODate } from '../../lib/dates';
import { decimal, decimalText, kilos } from '../../lib/number';
import {
  AppText,
  BottomSheet,
  Button,
  CardSkeleton,
  ErrorState,
  IconButton,
  Input,
  ListRow,
  NumberRow,
} from '../../components/common';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useSyncStore } from '../../stores/syncStore';
import { useUiStore } from '../../stores/uiStore';
import {
  RECORD_LABELS,
  collectWorkedZones,
  countCompletedSets,
  averagePace,
  formatWorkoutDuration,
  workoutSeconds,
  routineFromWorkout,
  sessionRecords,
  setMarks,
  matchesSearch,
} from '@reset-fitness/shared';
import type { WorkoutLogRow } from '../../types/database';
import { CardioResultCard } from '../../components/training/CardioSteps';
import { formatKg } from '../../components/training/ExerciseProgress';
import { WorkedBodyMap } from '../../components/training/WorkedBodyMap';
import { useBodySex } from '../../hooks/useBodySex';
import { pickPhoto } from '../../services/pickPhoto';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { signedUrl, uploadPrivateImage } from '../../services/storage';
import { canAskForLocation, findNearbyGyms, hasLocationPermission, type NearbyGym } from '../../services/gyms';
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
              color={active ? colors.primary.text : colors.text.disabled}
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

function GymRow({ icon, name, detail, onPress }: { icon: keyof typeof Ionicons.glyphMap; name: string; detail?: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={({ pressed }) => [styles.gymRow, pressed && styles.pressed]}>
      <View style={styles.gymIcon}>
        <Ionicons name={icon} size={18} color={colors.text.secondary} />
      </View>
      <View style={styles.gymInfo}>
        <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={1}>{name}</AppText>
        {detail ? <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1}>{detail}</AppText> : null}
      </View>
    </Pressable>
  );
}

/**
 * Lo que se guarda de un entrenamiento: al terminarlo, y con `edit` cuando
 * después se quiere corregir o borrar.
 */
export function SessionSummaryScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const { logId, edit = false } = route.params;
  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();
  const loadLogById = useTrainingStore((s) => s.loadLogById);
  const updateLogFeedback = useTrainingStore((s) => s.updateLogFeedback);
  const deleteLog = useTrainingStore((s) => s.deleteLog);
  const userId = useAuthStore((s) => s.session?.user.id);

  const appleHealth = useSyncStore((s) => s.appleHealth);
  const setAppleHealth = useSyncStore((s) => s.setAppleHealth);

  const bodyGender = useBodySex();

  const [log, setLog] = useState<WorkoutLogRow | null>(null);
  const [loading, setLoading] = useState(true);

  // Campos editables estilo Hevy
  const [rpe, setRpe] = useState<number | null>(null);
  const [comments, setComments] = useState('');
  const [distance, setDistance] = useState('');
  const [workoutName, setWorkoutName] = useState('');
  const [performedAt, setPerformedAt] = useState<Date>(new Date());
  const [gymName, setGymName] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  /** Solo si se corrigió la duración. */
  const [minutes, setMinutes] = useState<number | null>(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sheets / pickers
  const [datePickerMode, setDatePickerMode] = useState<'date' | 'time' | null>(null);
  const [gymSheetVisible, setGymSheetVisible] = useState(false);
  const [gymState, setGymState] = useState<GymSheetState>({ status: 'idle' });
  const [gymSearch, setGymSearch] = useState('');
  const [syncSheetVisible, setSyncSheetVisible] = useState(false);
  const [visibilitySheet, setVisibilitySheet] = useState(false);
  const [effortSheet, setEffortSheet] = useState(false);
  const [durationText, setDurationText] = useState<string | null>(null);
  const [touchingBody, setTouchingBody] = useState(false);

  const load = useCallback(async () => {
    const result = await loadLogById(logId);
    setLog(result);
    if (result) {
      setRpe(result.rpe);
      setComments(result.comments ?? '');
      setDistance(result.distance ? decimalText(result.distance) : '');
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
    if (!edit) hapticSuccess();
    void load();
  }, [edit, load]);

  const leave = useCallback(() => {
    if (edit) navigation.goBack();
    else navigation.reset({ index: 0, routes: [{ name: 'Program' }] });
  }, [edit, navigation]);

  const addPhoto = async () => {
    const uri = await pickPhoto(t.training.add_photo);
    if (!uri) return;
    hapticSelect();
    setPhotoUri(uri);
  };

  const loadGyms = useCallback(async () => {
    setGymState({ status: 'loading' });
    const result = await findNearbyGyms();
    if (result.ok) setGymState({ status: 'ready', gyms: result.gyms });
    else setGymState({ status: result.reason === 'denied' ? 'denied' : 'error' });
  }, []);

  // Prefetch: si el permiso de ubicación ya está dado, buscamos gimnasios en
  // segundo plano al entrar — abrir la fila "Gimnasio" es instantáneo.
  useEffect(() => {
    void (async () => {
      if (await hasLocationPermission()) void loadGyms();
    })();
  }, [loadGyms]);

  const openGymSheet = useCallback(() => {
    setGymSheetVisible(true);
    // Reusar el prefetch si ya está listo o cargando; si no, buscar ahora.
    setGymState((prev) => {
      if (prev.status === 'ready' || prev.status === 'loading') return prev;
      void loadGyms();
      return { status: 'loading' };
    });
  }, [loadGyms]);

  const typedGym = gymSearch.trim();
  const pickGym = (name: string): void => {
    hapticSelect();
    setGymName(name);
    setGymSearch('');
    setGymSheetVisible(false);
  };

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

  // Los intervalos pueden estar marcados como cardio, pero se hacen con ejercicios.
  const isCardioLog = log?.workout_type === 'cardio' && !log.session_detail?.exercises.length;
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
      minutes !== null ||
      (isCardioLog && distanceValue !== (log.distance || null)) ||
      performedAt.getTime() !== new Date(log.performed_at ?? log.created_at).getTime()
    );
  }, [log, rpe, comments, workoutName, gymName, isPublic, photoUri, minutes, performedAt, isCardioLog, distanceValue]);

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
        ...(minutes ? { duration_min: minutes, duration_seconds: minutes * 60, elapsed_seconds: minutes * 60 } : {}),
        ...(isCardioLog ? { distance: distanceValue, distance_unit: log.distance_unit ?? 'km' } : {}),
      });
      if (!ok) {
        useUiStore.getState().showToast('error', t.training.log_save_error);
        return;
      }
      if (!edit && appleHealth && Platform.OS === 'ios') {
        const durationMs = (minutes ? minutes * 60 : workoutSeconds(log)) * 1000;
        void saveWorkoutToHealth({
          workoutType: log.workout_type,
          start: performedAt,
          end: new Date(performedAt.getTime() + Math.max(durationMs, 60000)),
        });
      }
      hapticSuccess();
      useUiStore.getState().showToast('success', t.training.log_saved_toast);
      leave();
    } finally {
      setSaving(false);
    }
  }, [log, userId, saving, photoUri, minutes, rpe, workoutName, comments, performedAt, gymName, isPublic, appleHealth, updateLogFeedback, edit, leave, t, isCardioLog, distanceValue]);

  /** Salir del resumen sin perder lo cargado: si hay cambios, se guardan solos. */
  const exitSaving = useCallback(async () => {
    if (hasUnsavedChanges()) {
      await onSave();
      return;
    }
    leave();
  }, [hasUnsavedChanges, onSave, leave]);

  const discardLabel = edit ? t.training.delete_workout : t.training.discard_workout;

  const onDiscard = useCallback(() => {
    if (!log || !userId) return;
    Alert.alert(discardLabel, t.training.discard_message, [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: discardLabel,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const ok = await deleteLog(log.id, userId);
            useUiStore.getState().showToast(
              ok ? 'success' : 'error',
              ok ? t.training.log_discarded_toast : t.training.log_discard_error,
            );
            // Al editar, abajo está el entrenamiento que ya no existe: se saltea.
            if (ok && edit) navigation.pop(2);
            else if (ok) leave();
          })();
        },
      },
    ]);
  }, [log, userId, deleteLog, discardLabel, edit, leave, navigation, t]);

  const dateValue = `${formatShortDate(toISODate(performedAt))} · ${formatTime(performedAt.toISOString())}`;
  const stat = (label: string, value: string, onPress?: () => void) => (
    <Pressable
      key={label}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${label}: ${value}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.statCell, pressed && styles.pressed]}
    >
      <AppText variant="body12" color={colors.text.tertiary}>{label}</AppText>
      <AppText variant="body17Medium" color={onPress ? colors.primary.text : colors.text.primary}>{value}</AppText>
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

    const records = (log.session_detail?.exercises ?? []).flatMap((exercise) =>
      [...sessionRecords(exercise)].flatMap(([setId, kinds]) => {
        const set = exercise.sets.find((item) => item.id === setId);
        return kinds.map((kind) => ({ key: `${setId}-${kind}`, name: exercise.exerciseName, kind, set: set! }));
      }),
    );
    const copy = routineFromWorkout(log.session_detail?.exercises ?? []);
    const seconds = minutes ? minutes * 60 : workoutSeconds(log);
    const pace = isCardioLog ? averagePace(seconds, distanceValue, log.distance_unit, log.cardio_activity, language) : null;
    const cardioResult = log.session_detail?.cardio ?? null;
    const completedSets = log.completed_sets ?? (log.session_detail ? countCompletedSets(log.session_detail) : 0);
    const photoPreview = photoUri ?? existingPhotoUrl;

    return (
      <View style={styles.content}>
        <View style={styles.nameRow}>
          <TextInput
            value={workoutName}
            onChangeText={setWorkoutName}
            placeholder={log.workout_name}
            placeholderTextColor={colors.text.disabled}
            returnKeyType="done"
            style={styles.nameInput}
            accessibilityLabel={t.training.edit_name}
          />
          {workoutName ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t.training.clear} hitSlop={12} onPress={() => setWorkoutName('')}>
              <Ionicons name="close-circle" size={22} color={colors.text.tertiary} />
            </Pressable>
          ) : null}
        </View>
        <TextInput
          value={comments}
          onChangeText={setComments}
          placeholder={t.training.save_ph}
          placeholderTextColor={colors.text.disabled}
          multiline
          style={styles.commentsInput}
          accessibilityLabel={t.training.comments_section}
        />

        <View style={styles.statsRow}>
          {/* Se puede corregir: es común olvidarse de terminar el entrenamiento a tiempo. El cardio guiado ya viene medido. */}
          {stat(t.training.duration, formatWorkoutDuration(seconds), cardioResult ? undefined : () => setDurationText(String(Math.max(1, Math.round(seconds / 60)))))}
          {log.total_volume_kg ? stat(t.training.volume, kilos(log.total_volume_kg)) : null}
          {isCardioLog ? null : stat(t.social.sets, String(completedSets))}
          {distanceValue ? stat(t.training.distance, `${decimal(distanceValue, 3)} ${log.distance_unit ?? 'km'}`) : null}
          {pace ? stat(t.cardio.pace, pace) : null}
        </View>

        {/* La app no mide distancia: la pasa el alumno desde su reloj. */}
        {isCardioLog ? (
          <View style={styles.section}>
            <NumberRow label={t.training.distance} unit={log.distance_unit ?? 'km'} value={distance} onChangeText={setDistance} />
            {distanceValue ? null : (
              <AppText variant="body12" color={colors.text.tertiary} style={styles.distanceHint}>{t.cardio.distance_hint}</AppText>
            )}
          </View>
        ) : null}

        {cardioResult ? <View style={styles.section}><CardioResultCard result={cardioResult} /></View> : null}

        {/* El cuerpo con los músculos trabajados. Los intervalos y el cardio no guardan series por ejercicio. */}
        {log.session_detail && collectWorkedZones(log.session_detail).length > 0 ? (
          <View style={styles.section}>
            <WorkedBodyMap sessionDetail={log.session_detail} gender={bodyGender} variant="plain" onTouch={setTouchingBody} />
          </View>
        ) : null}

        {records.length > 0 ? (
          <View style={[styles.section, styles.records]}>
            <View style={styles.recordsHead}>
              <Ionicons name="trophy" size={16} color="#F5B301" />
              <AppText variant="body14SemiBold" color={colors.text.primary}>
                {records.length === 1 ? t.training.record_one : i18n(t.training.records_count, { n: records.length })}
              </AppText>
            </View>
            {records.map(({ key, name, kind, set }) => (
              <View key={key} style={styles.line}>
                <AppText variant="body13" color={colors.text.secondary} style={styles.lineName}>{name} · {RECORD_LABELS[kind][language]}</AppText>
                <AppText variant="body13SemiBold" color={colors.text.primary}>
                  {kind === 'oneRm' ? formatKg(setMarks(set.weightKg!, set.reps!).oneRm) : `${formatKg(set.weightKg!)} × ${set.reps}`}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={photoPreview ? t.training.change_photo : t.training.add_photo}
            onPress={() => void addPhoto()}
            style={({ pressed }) => [styles.photoBox, photoPreview !== null && styles.photoBoxFilled, pressed && styles.pressed]}
          >
            {photoPreview ? (
              <Image source={{ uri: photoPreview }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
            ) : (
              <>
                <Ionicons name="image-outline" size={24} color={colors.text.primary} />
                <AppText variant="body16" color={colors.text.primary}>{t.training.add_photo}</AppText>
              </>
            )}
          </Pressable>
        </View>

        <View>
          <ListRow
            icon="calendar-outline"
            label={t.training.date_time}
            value={dateValue}
            // Segundo toque sobre la fila cierra el picker.
            onPress={() => setDatePickerMode((m) => (m ? null : 'date'))}
          />
          {Platform.OS === 'ios' && datePickerMode ? (
            <DateTimePicker
              value={performedAt}
              mode="datetime"
              display="spinner"
              maximumDate={new Date()}
              onChange={onPickerChange}
              themeVariant={isDark ? 'dark' : 'light'}
            />
          ) : null}
          {isCardioLog ? null : <ListRow icon="location-outline" label={t.training.gym} value={gymName ?? t.training.select_label} onPress={openGymSheet} />}
          <ListRow
            icon="eye-outline"
            label={t.training.visibility}
            value={isPublic ? t.settings.followers_too : t.settings.only_me}
            onPress={() => setVisibilitySheet(true)}
          />
          <ListRow icon="speedometer-outline" label={t.training.effort} value={rpe ? `${rpe}/10` : t.training.effort_none} onPress={() => setEffortSheet(true)} />
          {!edit && Platform.OS === 'ios' ? (
            <ListRow icon="sync-outline" label={t.training.sync_with} value={appleHealth ? 'Apple Health' : t.training.select_label} onPress={() => setSyncSheetVisible(true)} />
          ) : null}
          {!edit && !log.workout_id && copy.length > 0 ? (
            <ListRow icon="add-circle-outline" label={t.routines.save_as} onPress={() => { if (canAddRoutine()) navigation.navigate('RoutineEditor', { draft: { title: workoutName.trim() || log.workout_name, exercises: copy } }); }} />
          ) : null}
          <Pressable accessibilityRole="button" onPress={onDiscard} style={({ pressed }) => [styles.discard, pressed && styles.pressed]}>
            <AppText variant="body16" color={colors.states.error}>{discardLabel}</AppText>
          </Pressable>
        </View>
      </View>
    );
  };

  const filteredGyms =
    gymState.status === 'ready'
      ? gymState.gyms.filter((g) => matchesSearch(gymSearch, g.name))
      : [];

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      // iOS ya ajusta el inset del ScrollView; en Android hace falta el resize.
      behavior={Platform.OS === 'android' ? 'padding' : undefined}
    >
      <View style={[styles.navRow, { paddingTop: insets.top + spacing.xs }]}>
        <View style={styles.navSide}>
          <IconButton icon="chevron-back" onPress={() => void exitSaving()} accessibilityLabel={t.training.go_back} />
        </View>
        <AppText variant="body17SemiBold" color={colors.text.primary} align="center" numberOfLines={1} style={styles.navTitle}>
          {edit ? t.training.edit_header : t.training.save_header}
        </AppText>
        <View style={[styles.navSide, styles.navRight]}>
          <Button label={t.ui.save} size="md" loading={saving} disabled={!log} onPress={() => void onSave()} />
        </View>
      </View>
      <ScrollView
        style={styles.flex}
        scrollEnabled={!touchingBody}
        contentContainerStyle={{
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
        {renderContent()}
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
        {typedGym && !filteredGyms.some((gym) => gym.name.toLowerCase() === typedGym.toLowerCase()) ? (
          <GymRow icon="add" name={i18n(t.training.gym_use, { name: typedGym })} onPress={() => pickGym(typedGym)} />
        ) : (
          <GymRow icon="home-outline" name={t.training.home_gym} onPress={() => pickGym(t.training.home_gym)} />
        )}
        <ScrollView style={styles.gymList} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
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
                onPress={() => void canAskForLocation().then((can) => { if (can) openGymSheet(); })}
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
            <GymRow
              key={gym.id}
              icon="location-outline"
              name={gym.name}
              detail={`${decimal(gym.distanceKm, 2)} km${gym.address ? ` — ${gym.address}` : ''}`}
              onPress={() => pickGym(gym.name)}
            />
          ))}
        </ScrollView>
      </BottomSheet>

      <BottomSheet visible={visibilitySheet} onClose={() => setVisibilitySheet(false)} title={t.training.visibility} subtitle={t.settings.coach_always}>
        {[false, true].map((value) => (
          <ListRow
            key={String(value)}
            icon={value ? 'people-outline' : 'lock-closed-outline'}
            label={value ? t.settings.followers_too : t.settings.only_me}
            checked={isPublic === value}
            onPress={() => {
              setIsPublic(value);
              setVisibilitySheet(false);
            }}
          />
        ))}
      </BottomSheet>

      <BottomSheet visible={effortSheet} onClose={() => setEffortSheet(false)} title={t.training.effort} subtitle={t.training.rpe_question}>
        <RpeScale
          value={rpe}
          onChange={(value) => {
            hapticSelect();
            setRpe(value);
            setEffortSheet(false);
          }}
        />
      </BottomSheet>

      <BottomSheet visible={durationText !== null} onClose={() => setDurationText(null)} title={t.training.duration}>
        <NumberRow label={t.training.duration_minutes} unit="min" decimals={false} value={durationText ?? ''} onChangeText={setDurationText} autoFocus />
        <Button
          label={t.ui.save}
          fullWidth
          disabled={!(parseInt(durationText ?? '', 10) > 0)}
          onPress={() => { setMinutes(parseInt(durationText ?? '', 10)); setDurationText(null); }}
          style={styles.sheetButton}
        />
      </BottomSheet>

      {/* Sincronización con servicios externos */}
      <BottomSheet visible={syncSheetVisible} onClose={() => setSyncSheetVisible(false)} title={t.training.sync_with}>
        <View style={styles.syncRow}>
          <Ionicons name="heart-outline" size={20} color={colors.text.secondary} />
          <View style={styles.gymInfo}>
            <AppText variant="body14SemiBold" color={colors.text.primary}>
              Apple Health
            </AppText>
          </View>
          <Switch
            value={appleHealth}
            onValueChange={(v) => {
              hapticSelect();
              setAppleHealth(v);
            }}
            trackColor={{ true: colors.primary.dark, false: colors.surface.elevated }}
            thumbColor={appleHealth ? colors.primary.default : colors.text.tertiary}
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
    gap: spacing.xs,
    paddingHorizontal: layout.screenPadding,
    paddingBottom: spacing.sm,
  },
  navSide: { minWidth: 92, flexDirection: 'row' },
  navRight: { justifyContent: 'flex-end' },
  navTitle: { flex: 1 },
  pressed: { opacity: 0.6 },
  content: { paddingTop: spacing.xs },

  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  nameInput: {
    flex: 1,
    color: colors.text.primary,
    fontFamily: typography.h3.fontFamily,
    fontSize: typography.h3.fontSize,
    minHeight: layout.minHitTarget,
    paddingVertical: spacing.xs,
  },
  commentsInput: {
    minHeight: layout.minHitTarget,
    color: colors.text.primary,
    fontFamily: typography.body16.fontFamily,
    fontSize: 16,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    textAlignVertical: 'top',
  },

  section: { paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border.default,
  },
  statCell: { flex: 1, gap: 2 },
  sheetButton: { marginTop: spacing.lg },
  distanceHint: { marginTop: spacing.xs },
  records: { gap: spacing.xs },
  recordsHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lineName: { flex: 1 },

  photoBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    height: 96,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border.strong,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Con foto elegida, el box crece para mostrar la preview.
  photoBoxFilled: { height: 220, borderStyle: 'solid', borderWidth: 0 },
  discard: { minHeight: layout.minHitTarget, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },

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
