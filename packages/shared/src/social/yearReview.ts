import type { WorkoutSessionExercise } from '../training/workoutSession';
import { isWorkingSet } from '../training/records';
import { countRecords } from './social';
import { weekIndex } from './weekStreak';

/** Primer año que tiene resumen. */
export const YEAR_REVIEW_FROM = 2027;
const FIRST_DAY = 17;

/** El resumen se muestra solo del 17 al 31 de diciembre. Devuelve el año, o null si no toca. */
export function yearReviewFor(today: Date): number | null {
  const year = today.getFullYear();
  return year >= YEAR_REVIEW_FROM && today.getMonth() === 11 && today.getDate() >= FIRST_DAY ? year : null;
}

export interface YearReviewLog {
  date: string;
  seconds: number;
  volumeKg: number;
  distanceKm: number;
  exercises: WorkoutSessionExercise[];
}

export interface YearReview {
  year: number;
  workouts: number;
  seconds: number;
  volumeKg: number;
  distanceKm: number;
  reps: number;
  sets: number;
  records: number;
  days: string[];
  bestStreakWeeks: number;
  /** Entrenamientos por mes, enero a diciembre. */
  months: number[];
  bestMonth: number;
  /** 0 = domingo. */
  bestWeekday: number;
  topExercises: { id: string; name: string; sets: number }[];
  heaviest: { name: string; weightKg: number; reps: number } | null;
}

function maxIndex(values: number[]): number {
  return values.indexOf(Math.max(...values));
}

export function buildYearReview(year: number, all: YearReviewLog[]): YearReview | null {
  const logs = all.filter((log) => log.date.startsWith(`${year}-`));
  if (logs.length === 0) return null;
  const months = Array<number>(12).fill(0);
  const weekdays = Array<number>(7).fill(0);
  const exercises = new Map<string, { id: string; name: string; sets: number }>();
  let reps = 0;
  let sets = 0;
  let records = 0;
  let heaviest: YearReview['heaviest'] = null;
  for (const log of logs) {
    months[Number(log.date.slice(5, 7)) - 1]! += 1;
    weekdays[new Date(`${log.date}T00:00:00Z`).getUTCDay()]! += 1;
    records += countRecords(log.exercises);
    for (const exercise of log.exercises) {
      const done = exercise.sets.filter((set) => set.completed && set.type !== 'warmup');
      if (done.length === 0) continue;
      sets += done.length;
      reps += done.reduce((sum, set) => sum + (set.reps ?? 0), 0);
      const entry = exercises.get(exercise.exerciseId) ?? { id: exercise.exerciseId, name: exercise.exerciseName, sets: 0 };
      entry.sets += done.length;
      exercises.set(exercise.exerciseId, entry);
      for (const set of done) {
        if (isWorkingSet(set) && (!heaviest || set.weightKg > heaviest.weightKg)) heaviest = { name: exercise.exerciseName, weightKg: set.weightKg, reps: set.reps };
      }
    }
  }
  const days = [...new Set(logs.map((log) => log.date))].sort();
  let best = 0;
  let run = 0;
  let last = Number.NaN;
  for (const week of new Set(days.map(weekIndex))) {
    run = week === last + 1 ? run + 1 : 1;
    last = week;
    best = Math.max(best, run);
  }
  return {
    year, workouts: logs.length, reps, sets, records, days, months, heaviest,
    seconds: logs.reduce((sum, log) => sum + log.seconds, 0),
    volumeKg: Math.round(logs.reduce((sum, log) => sum + log.volumeKg, 0)),
    distanceKm: Math.round(logs.reduce((sum, log) => sum + log.distanceKm, 0) * 10) / 10,
    bestStreakWeeks: best,
    bestMonth: maxIndex(months),
    bestWeekday: maxIndex(weekdays),
    topExercises: [...exercises.values()].sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name)).slice(0, 5),
  };
}
