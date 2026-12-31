import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildCardioResult,
  cardioSessionElapsedMs,
  cardioSportLabel,
  countCompletedSets,
  createCardioSession,
  expandCardioPlan,
  phaseStarts,
  recordToMarks,
  routineSignature,
  suggestedCardioMeters,
  type CardioPlan,
  type CardioSegment,
  type CardioSessionState,
  type CardioSport,
  type RecordMarks,
  type WorkoutSessionDetail,
  type WorkoutSessionExercise,
  type WorkoutSessionSet,
} from '@reset-fitness/shared';
import { supabase } from '../lib/supabase';
import { invalidateCache, readCache, staleWhileRevalidate, writeCache } from '../lib/cache';
import { todayISO, toISODate } from '../lib/dates';
import { fetchPersonalRecords } from '../services/records';
import { syncCardioAlerts } from '../services/cardioAlerts';
import { syncRestAlert } from '../services/restAlert';
import { preloadExerciseCovers } from '../services/exerciseCovers';
import { deleteRoutine, fetchMyRoutines, type RoutineSummary } from '../services/routines';
import { defaultClientConfig } from '../config/clientConfig';
import { currentTexts } from './i18nStore';
import { useAccessStore } from './accessStore';
import { useAuthStore } from './authStore';
import { useBrandingStore } from './brandingStore';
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
import type { CatalogExercise } from '../services/exerciseCatalog';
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
  exercises?: { exercise: { image_url: string | null } | null }[];
}

/** Deja guardadas las portadas de todo el programa, empezando por la etapa que toca hoy. */
function preloadProgramCovers(phases: PhaseWithDays[]): void {
  const today = todayISO();
  const current = Math.max(0, phases.findLastIndex((phase) => !!phase.starts_on && phase.starts_on <= today));
  const ordered = [...phases.slice(current), ...phases.slice(0, current)];
  void preloadExerciseCovers(ordered.flatMap((phase) => phase.days.flatMap((day) => day.workout?.exercises?.map((item) => item.exercise?.image_url) ?? [])));
}

async function syncTrainingGoal(userId: string): Promise<void> {
  const goalsStore = useGoalsStore.getState();
  await goalsStore.loadToday(userId);
  await goalsStore.syncAutoGoal(userId, 'training', 1);
}

export interface PhaseWithDays extends TrainingPhaseRow {
  days: (TrainingDayRow & { workout: WorkoutWithCover | null })[];
  /** Cuándo le toca esta etapa, si el programa tiene fecha de inicio. */
  starts_on?: string | null;
}

export interface WorkoutWithExercises extends WorkoutRow {
  // `exercise` es null en las filas de descanso (kind='rest') de intervalos.
  exercises: (WorkoutExerciseRow & { exercise: ExerciseRow | null })[];
}

const ACTIVE_SESSION_KEY = 'reset-fitness:activeSession';
const ACTIVE_INTERVAL_SESSION_KEY = 'reset-fitness:activeIntervalSession';

/** Tiempo para acomodarse antes del primer ejercicio. */
const INTERVAL_PREP_MS = 5_000;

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
  /** Lo que se adelantó a mano: no cuenta como tiempo entrenado. */
  skippedMs?: number;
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
 *   - nunca tuvo nada asignado (cliente nuevo) → el programa inicial del
 *     entrenador, que viene con los planes con entrenador.
 *   - sin conexión → el último que se supo. */
async function resolveProgramKey(): Promise<string | null> {
  const userId = useAuthStore.getState().session?.user.id;
  if (!userId) return null;
  const cacheKey = `training:program-key:${userId}`;
  const [active, everHadOne] = await Promise.all([
    supabase.rpc('get_my_active_program_key'),
    supabase.rpc('i_have_ever_had_a_program'),
  ]);
  if (active.error || everHadOne.error) return readCache<string>(cacheKey);
  const tier = useAccessStore.getState().tier;
  const withCoach = tier === 'coach' || tier === null;
  const key = active.data
    ?? (everHadOne.data || !withCoach ? null : useBrandingStore.getState().branding?.default_program_key ?? defaultClientConfig.programKey);
  void writeCache(cacheKey, key);
  return key;
}

/** El entrenamiento frenado y lo que le quedaba al descanso. */
let held: { startedAt: number; at: number; rest: ActiveSession['activeRest'] } | null = null;

function liveStateFrom(session: ActiveSession) {
  return buildLiveWorkoutState(session);
}

async function persistSession(session: ActiveSession | null): Promise<void> {
  syncRestAlert(session?.activeRest?.endsAt ?? null);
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

  /** Rutinas que armó el alumno. null = todavía no cargaron. */
  routines: RoutineSummary[] | null;

  loadProgram: () => Promise<void>;
  loadRoutines: (userId: string) => Promise<void>;
  removeRoutine: (routineId: string) => Promise<boolean>;
  loadWorkoutDetail: (workoutId: string) => Promise<void>;
  restoreActiveSession: () => Promise<void>;
  startSession: (userId: string, workoutId: string, workoutTitle: string) => Promise<void>;
  /** Entrenamiento sin rutina: los ejercicios se agregan sobre la marcha. */
  startEmptySession: (title: string) => void;
  restoreActiveIntervalSession: () => Promise<void>;
  startIntervalSession: (workoutId: string, workoutTitle: string) => void;
  updateIntervalSession: (patch: Partial<Pick<ActiveIntervalSession, 'startedAt' | 'pausedElapsedMs' | 'paused' | 'skippedMs'>>) => void;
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
  /** Frena el reloj y el descanso mientras se mira cómo se hace un ejercicio; al volver siguen donde estaban. */
  holdSession: () => void;
  releaseSession: () => void;
  /** Solo en este entrenamiento: ni el plan ni la rutina cambian. */
  addExercisesToSession: (userId: string, exercises: CatalogExercise[]) => Promise<void>;
  /** Orden, superseries y ejercicios quitados. */
  setSessionExercises: (exercises: WorkoutSessionExercise[]) => void;
  replaceExerciseInSession: (
    userId: string,
    workoutExerciseId: string,
    exercise: CatalogExercise,
  ) => Promise<void>;
  addWarmupSets: (workoutExerciseId: string) => void;
  updateSessionMeta: (data: Partial<Pick<ActiveSession, 'notes' | 'rpe'>>) => void;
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
    data: { workoutName: string; workoutType: string | null; durationSeconds: number; detail: WorkoutSessionDetail },
  ) => Promise<WorkoutLogRow | null>;
  loadRecentLogs: (userId: string) => Promise<void>;
  loadLogById: (logId: string) => Promise<WorkoutLogRow | null>;
  /** Actualiza metadata de un log ya guardado (pantalla de resumen estilo Hevy). */
  updateLogFeedback: (
    logId: string,
    userId: string,
    patch: Partial<
      Pick<
        WorkoutLogRow,
        'rpe' | 'comments' | 'performed_at' | 'gym_name' | 'visibility' | 'photo_url' | 'date' | 'workout_name' | 'distance' | 'distance_unit'
        | 'duration_min' | 'duration_seconds' | 'elapsed_seconds'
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
  routines: null,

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
          const [{ data: phases, error }, { data: programStart }] = await Promise.all([
            supabase
              .from('training_phases')
              .select('*')
              .eq('program_key', programKey)
              .eq('is_active', true)
              .order('sort_order'),
            supabase.rpc('get_my_program_start', { p_program_key: programKey }),
          ]);
          if (error) throw error;
          const starts = phaseStarts(phases, programStart ?? null);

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

          return phases.map((phase, index) => ({
            ...phase,
            starts_on: starts[index] ?? null,
            days: mappedDays.filter((d) => d.phase_id === phase.id),
          }));
        },
        (data) => {
          set({ phases: data, phasesLoading: false });
          preloadProgramCovers(data);
        },
      );
    } catch {
      set({ phasesLoading: false, phasesError: currentTexts().training.program_error });
      useUiStore.getState().showToast('error', currentTexts().training.program_error);
    }
  },

  loadRoutines: async (userId) => {
    try {
      await staleWhileRevalidate<RoutineSummary[]>(`training:routines:${userId}`, () => fetchMyRoutines(userId), (data) => set({ routines: data }));
    } catch {
      // Sin conexión y sin nada guardado: la pantalla muestra la sección vacía.
      set((state) => ({ routines: state.routines ?? [] }));
    }
  },

  removeRoutine: async (routineId) => {
    if (!(await deleteRoutine(routineId))) return false;
    set((state) => ({ routines: state.routines?.filter((routine) => routine.id !== routineId) ?? null }));
    return true;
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
      set({ detailLoading: false, detailError: currentTexts().training.workout_error });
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
    const session: ActiveIntervalSession = { workoutId, workoutTitle, startedAt: Date.now() + INTERVAL_PREP_MS, pausedElapsedMs: 0, paused: false };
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
      baseline: routineSignature(exercises),
      startedAt: Date.now(),
      exercises,
      notes: '',
      rpe: null,
      restEnabled: true,
      activeRest: null,
    };
    set({ activeSession: session });
    await persistSession(session);
    void startLiveWorkout(liveStateFrom(session));
  },

  startEmptySession: (title) => {
    const session: ActiveSession = {
      workoutId: null, workoutTitle: title, isCustomWorkout: false, startedAt: Date.now(), exercises: [],
      notes: '', rpe: null, restEnabled: true, activeRest: null,
    };
    set({ activeSession: session });
    void persistSession(session);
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

  holdSession: () => {
    const session = get().activeSession;
    if (!session || held) return;
    held = { startedAt: session.startedAt, at: Date.now(), rest: session.activeRest };
    if (!session.activeRest) return;
    // Sin descanso en curso no suena ni llega el aviso mientras se mira el video.
    const updated = clearActiveRest(session);
    set({ activeSession: updated });
    void persistSession(updated);
  },

  releaseSession: () => {
    const before = held;
    held = null;
    const session = get().activeSession;
    if (!before || session?.startedAt !== before.startedAt) return;
    const watched = Date.now() - before.at;
    const rest = before.rest && before.rest.endsAt > before.at ? { ...before.rest, endsAt: before.rest.endsAt + watched } : null;
    const updated = { ...session, startedAt: session.startedAt + watched, activeRest: session.activeRest ?? rest };
    set({ activeSession: updated });
    void persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  addExercisesToSession: async (userId, exercises) => {
    const [previousLogs, bestMarks] = await Promise.all([fetchPreviousLogs(userId), fetchBestMarks(userId, exercises.map((item) => item.id))]);
    // La sesión pudo cambiar (o terminar) mientras se traían los datos.
    const session = get().activeSession;
    if (!session) return;
    const updated = exercises
      .filter((exercise) => !session.exercises.some((item) => item.exerciseId === exercise.id))
      .reduce((current, exercise) => addExerciseToSession(current, exercise, previousLogs, bestMarks?.get(exercise.id) ?? null), session);
    set({ activeSession: updated });
    await persistSession(updated);
    void updateLiveWorkout(liveStateFrom(updated));
  },

  setSessionExercises: (exercises) => {
    const session = get().activeSession;
    if (!session) return;
    const resting = exercises.some((item) => item.workoutExerciseId === session.activeRest?.workoutExerciseId);
    const updated = { ...session, exercises, activeRest: resting ? session.activeRest : null };
    set({ activeSession: updated });
    void persistSession(updated);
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
    } catch {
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
        elapsed_seconds: durationSeconds,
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

  logIntervalWorkout: async (userId, { workoutName, workoutType, durationSeconds, detail }) => {
    try {
      const { data, error } = await supabase
        .from('workout_logs')
        .insert({
          user_id: userId,
          date: todayISO(),
          workout_name: workoutName,
          workout_type: workoutType,
          workout_id: detail.workoutId,
          duration_seconds: durationSeconds,
          duration_min: Math.max(1, Math.round(durationSeconds / 60)),
          elapsed_seconds: durationSeconds,
          completed: true,
          completed_sets: countCompletedSets(detail),
          completed_exercises: detail.exercises.map((exercise) => exercise.workoutExerciseId),
          session_detail: detail,
        })
        .select()
        .single();
      if (error) throw error;
      set({ lastSavedLog: data });
      void syncTrainingGoal(userId);
      void get().loadRecentLogs(userId);
      return data;
    } catch {
      useUiStore.getState().showToast('error', currentTexts().training.save_error);
      return null;
    }
  },

  loadRecentLogs: async (userId) => {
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
            .limit(20);
          if (error) throw error;
          return data;
        },
        (data) => set({ recentLogs: data, logsLoading: false }),
      );
    } catch {
      set({ logsLoading: false });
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
    routines: null,
    });
  },
}));
