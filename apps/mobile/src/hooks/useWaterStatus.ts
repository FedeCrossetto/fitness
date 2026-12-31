import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { i } from '@reset-fitness/shared';
import { addDays, formatTime, toISODate, todayISO } from '../lib/dates';
import { getNotificationPermissionStatus } from '../services/notifications';
import { upcomingWaterReminders } from '../services/waterReminders';
import { useGoalsStore, waterGoalMl } from '../stores/goalsStore';
import { useTranslation } from '../stores/i18nStore';
import { useWaterPrefs } from '../stores/waterPrefsStore';

/** Cuándo llega el próximo aviso de agua, en palabras. null = apagado o sin permiso. */
export function useWaterStatus(): { text: string | null; blocked: boolean; refresh: () => void } {
  const { t } = useTranslation();
  // Se vuelve a calcular con cada carga, cambio de meta o de horario.
  useGoalsStore(waterGoalMl);
  useWaterPrefs();
  const [permission, setPermission] = useState<string | null>(null);
  const refresh = useCallback(() => { void getNotificationPermissionStatus().then(setPermission).catch(() => undefined); }, []);
  useFocusEffect(useCallback(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => subscription.remove();
  }, [refresh]));

  const next = permission === 'granted' ? upcomingWaterReminders()[0] : undefined;
  let text: string | null = null;
  if (next) {
    const at = new Date(next.at);
    const day = toISODate(at) === todayISO() ? t.hydration.next_today : toISODate(at) === addDays(todayISO(), 1) ? t.hydration.next_tomorrow : null;
    if (day) text = i(day, { time: formatTime(at.toISOString()), ml: next.ml });
  }
  return { text, blocked: permission === 'denied', refresh };
}
