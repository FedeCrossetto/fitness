import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { i, planWaterReminders, type WaterReminder } from '@reset-fitness/shared';
import { todayISO } from '../lib/dates';
import { decimal } from '../lib/number';
import { currentTexts } from '../stores/i18nStore';
import { waterGoalMl, useGoalsStore } from '../stores/goalsStore';
import { useWaterPrefs } from '../stores/waterPrefsStore';

const PREFIX = 'water-';
const CHANNEL_ID = 'water';
export const WATER_NOTIFICATION = 'water';

/** Lo que corresponde avisar desde ahora, según la última carga y lo que falta. */
export function upcomingWaterReminders(): WaterReminder[] {
  const { enabled, from, to, date, drinks } = useWaterPrefs.getState();
  if (!enabled) return [];
  const last = date === todayISO() ? drinks[drinks.length - 1] : undefined;
  return planWaterReminders({ now: Date.now(), lastDrinkAt: last?.at ?? null, totalMl: last?.totalMl ?? 0, goalMl: waterGoalMl(useGoalsStore.getState()), from, to });
}

/** "45 min", "2 h", "1 h 40 min". */
export function waterWait(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
}

let queue: Promise<void> = Promise.resolve();
let applied = '';

/** Deja programados en el teléfono los próximos avisos. Se llama con cada carga y cada cambio de la meta o del horario. */
export function syncWaterReminders(): void {
  if (Platform.OS === 'web') return;
  // En cola: dos cargas seguidas no pueden pisarse cancelando y programando a la vez.
  queue = queue.then(apply).catch(() => { applied = ''; });
}

/** Al cerrar sesión: este teléfono deja de avisar. */
export function cancelWaterReminders(): void {
  if (Platform.OS === 'web') return;
  queue = queue.then(clearScheduled).catch(() => undefined);
}

async function clearScheduled(): Promise<void> {
  applied = '';
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(pending.filter((n) => n.identifier.startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

async function apply(): Promise<void> {
  const t = currentTexts().hydration;
  const allowed = (await Notifications.getPermissionsAsync()).status === 'granted';
  const reminders = allowed ? upcomingWaterReminders() : [];
  const key = JSON.stringify([t.reminder_title, reminders]);
  if (key === applied) return;
  await clearScheduled();
  if (Platform.OS === 'android' && reminders.length) {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: t.reminder_channel, importance: Notifications.AndroidImportance.DEFAULT, sound: 'default' });
  }
  for (const { at, ml, leftMl, sinceMinutes, opening } of reminders) {
    const values = { ml, left: decimal(leftMl / 1000, 2), time: waterWait(sinceMinutes ?? 0) };
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${at}`,
      content: { title: t.reminder_title, body: i(opening ? t.reminder_first : sinceMinutes === null ? t.reminder_none : t.reminder_body, values), sound: 'default', data: { type: WATER_NOTIFICATION } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
    });
  }
  applied = key;
}
