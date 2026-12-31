import { useEffect } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { todayISO } from '../lib/dates';
import { cancelReminder } from '../services/notifications';
import { cancelWaterReminders, syncWaterReminders } from '../services/waterReminders';
import { useGoalsStore, waterGoalMl } from '../stores/goalsStore';
import { useI18nStore } from '../stores/i18nStore';
import { useProgressStore } from '../stores/progressStore';
import { useWaterPrefs } from '../stores/waterPrefsStore';

const OLD_REMINDER = 'reset-fitness:reminder:agua';

/** Mantiene los avisos de agua al día: cada carga, cambio de meta o de horario los vuelve a calcular. */
export function useWaterReminders(userId: string | undefined): void {
  const goalMl = useGoalsStore(waterGoalMl);
  const log = useProgressStore((s) => s.hydrationToday);
  const { enabled, from, to, drinks } = useWaterPrefs();
  const language = useI18nStore((s) => s.language);

  // El aviso fijo de las 10:00 que existía antes pasa a ser este.
  useEffect(() => {
    void AsyncStorage.getItem(OLD_REMINDER).then(async (value) => {
      if (value === null) return;
      await cancelReminder(OLD_REMINDER);
      await AsyncStorage.removeItem(OLD_REMINDER);
      if (value === 'true') useWaterPrefs.getState().set({ enabled: true });
    }).catch(() => undefined);
  }, []);

  useEffect(() => (userId ? cancelWaterReminders : undefined), [userId]);

  useEffect(() => {
    if (!userId || !log || log.date !== todayISO()) return;
    const saved = log.updated_at ? Date.parse(log.updated_at) : NaN;
    useWaterPrefs.getState().track(log.date, log.total_ml, Math.min(Date.now(), Number.isNaN(saved) ? Date.now() : saved));
  }, [userId, log]);

  useEffect(() => {
    if (!userId) return;
    syncWaterReminders();
    // Al volver puede ser otro día, o haber cambiado el permiso.
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') syncWaterReminders(); });
    return () => subscription.remove();
  }, [userId, goalMl, enabled, from, to, drinks, language]);
}
