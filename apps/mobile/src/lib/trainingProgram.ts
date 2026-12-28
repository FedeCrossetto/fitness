import type { WorkoutLogRow, WorkoutRow } from '../types/database';
import type { PhaseWithDays } from '../stores/trainingStore';
import { addDays, todayISO } from './dates';

/** Rutina personalizada del alumno (no forma parte del plan del entrenador). */
export function isCustomWorkout(workout: Pick<WorkoutRow, 'client_id'>, userId?: string | null): boolean {
  return userId != null && workout.client_id === userId;
}

export type DayWithPhase = PhaseWithDays['days'][number] & { phase: PhaseWithDays };

/** day_of_week: 0=Lunes .. 6=Domingo (convención de la DB). */
export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Índice de hoy en la convención de la DB. */
export function todayWeekdayIndex(): number {
  return weekdayIndex(todayISO());
}

/** 0=Lunes .. 6=Domingo de una fecha YYYY-MM-DD. */
export function weekdayIndex(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return (new Date(y!, m! - 1, d!).getDay() + 6) % 7;
}

/** Día de semana asignado, o el texto alternativo si no tiene uno fijo. */
export function dayLabel(day: { day_of_week: number | null }, fallback: string): string {
  return (day.day_of_week != null ? WEEKDAYS[day.day_of_week] : null) ?? fallback;
}

/**
 * Rutinas completadas ESTA semana (desde el lunes): el plan es un ciclo
 * semanal, un registro viejo no puede dejar el día como hecho.
 * Se identifican por id, porque varias rutinas pueden llamarse igual (ej.
 * "Full Body" lunes, miércoles y sábado); el nombre queda solo para registros
 * que no están vinculados a una rutina.
 */
export function getCompletedThisWeek(logs: WorkoutLogRow[]): Set<string> {
  const weekStart = addDays(todayISO(), -todayWeekdayIndex());
  return new Set(
    logs.filter((l) => l.completed && l.date >= weekStart).map((l) => l.workout_id ?? l.workout_name),
  );
}

export function isTrainableDay(day: PhaseWithDays['days'][number]): boolean {
  return day.day_type !== 'descanso' && day.workout != null;
}

export function isCardioDay(day: PhaseWithDays['days'][number]): boolean {
  return day.day_type === 'cardio' && day.workout != null;
}

export function isRestDay(day: PhaseWithDays['days'][number]): boolean {
  return day.day_type === 'descanso' || day.workout == null;
}

export function flattenDays(phases: PhaseWithDays[]): DayWithPhase[] {
  return phases.flatMap((phase) => phase.days.map((day) => ({ ...day, phase })));
}

export function getTrainableDays(phases: PhaseWithDays[]): DayWithPhase[] {
  return flattenDays(phases).filter(isTrainableDay);
}

export function isDayCompleted(
  day: PhaseWithDays['days'][number],
  completedNames: Set<string>,
): boolean {
  return Boolean(day.workout && (completedNames.has(day.workout.id) || completedNames.has(day.workout.title)));
}

/** El entreno que toca: el de hoy, si no el próximo de la semana, si no el primero pendiente. */
export function getNextWorkoutDay(
  phases: PhaseWithDays[],
  completedNames: Set<string>,
): DayWithPhase | null {
  const pending = getTrainableDays(phases).filter((day) => !isDayCompleted(day, completedNames));
  const today = todayWeekdayIndex();
  const upcoming = pending
    .filter((d) => d.day_of_week != null && d.day_of_week >= today)
    .sort((a, b) => a.day_of_week! - b.day_of_week!);
  return upcoming[0] ?? pending[0] ?? null;
}

export function getPhaseProgress(
  phase: PhaseWithDays,
  completedNames: Set<string>,
): number {
  const trainable = phase.days.filter(isTrainableDay);
  if (trainable.length === 0) return 0;
  const done = trainable.filter((day) => isDayCompleted(day, completedNames)).length;
  return done / trainable.length;
}

export function getProgramStats(phases: PhaseWithDays[], completedNames: Set<string>) {
  const trainable = getTrainableDays(phases);
  const completedCount = trainable.filter((day) => isDayCompleted(day, completedNames)).length;
  const totalDays = phases.reduce((sum, phase) => sum + phase.days.length, 0);
  return {
    phaseCount: phases.length,
    totalDays,
    trainableCount: trainable.length,
    completedCount,
    progress: trainable.length > 0 ? completedCount / trainable.length : 0,
    allCompleted: trainable.length > 0 && completedCount >= trainable.length,
  };
}
