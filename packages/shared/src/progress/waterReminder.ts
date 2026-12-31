/**
 * Recordatorio de agua: el próximo aviso sale de la última carga y de lo que falta para la meta,
 * repartido hasta la hora de cierre. Se arma con anticipación porque con la app cerrada no se puede recalcular.
 */
const MINUTE = 60_000;
const GLASS_ML = 250;
/** Menos de una hora cansa; más de dos horas y media deja demasiado para el final. */
const MIN_GAP = 60;
const MAX_GAP = 150;
/** Sin respuesta, los avisos se van espaciando. */
const IGNORED_FACTOR = 1.5;
const MAX_IGNORED_GAP = 240;
/** Con un aviso por hora como mínimo, son 500 ml por hora: menos de lo que elimina un riñón sano (500 a 1000). */
const MAX_DRINK_ML = 500;
const MIN_DRINK_ML = 150;

export const WATER_GOAL_MIN = 1000;
export const WATER_GOAL_MAX = 5000;
export const WATER_GOAL_STEP = 250;

/** Referencia de EFSA para adultos: 2,5 L (hombres) y 2 L (mujeres) de agua total, el 80 % en bebidas. */
export const recommendedWaterMl = (sex: string | null | undefined): number => (sex === 'female' ? 1600 : 2000);

/** Suma o resta un paso y cae siempre en un número redondo. */
export function stepWaterGoal(goalMl: number, direction: 1 | -1): number {
  const steps = goalMl / WATER_GOAL_STEP;
  const next = (direction > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1) * WATER_GOAL_STEP;
  return Math.min(WATER_GOAL_MAX, Math.max(WATER_GOAL_MIN, next));
}

export interface WaterDrink {
  /** Total del día después de esa carga. */
  totalMl: number;
  at: number;
}

/** Anota la hora de cada carga. Si se corrige el total, vuelve a valer la carga anterior. */
export function trackWaterDrinks(drinks: WaterDrink[], totalMl: number, at: number): WaterDrink[] {
  const last = drinks[drinks.length - 1];
  if (totalMl === (last?.totalMl ?? 0)) return drinks;
  if (totalMl > (last?.totalMl ?? 0)) return [...drinks, { totalMl, at }];
  return drinks.filter((drink) => drink.totalMl <= totalMl);
}

export interface WaterReminderInput {
  now: number;
  /** Última carga de hoy. null = todavía no tomó nada. */
  lastDrinkAt: number | null;
  totalMl: number;
  goalMl: number;
  /** Horario de los avisos, en minutos desde la medianoche. */
  from: number;
  to: number;
}

export interface WaterReminder {
  at: number;
  /** Cuánto conviene tomar en ese momento. */
  ml: number;
  leftMl: number;
  /** Minutos desde la última carga. null = es un día sin cargas. */
  sinceMinutes: number | null;
  /** El primero de un día sin cargas. */
  opening: boolean;
}

function timeOfDay(now: number, days: number, minutes: number): number {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  date.setHours(Math.floor(minutes / 60), minutes % 60);
  return date.getTime();
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function dayReminders(start: number, end: number, lastDrinkAt: number | null, leftMl: number): WaterReminder[] {
  if (leftMl <= 0 || end <= start) return [];
  const reference = Math.max(lastDrinkAt ?? start, start);
  const gap = clamp((end - reference) / MINUTE / Math.ceil(leftMl / GLASS_ML), MIN_GAP, MAX_GAP);
  const reminders: WaterReminder[] = [];
  let wait = gap;
  let at = lastDrinkAt === null ? start : reference + gap * MINUTE;
  while (at <= end) {
    const chances = Math.floor((end - at) / MINUTE / gap) + 1;
    reminders.push({
      at: Math.round(at / MINUTE) * MINUTE,
      ml: Math.min(leftMl, clamp(Math.round(leftMl / chances / 50) * 50, MIN_DRINK_ML, MAX_DRINK_ML)),
      leftMl,
      sinceMinutes: lastDrinkAt === null ? null : Math.round((at - lastDrinkAt) / MINUTE),
      opening: lastDrinkAt === null && reminders.length === 0,
    });
    if (reminders.length > 1 || lastDrinkAt !== null) wait = Math.min(wait * IGNORED_FACTOR, MAX_IGNORED_GAP);
    at += wait * MINUTE;
  }
  return reminders;
}

/** Avisos de hoy y de los días que siguen, por si la app no se abre. Cada carga los vuelve a calcular. */
export function planWaterReminders({ now, lastDrinkAt, totalMl, goalMl, from, to }: WaterReminderInput, daysAhead = 2): WaterReminder[] {
  const reminders: WaterReminder[] = [];
  for (let day = 0; day <= daysAhead; day++) {
    const today = day === 0;
    reminders.push(...dayReminders(timeOfDay(now, day, from), timeOfDay(now, day, to), today ? lastDrinkAt : null, today ? goalMl - totalMl : goalMl));
  }
  return reminders.filter((reminder) => reminder.at > now);
}
