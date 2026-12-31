import { phaseIndexOn } from '@reset-fitness/shared';
import type { WorkoutLogRow, WorkoutRow } from '../types/database';
import type { PhaseWithDays } from '../stores/trainingStore';
import { addDays, todayISO } from './dates';

/** Rutina personalizada del alumno (no forma parte del plan del entrenador). */
export function isCustomWorkout(workout: Pick<WorkoutRow, 'client_id'>, userId?: string | null): boolean {
  return userId != null && workout.client_id === userId;
}

type Day = PhaseWithDays['days'][number];

/** Índice de hoy en la convención de la DB. */
export function todayWeekdayIndex(): number {
  return weekdayIndex(todayISO());
}

/** 0=Lunes .. 6=Domingo de una fecha YYYY-MM-DD. */
export function weekdayIndex(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return (new Date(y!, m! - 1, d!).getDay() + 6) % 7;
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

export function isTrainableDay(day: Day): boolean {
  return day.day_type !== 'descanso' && day.workout != null;
}

/** Los intervalos tienen su propio cronómetro, aunque el día esté marcado como cardio. */
export function isCardioDay(day: Day): boolean {
  return day.day_type === 'cardio' && day.workout != null && day.workout.format !== 'interval';
}

export function isRestDay(day: Day): boolean {
  return day.day_type === 'descanso' || day.workout == null;
}

export function isDayCompleted(
  day: Day,
  completedNames: Set<string>,
): boolean {
  return Boolean(day.workout && (completedNames.has(day.workout.id) || completedNames.has(day.workout.title)));
}

/** La etapa en curso: la que toca por fecha; si el plan no tiene fechas, la del último entreno que se hizo o la primera. */
export function getCurrentPhase(phases: PhaseWithDays[], logs: WorkoutLogRow[]): PhaseWithDays | null {
  const dated = phaseIndexOn(phases.map((phase) => phase.starts_on ?? null), todayISO());
  if (dated !== null) return phases[dated] ?? null;
  for (const { workout_id: id, completed } of logs) {
    const phase = id && completed ? phases.find((p) => p.days.some((day) => day.workout?.id === id)) : null;
    if (phase) return phase;
  }
  return phases[0] ?? null;
}

/** El entreno que toca en una etapa: el de hoy, si no el próximo de la semana, si no el primero pendiente. */
export function getNextWorkoutDay(phase: PhaseWithDays | null, completedNames: Set<string>): Day | null {
  const pending = (phase?.days ?? []).filter((day) => isTrainableDay(day) && !isDayCompleted(day, completedNames));
  const today = todayWeekdayIndex();
  const upcoming = pending
    .filter((d) => d.day_of_week != null && d.day_of_week >= today)
    .sort((a, b) => a.day_of_week! - b.day_of_week!);
  return upcoming[0] ?? pending[0] ?? null;
}
