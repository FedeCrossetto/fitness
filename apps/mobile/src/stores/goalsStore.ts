import { create } from 'zustand';
import { clientConfig } from '../config/clientConfig';
import { supabase } from '../lib/supabase';
import { staleWhileRevalidate } from '../lib/cache';
import { todayISO } from '../lib/dates';
import type { DailyGoalRow, GoalType, GoalUnit } from '../types/database';
import { currentTexts } from './i18nStore';
import { useUiStore } from './uiStore';
import { useProgressStore } from './progressStore';
import { fetchTodaySteps } from '../services/steps';
import { useWaterPrefs } from './waterPrefsStore';

function toastError(message: string): void {
  useUiStore.getState().showToast('error', message);
}

/** ¿Esta lista de metas del día está completa (y no vacía)? */
function allCompleted(goals: DailyGoalRow[]): boolean {
  return goals.length > 0 && goals.every((g) => g.completed);
}

/** Si `before` no estaba completo y `after` sí, dispara el festejo de trofeo del día. */
function maybeCelebrateTrophy(before: DailyGoalRow[], after: DailyGoalRow[]): void {
  if (!allCompleted(before) && allCompleted(after)) {
    useUiStore.getState().triggerTrophyCelebration(after.length);
  }
}

interface GoalsState {
  goals: DailyGoalRow[];
  loading: boolean;
  error: string | null;

  loadToday: (userId: string) => Promise<void>;
  createGoal: (
    userId: string,
    data: { text: string; goalType: GoalType; targetValue: number; targetUnit: GoalUnit }
  ) => Promise<boolean>;
  updateGoal: (goalId: string, data: Partial<Pick<DailyGoalRow, 'text' | 'target_value' | 'target_unit'>>) => Promise<boolean>;
  deleteGoal: (goalId: string) => Promise<boolean>;
  toggleGoal: (goalId: string) => Promise<void>;
  /** Sincroniza una meta auto-trackeable con la actividad real (vía RPC).
   * `celebrate=false` para resyncs silenciosos (ver loadToday) que no deben
   * disparar el festejo de trofeo aunque completen el día. */
  syncAutoGoal: (userId: string, goalType: GoalType, currentValue: number, celebrate?: boolean) => Promise<boolean>;
  /** Actualiza la meta de comidas según los registros del día. */
  syncMealsGoal: (userId: string, celebrate?: boolean) => Promise<boolean>;
  /** Actualiza la meta de agua según el total de hoy en Hidratación. */
  syncHydrationGoal: (userId: string, celebrate?: boolean) => Promise<boolean>;
  /** Cambia cuánta agua tomar por día: desde hoy y para los días que siguen. */
  setWaterGoal: (userId: string, goalMl: number) => Promise<boolean>;
  /** Actualiza la meta de pasos según el conteo real del dispositivo. */
  syncStepsGoal: (userId: string, celebrate?: boolean) => Promise<boolean>;
}

/** Cuánta agua hay que tomar hoy: la meta del día, la misma que muestra Inicio. */
export const waterGoalMl = (state: Pick<GoalsState, 'goals'>): number =>
  state.goals.find((g) => g.goal_type === 'hydration')?.target_value ?? useWaterPrefs.getState().goalMl ?? clientConfig.defaultHydrationGoalMl;

export const useGoalsStore = create<GoalsState>((set, get) => ({
  goals: [],
  loading: false,
  error: null,

  loadToday: async (userId) => {
    set({ loading: true, error: null });
    const date = todayISO();
    try {
      // Asegura que existan metas del día (asignaciones del coach o plantillas)
      await supabase.rpc('assign_goals_for_date', { p_user_id: userId, p_date: date });
      // Hoy el plan no tiene entrenamiento: tampoco hay meta de entrenar.
      await supabase.rpc('drop_training_goal_if_rest', { p_date: date });

      await staleWhileRevalidate<DailyGoalRow[]>(
        `goals:${userId}:${date}`,
        async () => {
          const { data, error } = await supabase
            .from('daily_goals')
            .select('*')
            .eq('user_id', userId)
            .eq('date', date)
            .order('sort_order', { ascending: true });
          if (error) throw error;
          return data;
        },
        (data) => set({ goals: data, loading: false })
      );

      // Metas auto-trackeadas: si el día se acaba de generar/resincronizar
      // (ej. el coach cambió un target), current_value puede venir en 0
      // hasta que se recalcula contra la fuente real de cada una.
      // celebrate=false: este resync es "silencioso" — pasa cada vez que se
      // abre la pantalla, así que NUNCA debe disparar el festejo de trofeo
      // (eso quedó reservado para una acción real: tocar el check, cargar
      // agua/comida, etc.). Si además dispara justo durante la transición de
      // entrada a la pantalla, abrir el modal de celebración en ese momento
      // puede chocar con la navegación en curso y cerrar la app.
      await Promise.all([
        get().syncMealsGoal(userId, false),
        get().syncHydrationGoal(userId, false),
        get().syncStepsGoal(userId, false),
      ]);
    } catch {
      set({ loading: false, error: currentTexts().goals.load_error });
      toastError(currentTexts().goals.load_error);
    }
  },

  createGoal: async (userId, { text, goalType, targetValue, targetUnit }) => {
    try {
      const { data, error } = await supabase
        .from('daily_goals')
        .insert({
          user_id: userId,
          date: todayISO(),
          text,
          goal_type: goalType,
          target_value: targetValue,
          target_unit: targetUnit,
          auto_track: goalType !== 'custom',
          sort_order: get().goals.length,
        })
        .select()
        .single();
      if (error) throw error;
      set({ goals: [...get().goals, data] });
      return true;
    } catch {
      set({ error: currentTexts().goals.create_error });
      toastError(currentTexts().goals.create_error);
      return false;
    }
  },

  updateGoal: async (goalId, data) => {
    try {
      const { data: updated, error } = await supabase
        .from('daily_goals')
        .update(data)
        .eq('id', goalId)
        .select()
        .single();
      if (error) throw error;
      set({ goals: get().goals.map((g) => (g.id === goalId ? updated : g)) });
      return true;
    } catch {
      set({ error: currentTexts().goals.update_error });
      toastError(currentTexts().goals.update_error);
      return false;
    }
  },

  deleteGoal: async (goalId) => {
    const previous = get().goals;
    set({ goals: previous.filter((g) => g.id !== goalId) });
    const { error } = await supabase.from('daily_goals').delete().eq('id', goalId);
    if (error) {
      set({ goals: previous, error: currentTexts().goals.delete_error });
      toastError(currentTexts().goals.delete_error);
      return false;
    }
    return true;
  },

  toggleGoal: async (goalId) => {
    const before = get().goals;
    const goal = before.find((g) => g.id === goalId);
    if (!goal) return;
    const completed = !goal.completed;
    const after = before.map((g) => (g.id === goalId ? { ...g, completed } : g));
    // Optimista
    set({ goals: after });
    const { error } = await supabase.from('daily_goals').update({ completed }).eq('id', goalId);
    if (error) {
      set({ goals: get().goals.map((g) => (g.id === goalId ? { ...g, completed: !completed } : g)) });
      toastError(currentTexts().goals.update_error);
      return;
    }
    maybeCelebrateTrophy(before, after);
  },

  syncAutoGoal: async (userId, goalType, currentValue, celebrate = true) => {
    try {
      const before = get().goals;
      const { data, error } = await supabase.rpc('update_goal_progress', {
        p_user_id: userId,
        p_date: todayISO(),
        p_goal_type: goalType,
        p_current_value: currentValue,
      });
      if (error) throw error;
      if (data && data.length > 0) {
        const after = before.map((g) => {
          const hit = data.find((d) => d.goal_id === g.id);
          return hit ? { ...g, current_value: currentValue, completed: hit.is_now_completed } : g;
        });
        set({ goals: after });
        if (celebrate) maybeCelebrateTrophy(before, after);
        return data.some((d) => !d.was_completed && d.is_now_completed);
      }
      return false;
    } catch {
      return false;
    }
  },

  syncMealsGoal: async (userId, celebrate = true) => {
    const date = todayISO();
    try {
      const { data, error } = await supabase
        .from('meal_logs')
        .select('meal_type')
        .eq('user_id', userId)
        .eq('date', date);
      if (error) throw error;
      const count = new Set((data ?? []).map((r) => r.meal_type)).size;
      return get().syncAutoGoal(userId, 'meals', count, celebrate);
    } catch {
      return false;
    }
  },

  syncHydrationGoal: async (userId, celebrate = true) => {
    try {
      await useProgressStore.getState().loadHydration(userId);
      const totalMl = useProgressStore.getState().hydrationToday?.total_ml ?? 0;
      return get().syncAutoGoal(userId, 'hydration', totalMl, celebrate);
    } catch {
      return false;
    }
  },

  setWaterGoal: async (userId, goalMl) => {
    const { error } = await supabase.rpc('set_water_goal', { p_goal_ml: goalMl, p_date: todayISO() });
    if (error) {
      toastError(currentTexts().goals.update_error);
      return false;
    }
    useWaterPrefs.getState().set({ goalMl });
    set({ goals: get().goals.map((g) => (g.goal_type === 'hydration' ? { ...g, target_value: goalMl } : g)) });
    // Con otra meta, lo que ya tomó hoy puede alcanzar o dejar de alcanzar.
    await get().syncHydrationGoal(userId, false);
    return true;
  },

  syncStepsGoal: async (userId, celebrate = true) => {
    try {
      // Mismo gate que useStepsAutoSync: sin Salud/Health Connect conectado
      // no hay de dónde leer pasos reales.
      if (!useProgressStore.getState().healthConnected) return false;
      const steps = await fetchTodaySteps(true);
      if (steps === null) return false;
      useProgressStore.getState().setSteps(steps);
      return get().syncAutoGoal(userId, 'steps', steps, celebrate);
    } catch {
      return false;
    }
  },
}));
