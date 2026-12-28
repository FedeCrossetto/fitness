import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  cardioKindLabel,
  en,
  es,
  formatCardioDuration,
  formatCardioTarget,
  upcomingCardioTransitions,
  type CardioSegment,
  type CardioSessionState,
  type CardioSport,
} from '@reset-fitness/shared';
import { useI18nStore } from '../stores/i18nStore';

/**
 * Avisos de cambio de paso con el teléfono bloqueado. Los pasos por tiempo
 * tienen hora de fin conocida, así que se programan como notificaciones
 * locales y se rehacen cada vez que cambia el paso o se pausa.
 */
const PREFIX = 'cardio-step-';
const CHANNEL_ID = 'cardio-steps';
export const CARDIO_STEP_NOTIFICATION = 'cardio_step';

let scheduled: string[] = [];
let queue: Promise<void> = Promise.resolve();

export function syncCardioAlerts(session: { state: CardioSessionState; segments: CardioSegment[]; sport: CardioSport } | null): void {
  // En cola: dos cambios seguidos no pueden pisarse cancelando y programando a la vez.
  queue = queue.then(() => apply(session)).catch(() => undefined);
}

async function apply(session: Parameters<typeof syncCardioAlerts>[0]): Promise<void> {
  if (Platform.OS === 'web') return;
  const previous = scheduled;
  scheduled = [];
  await Promise.all(previous.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
  if (!session) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Pasos de cardio',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
    });
  }
  const language = useI18nStore.getState().language;
  const t = (language === 'en' ? en : es).cardio;
  for (const { at, nextIndex } of upcomingCardioTransitions(session.state, session.segments)) {
    if (at <= Date.now()) continue;
    const next = session.segments[nextIndex];
    const identifier = `${PREFIX}${nextIndex}`;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: next ? next.note ?? cardioKindLabel(next.kind, session.sport, language) : t.notif_end,
        body: next
          ? [formatCardioDuration(next.duration, language), formatCardioTarget(next.target, language)].filter(Boolean).join(' · ')
          : session.state.workoutTitle,
        sound: 'default',
        data: { type: CARDIO_STEP_NOTIFICATION },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
    });
    scheduled.push(identifier);
  }
}
