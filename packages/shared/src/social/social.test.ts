import { describe, expect, it } from 'vitest';
import type { WorkoutSessionExercise } from '../training/workoutSession';
import { cleanLink, cleanUsername, contactKey, countRecords } from './social';
import { toCsv, workoutsCsv } from './exportCsv';
import { weekStreak } from './weekStreak';
import { buildYearReview, yearReviewFor } from './yearReview';

const exercise = (sets: [number, number, ('warmup' | 'normal')?][], bestMarks?: WorkoutSessionExercise['bestMarks']): WorkoutSessionExercise => ({
  workoutExerciseId: 'w', exerciseId: 'bench', exerciseName: 'Press', previousLabel: null, previousSets: [], restSeconds: null, notes: '', bestMarks,
  sets: sets.map(([weightKg, reps, type = 'normal'], i) => ({ id: String(i), setNumber: i + 1, weightKg, reps, type, completed: true })),
} as unknown as WorkoutSessionExercise);

describe('contactos', () => {
  it('reconoce el mismo teléfono escrito distinto', () => {
    for (const phone of ['+54 9 11 5555 1234', '011 5555-1234', '11 5555 1234', '(11) 55551234']) expect(contactKey(phone)).toBe('155551234');
    expect(contactKey('911')).toBeNull();
  });
  it('compara emails sin mayúsculas', () => expect(contactKey(' Ana@Demo.test ')).toBe('ana@demo.test'));
});

describe('perfil', () => {
  it('limpia el usuario', () => expect(cleanUsername('Ana Núñez_10!')).toBe('ananunez_10'));
  it('completa el link y rechaza lo que no es', () => {
    expect(cleanLink('instagram.com/ana')).toBe('https://instagram.com/ana');
    expect(cleanLink('  ')).toBeNull();
    expect(cleanLink('hola')).toBeUndefined();
    expect(cleanLink('javascript:alert(1)')).toBeUndefined();
  });
  it('cuenta récords contra la marca previa', () => {
    expect(countRecords([exercise([[80, 5]], { weight: 70, oneRm: 80, volume: 350 })])).toBe(3);
    expect(countRecords([exercise([[80, 5]])])).toBe(0);
  });
});

describe('resumen del año', () => {
  it('aparece solo los últimos 15 días de diciembre, desde 2027', () => {
    expect(yearReviewFor(new Date(2026, 11, 29))).toBeNull();
    expect(yearReviewFor(new Date(2027, 11, 16, 23, 59))).toBeNull();
    expect(yearReviewFor(new Date(2027, 11, 17))).toBe(2027);
    expect(yearReviewFor(new Date(2027, 11, 31, 23, 59))).toBe(2027);
    expect(yearReviewFor(new Date(2028, 0, 1))).toBeNull();
    expect(yearReviewFor(new Date(2028, 11, 20))).toBe(2028);
  });
  it('suma el año y deja afuera los demás', () => {
    const log = (date: string, sets: [number, number, ('warmup' | 'normal')?][] = []) => ({ date, seconds: 1800, volumeKg: 100, distanceKm: 0, exercises: sets.length ? [exercise(sets)] : [] });
    const review = buildYearReview(2027, [
      log('2026-12-31', [[300, 1]]), log('2027-01-04', [[40, 10, 'warmup'], [80, 5]]), log('2027-01-11', [[90, 3]]), log('2027-01-18'), log('2027-03-01'), log('2027-03-01'),
    ]);
    expect(review).toMatchObject({ workouts: 5, seconds: 9000, volumeKg: 500, reps: 8, sets: 2, bestStreakWeeks: 3, bestMonth: 0, bestWeekday: 1, heaviest: { weightKg: 90, reps: 3 } });
    expect(review?.days).toHaveLength(4);
    expect(buildYearReview(2030, [])).toBeNull();
  });
});

describe('racha semanal', () => {
  it('cuenta semanas seguidas y no corta por la actual', () => {
    expect(weekStreak(['2026-12-28', '2026-12-21', '2026-12-20', '2026-12-01'], '2026-12-29')).toBe(3);
    expect(weekStreak(['2026-12-27', '2026-12-14'], '2026-12-28')).toBe(2);
    expect(weekStreak(['2026-12-13'], '2026-12-28')).toBe(0);
    expect(weekStreak([], '2026-12-28')).toBe(0);
  });
});

describe('exportar', () => {
  it('escapa separadores, comillas y fórmulas', () => {
    expect(toCsv([['a;b', '=1+1', 'di "hola"', 2.5, -3, null]])).toBe('\uFEFF"a;b";\'=1+1;"di ""hola""";2,5;-3;\r\n');
  });
  it('pone una fila por serie hecha', () => {
    const log = { date: '2026-12-29', workout_name: 'Pecho', workout_type: 'fuerza', elapsed_seconds: 1800, duration_seconds: null, duration_min: 30, distance: null, distance_unit: null, rpe: 8, comments: null };
    const sets = [{ id: '1', type: 'warmup', weightKg: 20, reps: 10, completed: true }, { id: '2', weightKg: 60.5, reps: 8, completed: true }, { id: '3', weightKg: 60, reps: 8, completed: false }];
    const csv = workoutsCsv([{ ...log, session_detail: { workoutId: 'w', exercises: [{ exerciseName: 'Press', sets }] } as never }, { ...log, workout_name: 'Correr', distance: 5, distance_unit: 'km', session_detail: null }]);
    expect(csv.trim().split('\r\n').slice(1)).toEqual(['2026-12-29;Pecho;fuerza;30;;;8;;Press;C;20;10', '2026-12-29;Pecho;fuerza;30;;;8;;Press;1;60,5;8', '2026-12-29;Correr;fuerza;30;5;km;8;']);
  });
});
