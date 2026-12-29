import { supabase } from '../lib/supabase';
import { addDays, todayISO } from '../lib/dates';
import { currentTexts } from '../stores/i18nStore';
import { getTrophyStats } from './trophies';

export interface StreakInfo {
  current: number;
  /** Días activos de los últimos 7 (para visualización semanal) */
  lastWeek: boolean[];
}

export interface Achievement {
  key: string;
  title: string;
  description: string;
  achieved: boolean;
  icon: string;
}

/** Racha = días consecutivos (hasta hoy) con al menos un workout_log o meal_log. */
export async function computeStreak(userId: string): Promise<StreakInfo> {
  const since = addDays(todayISO(), -60);
  const [workoutsRes, mealsRes] = await Promise.all([
    supabase.from('workout_logs').select('date').eq('user_id', userId).gte('date', since),
    supabase.from('meal_logs').select('date').eq('user_id', userId).gte('date', since),
  ]);

  const activeDays = new Set<string>([
    ...(workoutsRes.data ?? []).map((r) => r.date),
    ...(mealsRes.data ?? []).map((r) => r.date),
  ]);

  let current = 0;
  let cursor = todayISO();
  // Si hoy todavía no registró nada, la racha cuenta desde ayer.
  if (!activeDays.has(cursor)) cursor = addDays(cursor, -1);
  while (activeDays.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  const lastWeek: boolean[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    lastWeek.push(activeDays.has(addDays(todayISO(), -i)));
  }

  return { current, lastWeek };
}

export async function computeAchievements(userId: string): Promise<Achievement[]> {
  const [workoutsRes, mealsRes, hydrationRes, streak, trophyStats] = await Promise.all([
    supabase.from('workout_logs').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('meal_logs').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('hydration_logs').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    computeStreak(userId),
    getTrophyStats(userId),
  ]);

  const workouts = workoutsRes.count ?? 0;
  const meals = mealsRes.count ?? 0;
  const hydrationDays = hydrationRes.count ?? 0;
  const wonToday = trophyStats.dates.includes(todayISO());

  const t = currentTexts().achievements;
  return ([
    ['trophy_today', wonToday, 'trophy'],
    ['first_trophy', trophyStats.total >= 1, 'trophy'],
    ['trophy_7', trophyStats.total >= 7, 'trophy'],
    ['trophy_30', trophyStats.total >= 30, 'medal'],
    ['trophy_streak_3', trophyStats.currentStreak >= 3, 'flame'],
    ['trophy_streak_7', trophyStats.currentStreak >= 7, 'flame'],
    ['first_workout', workouts >= 1, 'barbell'],
    ['ten_workouts', workouts >= 10, 'barbell'],
    ['first_meal', meals >= 1, 'restaurant'],
    ['fifty_meals', meals >= 50, 'nutrition'],
    ['hydration_week', hydrationDays >= 7, 'water'],
    ['streak_3', streak.current >= 3, 'flash'],
    ['streak_7', streak.current >= 7, 'flash'],
  ] as const).map(([key, achieved, icon]) => ({
    key,
    title: t[key],
    description: key === 'trophy_today' && wonToday ? t.won_today : t[`${key}_sub` as const],
    achieved,
    icon,
  }));
}
