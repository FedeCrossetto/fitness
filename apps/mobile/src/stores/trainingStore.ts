import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildCardioResult,
  cardioSessionElapsedMs,
  cardioSportLabel,
  createCardioSession,
  expandCardioPlan,
  recordToMarks,
  suggestedCardioMeters,
  type CardioPlan,
  type CardioSegment,
  type CardioSessionState,
  type CardioSport,
  type RecordMarks,
  type WorkoutSessionDetail,
  type WorkoutSessionSet,
} from '@reset-fitness/shared';
import { supabase } from '../lib/supabase';
import { invalidateCache, staleWhileRevalidate } from '../lib/cache';
import { todayISO, toISODate } from '../lib/dates';
import { fetchPersonalRecords } from '../services/records';
import { syncCardioAlerts } from '../services/cardioAlerts';
import { defaultClientConfig } from '../config/clientConfig';
import { useAuthStore } from './authStore';
import { useBrandingStore } from './brandingStore';
import { useI18nStore } from './i18nStore';
import { useUiStore } from './uiStore';
import {
  addExerciseToSession,
  addSetToExercise,
  addWarmupSets,
  adjustActiveRest,
  buildFinishPayload,
  buildSessionExercises,
  clearActiveRest,
  normalizeStoredSession,
  removeSetFromExercise,
  replaceExerciseInSession,
  setExerciseRestSeconds,
  startManualRest,
  startRestAfterSet,
  type ActiveSession,
  updateExerciseNotes,
  updateSetInSession,
} from '../lib/trainingSession';
import {
  startLiveWorkout,
  updateLiveWorkout,
  endLiveWorkout,
  buildLiveWorkoutState,
} from '../services/liveActivity';
import { useGoalsStore } from './goalsStore';
import type {
  ExerciseRow,
  TrainingDayRow,
  TrainingPhaseRow,
  WorkoutExerciseRow,
  WorkoutLogRow,
  WorkoutRow,
} from '../types/database';

export type { ActiveSession };

export interface WorkoutWithCover extends WorkoutRow {
  cover_image_url: string | null;
}

async function syncTrainingGoal(userId: string): Promise<void> {
  const goalsStore = useGoalsStore.getState();
  await goalsStore.loadToday(userId);
  await goalsStore.syncAutoGoal(userId, 'training', 1);
}

export type ExerciseSearchResult = Pick<
  ExerciseRow,
  'id' | 'name' | 'image_url' | 'body_part' | 'target_muscles' | 'secondary_muscles' | 'external_source'
>;

export interface PhaseWithDays extends TrainingPhaseRow {
  days: (TrainingDayRow & { workout: WorkoutWithCover | null })[];
}

export interface WorkoutWithExercises extends WorkoutRow {
  // `exercise` es null en las filas de descanso (kind='rest') de intervalos.
  exercises: (WorkoutExerciseRow & { exercise: ExerciseRow | null })[];
}

const ACTIVE_SESSION_KEY = 'reset-fitness:activeSession';
const ACTIVE_INTERVAL_SESSION_KEY = 'reset-fitness:activeIntervalSession';

/** Sesión de intervalos en curso — vive en el store (no en refs del
 * componente) para poder minimizarla: seguir corriendo el reloj mientras el
 * coach/alumno navega a otra pantalla, y retomarla después. El reloj se
 * deriva de `startedAt` (timestamp real), no de un contador. */
export interface ActiveIntervalSession {
  workoutId: string;
  workoutTitle: string;
  startedAt: number;
  pausedElapsedMs: number;
  paused: boolean;
}

const ACTIVE_CARDIO_SESSION_KEY = 'reset-fitness:activeCardioSession';

/** Sesión de cardio en curso. Guarda los pasos ya desplegados para poder
 * correr sin señal y para que un cambio del coach no altere lo que se está
 * haciendo. */
export interface ActiveCardioSession {
  userId: string;
  state: CardioSessionState;
  segments: CardioSegment[];
  sport: CardioSport;
  goalMeters: number | null;
  /** Inicio real (el del reloj se corre con cada pausa). */
  performedAt: number;
}

async function persistCardioSession(session: ActiveCardioSession | null): Promise<void> {
  syncCardioAlerts(session);
  if (!session) await AsyncStorage.removeItem(ACTIVE_CARDIO_SESSION_KEY);
  else await AsyncStorage.setItem(ACTIVE_CARDIO_SESSION_KEY, JSON.stringify(session));
}

async function persistIntervalSession(session: ActiveIntervalSession | null): Promise<void> {
  if (!session) {
    await AsyncStorage.removeItem(ACTIVE_INTERVAL_SESSION_KEY);
    return;
  }
  await AsyncStorage.setItem(ACTIVE_INTERVAL_SESSION_KEY, JSON.stringify(session));
}

/** Resuelve el program_key a mostrar HOY. Consulta la RPC en vivo (no la
 * columna cacheada de `profiles`) para que un programa agendado que arranca
 * hoy aparezca sin que nadie tenga que tocar nada ese día:
 *   - programa activo hoy → ese.
 *   - sin programa activo pero el cliente SÍ tuvo alguna vez algo asignado
 *     → null (sin plan para estas fechas, por diseño).
 *   - nunca tuvo nada asignado (cliente nuevo) → demo/branding por defecto,
 *     igual que antes. */
async function resolveProgramKey(): Promise<string | null> {
  const userId = useAuthStore.getState().session?.user.id;
  if (userId) {
    const [{ data: activeKey }, { data: everHadOne }] = await Promise.all([
      supabase.rpc('get_my_active_program_key'),
      supabase.rpc('i_have_ever_had_a_program'),
    ]);
    if (activeKey) return activeKey;
    if (everHadOne) return null;
  }
  return useBrandingStore.getState().branding?.default_program_key ?? defaultClientConfig.programKey;
}

function liveStateFrom(session: ActiveSession) {
  return buildLiveWorkoutState(session);
}

async function persistSession(session: ActiveSession | null): Promise<void> {
  if (!session) {
    await AsyncStorage.removeItem(ACTIVE_SESSION_KEY);
    return;
  }
  await AsyncStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
}

async function fetchPreviousLogs(userId: string): Promise<{ session_detail: WorkoutSessionDetail | null }[]> {
  const { data } = await supabase
    .from('workout_logs')
    .select('session_detail')
    .eq('user_id', userId)
    .eq('workout_type', 'fuerza')
    .not('session_detail', 'is', null)
    .order('created_at', { ascending: false })
    .limit(12);
  return (data ?? []) as { session_detail: WorkoutSessionDetail | null }[];
}

/** Récords actuales de esos ejercicios; null = no se pudieron traer (se compara con la última vez). */
async function fetchBestMarks(userId: string, exerciseIds: string[]): Promise<Map<string, RecordMarks> | null> {
  const records = await fetchPersonalRecords(userId, exerciseIds);
  return records && new Map(records.map((record) => [record.exercise_id, recordToMarks(record)]));
}

interface TrainingState {
  phases: PhaseWithDays[];
  phasesLoading: boolean;
  phasesError: string | null;

  workoutDetail: WorkoutWithExercises | null;
  detailLoading: boolean;
  detailError: string | null;

  activeSession: ActiveSession | null;
  activeIntervalSession: ActiveIntervalSession | null;
  activeCardioSession: ActiveCardioSession | null;
  lastSavedLog: WorkoutLogRow | null;

  recentLogs: WorkoutLogRow[];
  logsLoading: boolean;
  logsHasMore: boolean;
  logsLoadingMore: boolean;

  customWorkouts: WorkoutWithCover[];
  customLoading: boolean;

  loadProgram: () => Promise<void>;
  loadCustomWorkouts: (userId: string) => Promise<void>;
  createCustomWorkout: (userId: string, title?: string) => Promise<WorkoutRow | null>;
  addExerciseToCustomWorkout: (
    userId: string,
    workoutId: string,
    exercise: Pick<ExerciseRow, 'id' | 'name' | 'image_url'>,
    sortOrder: number,
  ) => Promise<string | null>;
  loadWorkoutDetail: (workoutId: string) => Promise<void>;
  restoreActiveSession: () => Promise<void>;
  startSession: (userId: string, workoutId: string, workoutTitle: string) => Promise<void>;
  restoreActiveIntervalSession: () => Promise<void>;
  startIntervalSession: (workoutId: string, workoutTitle: string) => void;
  updateIntervalSession: (patch: Partial<Pick<ActiveIntervalSession, 'startedAt' | 'pausedElapsedMs' | 'paused'>>) => void;
  discardIntervalSession: () => Promise<void>;
  restoreActiveCardioSession: (userId: string) => Promise<void>;
  startCardioSession: (userId: string, workoutId: string, workoutTitle: string, plan: CardioPlan) => void;
  updateCardioSession: (state: CardioSessionState) => void;
  discardCardioSession: () => Promise<void>;
  /** Guarda la sesión en curso como registro. Si falla devuelve null y la sesión queda para reintentar. */
  saveCardioSession: () => Promise<WorkoutLogRow | null>;
  updateSet: (
    workoutExerciseId: string,
    setId: string,
    patch: Partial<Pick<WorkoutSessionSet, 'weightKg' | 'reps' | 'completed' | 'type' | 'rpe'>>,
  ) => void;
  addSet: (workoutExerciseId: string) => void;
  setExerciseNotes: (workoutExerciseId: string, notes: string) => void;
  removeSet: (workoutExerciseId: string, setId: string) => void;
  setExerciseRest: (workoutExerciseId: string, seconds: number | null) => void;
  startRest: (seconds: number) => void;
  adjustRest: (deltaSeconds: number) => void;
  skipRest: () => void;
  /** Primero los que tienen modelo 3D (TalktoFit), después el resto de la librería. */
  searchExercises: (query: string) => Promise<ExerciseSearchResult[]>;
  addExerciseToSession: (userId: string, exercise: Pick<ExerciseRow, 'id' | 'name' | 'image_url' | 'body_part' | 'target_muscles'> & Pick<Partial<ExerciseRow>, 'secondary_muscles'>) => Promise<void>;
  replaceExerciseInSession: (
    userId: string,
    workoutExerciseId: string,
    exercise: Pick<ExerciseRow, 'id' | 'name' | 'image_url' | 'body_part' | 'target_muscles'> & Pick<Partial<ExerciseRow>, 'secondary_muscles'>,
  ) => Promise<void>;
  addWarmupSets: (workoutExerciseId: string) => void;
  updateSessionMeta: (data: Partial<Pick<ActiveSession, 'notes' | 'rpe' | 'heartRate' | 'calories'>>) => void;
  finishSession: (userId: string) => Promise<WorkoutLogRow | null>;
  discardSession: () => Promise<void>;
  logCardio: (
    userId: string,
    data: {
      activity: string;
      distance: number;
      distanceUnit: string;
      durationSeconds: number;
      /** Rutina del plan a la que corresponde, si se registra una sesión planificada. */
      workout?: { id: string; title: string };
    },
  ) => Promise<WorkoutLogRow | null>;
  logIntervalWorkout: (
    userId: string,
    data: { workoutId: string; workoutName: string; workoutType: string | null; durationSeconds: number; completedExercises: string[] },
  ) => Promise<WorkoutLogRow | null>;
  loadRecentLogs: (userId: string) => Promise<void>;
  loadMoreLogs: (userId: string) => Promise<void>;
  loadLogById: (logId: string) => Promise<WorkoutLogRow | null>;
  /** Actualiza metadata de un log ya guardado (pantalla de resumen estilo Hevy). */
  updateLogFeedback: (
    logId: string,
    userId: string,
    patch: Partial<
      Pick<
        WorkoutLogRow,
        'rpe' | 'comments' | 'performed_at' | 'gym_name' | 'visibility' | 'photo_url' | 'date' | 'workout_name' | 'distance' | 'distance_unit'
      >
    >,
  ) => Promise<boolean>;
  /** Elimina un log de entrenamiento (descartar desde el resumen). */
  deleteLog: (logId: string, userId: string) => Promise<boolean>;
  reset: () => void;
}

export const useTrainingStore = create<TrainingState>((set, get) => ({
  phases: [],
  phasesLoading: false,
  phasesError: null,
  workoutDetail: null,
  detailLoading: false,
  detailError: null,
  activeSession: null,
  activeIntervalSession: null,
  activeCardioSession: null,
  lastSavedLog: null,
  recentLogs: [],
  logsLoading: false,
  logsHasMore: false,
  logsLoadingMore: false,
  customWorkouts: [],
  customLoading: false,

  loadProgram: async () => {
    set({ phasesLoading: true, phasesError: null });
    const programKey = await resolveProgramKey();
    if (!programKey) {
      // Sin programa activo para hoy (el cliente tuvo algo asignado antes,
      // pero ningún rango agendado incluye la fecha de hoy).
      set({ phases: [], phasesLoading: false, phasesError: null });
      return;
    }
    try {
      await staleWhileRevalidate<PhaseWithDays[]>(
        `training:program:${programKey}`,
        async () => {
          const { data: phases, error } = await supabase
            .from('training_phases')
            .select('*')
            .eq('program_key', programKey)
            .eq('is_active', true)
            .order('sort_order');
          if (error) throw error;

          const phaseIds = phases.map((p) => p.id);
          if (phaseIds.length === 0) return [];

          const { data: days, error: daysError } = await supabase
            .from('training_days')
            .select(
              '*, workout:workouts(*, exercises:workout_exercises(sort_order, exercise:exercises(image_url)))',
            )
            .in('phase_id', phaseIds)
            .order('day_number');
          if (daysError) throw daysError;

          type RawCoverEx = { sort_order: number; exercise: { image_url: string | null } | null };
          type RawDay = TrainingDayRow & {
            workout: (WorkoutRow & { exercises: RawCoverEx[] }) | null;
          };

          const mappedDays = ((days ?? []) as unknown as RawDay[]).map((d) => {
            const workout: WorkoutWithCover | null = d.workout
              ? {
                  ...d.workout,
                  cover_image_url:
                    [...(d.workout.exercises ?? [])]
                      .sort((a, b) => a.sort_order - b.sort_order)
                      .find((e) => e.exercise?.image_url)?.exercise?.image_url ?? null,
                }
              : null;
            return { ...d, workout } as PhaseWithDays['days'][number];
          });

          return phases.map((phase) => ({
            ...phase,
            days: mappedDays.filter((d) => d.phase_id === phase.id),
          }));
        },
        (data) => set({ phases: data, phasesLoading: false }),
      );
    } catch {
      set({ phasesLoading: false, phasesError: 'No pudimos cargar tu programa.' });
      useUiStore.getState().showToast('error', 'No pudimos cargar tu programa.');
    }
  },

  loadCustomWorkouts: async (userId) => {
    set({ customLoading: true });
    try {
      const { data, error } = await supabase
        .from('workouts')
        .select('*, exercises:workout_exercises(sort_order, exercise:exercises(image_url))')
        .eq('client_id', userId)
        .order('updated_at', { ascending: false });
      if (error) throw error;

      type RawCoverEx = { sort_order: number; exercise: { image_url: string | null } | null };
      type RawWorkout = WorkoutRow & { exercises: RawCoverEx[] };

      const mapped = ((data ?? []) as unknown as RawWorkout[]).map((workout) => ({
        ...workout,
        cover_image_url:
          [...(workout.exercises ?? [])]
            .sort((a, b) => a.sort_order - b.sort_order)
            .find((e) => e.exercise?.image_url)?.exercise?.image_url ?? null,
      }));

      set({ customWorkouts: mapped, customLoading: false });
    } catch {
      set({ customLoading: false });
    }
  },

  createCustomWorkout: async (userId, title) => {
    const workoutTitle = title?.trim();
    if (!workoutTitle) return null;
    try {
      const { data, error } = await supabase
        .from('workouts')
        .insert({
          client_id: userId,
          title: workoutTitle,
          workout_type: 'fuerza',
        })
        .select()
        .single();
      if (error) throw error;
      const created = data as WorkoutRow;
      set((state) => ({
        customWorkouts: [{ ...created, cover_image_url: null }, ...state.customWorkouts],
      }));
      return created;
    } catch {
      useUiStore.getState().showToast('error', 'No pudimos crear la rutina.');
      return null;
    }
  },

  addExerciseToCustomWorkout: async (_userId, workoutId, exercise, sortOrder) => {
    try {
      const { data, error } = await supabase
        .from('workout_exercises')
        .insert({
          workout_id: workoutId,
          exercise_id: exercise.id,
          sort_order: sortOrder,
          sets: 3,
          reps: '10',
          rest_seconds: 90,
        })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    } catch {
      useUiStore.getState().showToast('error', 'No pudimos agregar el ejercicio.');
      return null;
    }
  },

  loadWorkoutDetail: async (workoutId) => {
    set({ detailLoading: true, detailError: null, workoutDetail: null });
    try {
      const [workoutRes, exercisesRes] = await Promise.all([
        supabase.from('workouts').select('*').eq('id', workoutId).single(),
        supabase
          .from('workout_exercises')
          .select('*, exercise:exercises(*)')
          .eq('workout_id', workoutId)
          .order('sort_order')
          .overrideTypes<WorkoutWithExercises['exercises'], { merge: false }>(),
      ]);
      if (workoutRes.error) throw workoutRes.error;
      if (exercisesRes.error) throw exercisesRes.error;
      const detail: WorkoutWithExercises = {
        ...workoutRes.data,
        exercises: exercisesRes.data ?? [],
      };
      set({ workoutDetail: detail, detailLoading: false });
      const active = get().activeSession;
      if (active?.workoutId === detail.id) {
        void updateLiveWorkout(liveStateFrom(active));
      }
    } catch {
      set({ detailLoading: false, detailError: 'No pudimos cargar la rutina.' });
    }
  },

  restoreActiveSession: async () => {
    try {
      const raw = await AsyncStorage.getItem(ACTIVE_SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      const session = normalizeStoredSession(parsed, get().workoutDetail);
      if (!session) {
        await AsyncStorage.removeItem(ACTIVE_SESSION_KEY);
        return;
      }
      set({ activeSession: session });
      void startLiveWorkout(liveStateFrom(session));
    } catch {
      // sesión no restaurable
    }
  },

  restoreActiveIntervalSession: async () => {
    try {
      const raw = await AsyncStorage.getItem(ACTIVE_INTERVAL_SESSION_KEY);
      if (!raw) return;
      const session = JSON.parse(raw) as ActiveIntervalSession;
      if (!session?.workoutId) {
        await AsyncStorage.removeItem(ACTIVE_INTERVAL_SESSION_KEY);
        return;
      }
      set({ activeIntervalSession: session });
    } catch {
      // sesión no restaurable
    }
  },

  startIntervalSession: (workoutId, workoutTitle) => {
    const session: ActiveIntervalSession = { workoutId, workoutTitle, startedAt: Date.now(), pausedElapsedMs: 0, paused: false };
    set({ activeIntervalSession: session });
    void persistIntervalSession(session);
  },

  updateIntervalSession: (patch) => {
    const current = get().activeIntervalSession;
    if (!current) return;
    const updated = { ...current, ...patch };
    set({ activeIntervalSession: updated });
    void persistIntervalSession(updated);
  },

  discardIntervalSession: async () => {
    set({ activeIntervalSession: null });
    await persistIntervalSession(null);
  },

  restoreActiveCardioSession: async (userId) => {
    try {
      const raw = await AsyncStorage.getItem(ACTIVE_CARDIO_SESSION_KEY);
      if (!raw) return;
      const session = JSON.parse(raw) as ActiveCardioSession;
      // De otra cuenta usada en este teléfono, o dañada: no sirve.
      if (session?.userId !== userId || !session.state?.workoutId || !Array.isArray(session.segments) || session.segments.length === 0) {
        await AsyncStorage.removeItem(ACTIVE_CARDIO_SESSION_KEY);
        return;
      }
      set({ activeCardioSession: session });
    } catch {
      // sesión no restaurable
    }
  },

  startCardioSession: (userId, workoutId, workoutTitle, plan) => {
    const now = Date.now();
    const session: ActiveCardioSession = {
      userId,
      state: createCardioSession(workoutId, workoutTitle, now),
      segments: expandCardioPlan(plan),
      sport: plan.sport,
      goalMeters: plan.goalMeters,
      performedAt: now,
    };
    set({ activeCardioSession: session });
    void persistCardioSession(session);
  },

  updateCardioSession: (state) => {
    const current = get().activeCardioSession;
    if (!current || current.state === state) return;
    const updated = { ...current, state };
    set({ activeCardioSession: updated });
    void persistCardioSession(updated);
  },

  discardCardioSession: async () => {
    set({ activeCardioSession: null });
    await persistCardioSession(null);
  },

  saveCardioSession: async () => {
    const session = get().activeCardioSession;
    if (!session) return null;
    const now = Date.now();
    const { state, segments, sport, goalMeters, userId } = session;
    const result = buildCardioResult(state, segments, sport, now);
    const seconds = Math.max(1, Math.round(cardioSessionElapsedMs(state, now) / 1000));
    const meters = suggestedCardioMeters(result, goalMeters);
    try {
      const { data, error } = await supabase
        .from('workout_logs')
        .insert({
          user_id: userId,
          date: toISODate(new Date(session.performedAt)),
          performed_at: new Date(session.performedAt).toISOString(),
          workout_name: state.workoutTitle,
          workout_type: 'cardio',
          workout_id: state.workoutId,
          cardio_activity: cardioSportLabel(sport),
          distance: meters == null ? null : meters / 1000,
          distance_unit: 'km',
          duration_seconds: seconds,
          duration_min: Math.max(1, Math.round(seconds / 60)),
          elapsed_seconds: seconds,
          completed: true,
          completed_sets: 0,
          session_detail: { workoutId: state.workoutId, exercises: [], cardio: result },
        })
        .select()
        .single();
      if (error) throw error;
      set({ lastSavedLog: data });
      void syncTrainingGoal(userId);
      void get().loadRecentLogs(userId);
      return data;
    } catch {
      return null;
    }
  },

  startSession: async (userId, workoutId, workoutTitle) => {
    let detail = get().workoutDetail;
    if (!detail || detail.id !== workoutId) {
      await get().loadWorkoutDetail(workoutId);
      detail = get().workoutDetail;
    }
    if (!detail) return;

    const [previousLogs, bestMarks] = await Promise.all([
      fetchPreviousLogs(userId),
      fetchBestMarks(userId, detail.exercises.flatMap((item) => item.exercise_id ?? [])),
    ]);
    const exercises = await buildSessionExercises(detail, previousLogs, bestMarks);
    const session: ActiveSession = {
      workoutId,
      workoutTitle,
      isCustomWorkout: detail.client_id === userId,
      startedAt: Date.now(),
      exercises,
      notes: '',
      rpe: null,
      heartRate: null,
      calories: null,
      restEnabled: true,
      activeRest: null,
    };
    set({ activeSession: session });
    await persistSession(session);
    void startLiveWorkout(liveStateFrom(session));
  },

  updateSet: (workoutExerciseId, setId, patch) => {
    const session = get().activeSession;
    if (!session) return;
    let updated = updateSetInSession(session, workoutExerciseId, setId, patch);
    if (patch.completed === true) {
      updated = startRestAfterSet(updated, workoutExerciseId);
    } else if (patch.completed === false && updated.activeRest?.workoutExerciseId === workoutExerciseId) {
      updated = clearActiveRest(updated);
    }
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  addSet: (workoutExerciseId) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = addSetToExercise(session, workoutExerciseId);
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  setExerciseNotes: (workoutExerciseId, notes) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = updateExerciseNotes(session, workoutExerciseId, notes);
    set({ activeSession: updated });
    void persistSession(updated);
  },

  removeSet: (workoutExerciseId, setId) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = removeSetFromExercise(session, workoutExerciseId, setId);
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  setExerciseRest: (workoutExerciseId, seconds) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = setExerciseRestSeconds(session, workoutExerciseId, seconds);
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  startRest: (seconds) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = startManualRest(session, seconds);
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  adjustRest: (deltaSeconds) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = adjustActiveRest(session, deltaSeconds);
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  skipRest: () => {
    const session = get().activeSession;
    if (!session) return;
    const updated = clearActiveRest(session);
    set({ activeSession: updated });
    void persistSession(updated);
  },

  searchExercises: async (query) => {
    const language = useI18nStore.getState().language;
    // `,()"\` y los comodines tienen significado en el filtro .or() / ilike.
    const words = query.replace(/[,()"\\%_*]/g, ' ').trim().split(/\s+/).filter(Boolean);
    const fetchGroup = async (with3d: boolean): Promise<ExerciseSearchResult[]> => {
      let request = supabase
        .from('exercises')
        .select('id, name, image_url, body_part, target_muscles, secondary_muscles, external_source, localized_name:metadata->i18n->' + language + '->>name')
        .order('name')
        .limit(40);
      request = with3d ? request.not('metadata->model3d', 'is', null) : request.is('metadata->model3d', null);
      for (const word of words) {
        request = request.or(`name.ilike.%${word}%,metadata->i18n->es->>name.ilike.%${word}%`);
      }
      const { data } = await request;
      type Row = ExerciseSearchResult & { localized_name: string | null };
      return ((data ?? []) as unknown as Row[]).map(({ localized_name, ...row }) => ({ ...row, name: localized_name || row.name }));
    };
    const [with3d, rest] = await Promise.all([fetchGroup(true), fetchGroup(false)]);
    return [...with3d, ...rest];
  },

  addExerciseToSession: async (userId, exercise) => {
    const session = get().activeSession;
    if (!session || !session.isCustomWorkout) return;
    if (session.exercises.some((item) => item.exerciseId === exercise.id)) return;

    let persistedId: string | undefined;
    const workoutExerciseId = await get().addExerciseToCustomWorkout(
      userId,
      session.workoutId,
      exercise,
      session.exercises.length,
    );
    if (!workoutExerciseId) return;
    persistedId = workoutExerciseId;

    const [previousLogs, bestMarks] = await Promise.all([fetchPreviousLogs(userId), fetchBestMarks(userId, [exercise.id])]);
    const updated = addExerciseToSession(get().activeSession ?? session, exercise, previousLogs, persistedId, bestMarks?.get(exercise.id) ?? null);
    set({ activeSession: updated });
    await persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  replaceExerciseInSession: async (userId, workoutExerciseId, exercise) => {
    const [previousLogs, bestMarks] = await Promise.all([fetchPreviousLogs(userId), fetchBestMarks(userId, [exercise.id])]);
    // La sesión pudo cambiar (o terminar) mientras se traían los datos.
    const session = get().activeSession;
    if (!session) return;
    const updated = replaceExerciseInSession(session, workoutExerciseId, exercise, previousLogs, bestMarks?.get(exercise.id) ?? null);
    set({ activeSession: updated });
    await persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  addWarmupSets: (workoutExerciseId) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = addWarmupSets(session, workoutExerciseId);
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  updateSessionMeta: (data) => {
    const session = get().activeSession;
    if (!session) return;
    const updated = { ...session, ...data };
    set({ activeSession: updated });
    void persistSession(updated);
  },

  finishSession: async (userId) => {
    const session = get().activeSession;
    if (!session) return null;
    const elapsedSeconds = Math.floor((Date.now() - session.startedAt) / 1000);
    try {
      const { data, error } = await supabase
        .from('workout_logs')
        .insert(buildFinishPayload(session, userId, elapsedSeconds))
        .select()
        .single();
      if (error) throw error;
      set({ activeSession: null, lastSavedLog: data });
      await persistSession(null);
      void endLiveWorkout();
      void syncTrainingGoal(userId);
      void get().loadRecentLogs(userId);
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No pudimos guardar el entreno.';
      useUiStore.getState().showToast('error', message);
      return null;
    }
  },

  discardSession: async () => {
    set({ activeSession: null });
    await persistSession(null);
    void endLiveWorkout();
  },

  logCardio: async (userId, { activity, distance, distanceUnit, durationSeconds, workout }) => {
    try {
      const { data, error } = await supabase.from('workout_logs').insert({
        user_id: userId,
        date: todayISO(),
        workout_name: workout?.title ?? activity,
        workout_id: workout?.id ?? null,
        workout_type: 'cardio',
        cardio_activity: activity,
        distance,
        distance_unit: distanceUnit,
        duration_seconds: durationSeconds,
        duration_min: Math.max(1, Math.round(durationSeconds / 60)),
        completed: true,
        completed_sets: 0,
      }).select().single();
      if (error) throw error;
      set({ lastSavedLog: data });
      void syncTrainingGoal(userId);
      void get().loadRecentLogs(userId);
      return data;
    } catch {
      return null;
    }
  },

  logIntervalWorkout: async (userId, { workoutId, workoutName, workoutType, durationSeconds, completedExercises }) => {
    try {
      const { data, error } = await supabase
        .from('workout_logs')
        .insert({
          user_id: userId,
          date: todayISO(),
          workout_name: workoutName,
          workout_type: workoutType,
          workout_id: workoutId,
          duration_seconds: durationSeconds,
          duration_min: Math.max(1, Math.round(durationSeconds / 60)),
          elapsed_seconds: durationSeconds,
          completed: true,
          completed_sets: completedExercises.length,
          completed_exercises: completedExercises,
        })
        .select()
        .single();
      if (error) throw error;
      set({ lastSavedLog: data });
      void syncTrainingGoal(userId);
      void get().loadRecentLogs(userId);
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No pudimos guardar el entreno.';
      useUiStore.getState().showToast('error', message);
      return null;
    }
  },

  loadRecentLogs: async (userId) => {
    const PAGE = 20;
    set({ logsLoading: true });
    try {
      await staleWhileRevalidate<WorkoutLogRow[]>(
        `training:logs:${userId}`,
        async () => {
          const { data, error } = await supabase
            .from('workout_logs')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(PAGE);
          if (error) throw error;
          return data;
        },
        (data) => set({ recentLogs: data, logsLoading: false, logsHasMore: data.length === PAGE }),
      );
    } catch {
      set({ logsLoading: false });
    }
  },

  loadMoreLogs: async (userId) => {
    const { recentLogs, logsLoadingMore, logsHasMore } = useTrainingStore.getState();
    if (logsLoadingMore || !logsHasMore) return;
    const PAGE = 20;
    set({ logsLoadingMore: true });
    try {
      const oldest = recentLogs[recentLogs.length - 1]?.created_at;
      const { data, error } = await supabase
        .from('workout_logs')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .lt('created_at', oldest ?? new Date().toISOString())
        .limit(PAGE);
      if (error) throw error;
      set({
        recentLogs: [...recentLogs, ...(data ?? [])],
        logsHasMore: (data?.length ?? 0) === PAGE,
        logsLoadingMore: false,
      });
    } catch {
      set({ logsLoadingMore: false });
    }
  },

  loadLogById: async (logId) => {
    const local = get().lastSavedLog;
    if (local?.id === logId) return local;
    const { data } = await supabase.from('workout_logs').select('*').eq('id', logId).maybeSingle();
    return data ?? null;
  },

  updateLogFeedback: async (logId, userId, patch) => {
    try {
      const { data, error } = await supabase
        .from('workout_logs')
        .update(patch)
        .eq('id', logId)
        .select()
        .single();
      if (error) throw error;
      set({
        lastSavedLog: get().lastSavedLog?.id === logId ? data : get().lastSavedLog,
        recentLogs: get().recentLogs.map((l) => (l.id === logId ? data : l)),
      });
      await invalidateCache(`training:logs:${userId}`);
      return true;
    } catch {
      return false;
    }
  },

  deleteLog: async (logId, userId) => {
    try {
      const { error } = await supabase.from('workout_logs').delete().eq('id', logId);
      if (error) throw error;
      set({
        lastSavedLog: get().lastSavedLog?.id === logId ? null : get().lastSavedLog,
        recentLogs: get().recentLogs.filter((l) => l.id !== logId),
      });
      await invalidateCache(`training:logs:${userId}`);
      return true;
    } catch {
      return false;
    }
  },

  reset: () => {
    syncCardioAlerts(null);
    set({
    phases: [],
    phasesLoading: false,
    phasesError: null,
    workoutDetail: null,
    detailLoading: false,
    detailError: null,
    activeSession: null,
    activeIntervalSession: null,
    activeCardioSession: null,
    lastSavedLog: null,
    recentLogs: [],
    logsLoading: false,
    logsHasMore: false,
    logsLoadingMore: false,
    customWorkouts: [],
    customLoading: false,
    });
  },
}));
