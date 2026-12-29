import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { en, es } from '@reset-fitness/shared';
import { useI18nStore } from '../stores/i18nStore';
import { useWorkoutPrefs } from '../stores/workoutPrefsStore';

const ID = 'rest-end';
/** Con la app abierta avisa la barra de descanso, así que esta notificación no se muestra. */
export const REST_NOTIFICATION = 'rest_end';

let scheduledFor: number | null = null;
let queue: Promise<void> = Promise.resolve();

/** Programa el aviso de fin de descanso con el teléfono bloqueado. null = cancelarlo. */
export function syncRestAlert(endsAt: number | null): void {
  if (Platform.OS === 'web' || endsAt === scheduledFor) return;
  scheduledFor = endsAt;
  queue = queue.then(() => apply(endsAt)).catch(() => undefined);
}

async function apply(endsAt: number | null): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => undefined);
  if (!endsAt || endsAt <= Date.now() || !useWorkoutPrefs.getState().restNotification) return;
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ID, { name: 'Descanso', importance: Notifications.AndroidImportance.HIGH, sound: 'default', enableVibrate: true });
  }
  const t = useI18nStore.getState().language === 'en' ? en : es;
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: { title: t.training.rest_done, sound: 'default', data: { type: REST_NOTIFICATION } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: ID },
  });
}
