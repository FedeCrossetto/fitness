import { Asset } from 'expo-asset';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  areLiveActivitiesEnabled,
  startLiveActivity,
  updateLiveActivity,
  stopLiveActivity,
} from '../../modules/activity-controller';
import { exerciseImage } from '../lib/exerciseImage';
import { palette } from '../theme/colors';

/**
 * Presencia del entrenamiento en curso fuera de la app (pantalla bloqueada /
 * segundo plano).
 *
 * - iOS: Live Activity real (ActivityKit + widget SwiftUI) → tarjeta de lock
 *   screen e isla dinámica con timer. Implementada en el módulo nativo
 *   `modules/activity-controller`. Solo corre en dev build / release, NO en Expo Go.
 * - Android: notificación *ongoing* (sticky) que queda fija mientras dura la
 *   sesión y se actualiza con el progreso.
 */

import {
  liveCompletedCount,
  liveTotalSets,
  resolveLiveActivityFocus,
  type ActiveSession,
} from '../lib/trainingSession';

export interface LiveWorkoutState {
  workoutTitle: string;
  /** epoch ms de inicio */
  startedAt: number;
  completed: number;
  total: number;
  exerciseName: string;
  currentSet: number;
  exerciseSetCount: number;
  weightKg: number | null;
  reps: number | null;
  imageUrl: string | null;
}

export function buildLiveWorkoutState(session: ActiveSession): LiveWorkoutState {
  const focus = resolveLiveActivityFocus(session);
  return {
    workoutTitle: session.workoutTitle,
    startedAt: session.startedAt,
    completed: liveCompletedCount(session),
    total: liveTotalSets(session),
    ...focus,
  };
}

const WORKOUT_NOTIFICATION_ID = 'reset-fitness:live-workout';
const WORKOUT_CHANNEL_ID = 'workout';
const BRAND_COLOR = palette.scale600;

let channelReady = false;
let active = false;

/** La imagen del ejercicio como archivo del teléfono, que es lo que puede leer el módulo nativo. Se busca una vez. */
const images = new Map<string, Promise<string | null>>();
function imageFile(url: string | null): Promise<string | null> {
  if (!url || !areLiveActivitiesEnabled()) return Promise.resolve(null);
  let file = images.get(url);
  if (!file) {
    const source = exerciseImage(url);
    const asset = typeof source === 'number' ? Asset.fromModule(source) : Asset.fromURI(source.uri);
    file = asset.downloadAsync().then((ready) => ready.localUri, () => {
      images.delete(url);
      return null;
    });
    images.set(url, file);
  }
  return file;
}

/** De a uno y en orden: la imagen puede tardar, y el último cambio tiene que quedar. */
let queue: Promise<void> = Promise.resolve();
function inOrder(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task, task);
  return queue;
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android' || channelReady) return;
  await Notifications.setNotificationChannelAsync(WORKOUT_CHANNEL_ID, {
    name: 'Entrenamiento en curso',
    importance: Notifications.AndroidImportance.LOW,
    lightColor: BRAND_COLOR,
    showBadge: false,
    enableVibrate: false,
    sound: null,
  });
  channelReady = true;
}

function describe(state: LiveWorkoutState): string {
  const minutes = Math.max(0, Math.floor((Date.now() - state.startedAt) / 60000));
  const time = minutes >= 1 ? `${minutes} min` : 'Recién empezó';
  const setLine = state.weightKg != null && state.reps != null
    ? `${state.weightKg} kg x ${state.reps}`
    : state.exerciseName;
  return `${time} · ${setLine}`;
}

async function present(state: LiveWorkoutState): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: WORKOUT_NOTIFICATION_ID,
    content: {
      title: state.workoutTitle || 'Entrenamiento en curso',
      body: describe(state),
      sticky: true,
      autoDismiss: false,
      color: BRAND_COLOR,
      sound: false,
    },
    trigger: { channelId: WORKOUT_CHANNEL_ID },
  });
}

export function startLiveWorkout(state: LiveWorkoutState): Promise<void> {
  active = true;
  return inOrder(() => start(state));
}

async function start(state: LiveWorkoutState): Promise<void> {
  if (!active) return;
  try {
    if (Platform.OS === 'ios') {
      await startLiveActivity({
        workoutTitle: state.workoutTitle || 'Entrenamiento',
        startedAt: Math.floor(state.startedAt / 1000),
        completed: state.completed,
        total: state.total,
        exerciseName: state.exerciseName,
        currentSet: state.currentSet,
        exerciseSetCount: state.exerciseSetCount,
        weightKg: state.weightKg,
        reps: state.reps,
        imageUri: await imageFile(state.imageUrl),
      });
    } else if (Platform.OS === 'android') {
      await present(state);
    }
  } catch {
    active = false;
  }
}

export function updateLiveWorkout(state: LiveWorkoutState): Promise<void> {
  return inOrder(() => update(state));
}

async function update(state: LiveWorkoutState): Promise<void> {
  if (!active) return;
  try {
    if (Platform.OS === 'ios') {
      await updateLiveActivity({
        completed: state.completed,
        total: state.total,
        exerciseName: state.exerciseName,
        currentSet: state.currentSet,
        exerciseSetCount: state.exerciseSetCount,
        weightKg: state.weightKg,
        reps: state.reps,
        imageUri: await imageFile(state.imageUrl),
      });
    } else if (Platform.OS === 'android') {
      await present(state);
    }
  } catch {
    // mantener la sesión aunque falle el refresco de la presencia externa
  }
}

export function endLiveWorkout(): Promise<void> {
  active = false;
  return inOrder(end);
}

async function end(): Promise<void> {
  // Mientras esperaba su turno empezó otro entrenamiento: su tarjeta es la que vale.
  if (active) return;
  if (Platform.OS === 'ios') {
    await stopLiveActivity().catch(() => undefined);
    return;
  }
  if (Platform.OS === 'android') {
    await Notifications.dismissNotificationAsync(WORKOUT_NOTIFICATION_ID).catch(() => undefined);
    await Notifications.cancelScheduledNotificationAsync(WORKOUT_NOTIFICATION_ID).catch(() => undefined);
  }
}
