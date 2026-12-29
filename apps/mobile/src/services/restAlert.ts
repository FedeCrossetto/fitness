import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { en, es, type Translations } from '@reset-fitness/shared';
import { useI18nStore } from '../stores/i18nStore';
import { useWorkoutPrefs } from '../stores/workoutPrefsStore';

interface EndAlert {
  id: string;
  /** Con la app abierta avisa la pantalla, así que la notificación con este tipo no se muestra. */
  type: string;
  channel: string;
  title: (t: Translations) => string;
  enabled?: () => boolean;
}

/** Aviso programado para cuando termina una cuenta regresiva con el teléfono bloqueado. null = cancelarlo. */
function createEndAlert({ id, type, channel, title, enabled }: EndAlert): (endsAt: number | null) => void {
  let scheduledFor: number | null = null;
  let queue: Promise<void> = Promise.resolve();

  const apply = async (endsAt: number | null): Promise<void> => {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
    if (!endsAt || endsAt <= Date.now() || enabled?.() === false) return;
    if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(id, { name: channel, importance: Notifications.AndroidImportance.HIGH, sound: 'default', enableVibrate: true });
    }
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title: title(useI18nStore.getState().language === 'en' ? en : es), sound: 'default', data: { type } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: id },
    });
  };

  return (endsAt) => {
    if (Platform.OS === 'web' || endsAt === scheduledFor) return;
    scheduledFor = endsAt;
    queue = queue.then(() => apply(endsAt)).catch(() => undefined);
  };
}

export const syncRestAlert = createEndAlert({
  id: 'rest-end',
  type: 'rest_end',
  channel: 'Descanso',
  title: (t) => t.training.rest_done,
  enabled: () => useWorkoutPrefs.getState().restNotification,
});

/** Fin del timer de una meta (meditar, estirar…). */
export const syncGoalAlert = createEndAlert({ id: 'goal-end', type: 'goal_end', channel: 'Metas', title: (t) => t.goals.timer_done });
