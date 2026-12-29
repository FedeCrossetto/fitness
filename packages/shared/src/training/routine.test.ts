import { describe, expect, it } from 'vitest';
import { equipmentKind, filterExercises, searchText } from './exerciseFilters';
import { bestByReps, exerciseTimeline, hasSameExercises, metricsFor, routineFromWorkout, routineRows, routineSignature } from './routine';
import type { WorkoutSessionExercise, WorkoutSessionSet } from './workoutSession';

const set = (weightKg: number | null, reps: number | null, extra: Partial<WorkoutSessionSet> = {}): WorkoutSessionSet => ({ id: Math.random().toString(), setNumber: 1, weightKg, reps, completed: true, ...extra });
const exercise = (id: string, sets: WorkoutSessionSet[], extra: Partial<WorkoutSessionExercise> = {}): WorkoutSessionExercise => ({
  workoutExerciseId: id, exerciseId: id, exerciseName: id, imageUrl: null, targetSets: 3, targetReps: '10', targetWeightKg: null, restSeconds: 90, previousLabel: null, previousSets: [], notes: '', sets, ...extra,
});

describe('rutina', () => {
  it('guarda las series una por una', () => {
    const rows = routineRows([exercise('a', [set(20, 10, { type: 'warmup' }), set(60, 8), set(null, null)], { notes: ' lento ', supersetGroup: 'x' }), exercise('b', [set(null, 12)], { supersetGroup: 'x', restSeconds: null })]);
    expect(rows[0]).toEqual({
      exercise_id: 'a', reps: '8', weight_kg: 60, rest_seconds: 90, notes: 'lento', superset: 'x',
      sets_detail: [{ reps: '10', kg: 20, type: 'warmup' }, { reps: '8', kg: 60 }, { reps: null, kg: null }],
    });
    expect(rows[1]).toMatchObject({ superset: 'x', rest_seconds: null, reps: '12' });
  });
  it('una superserie que quedó con un solo ejercicio deja de serlo', () => {
    expect(routineRows([exercise('a', [set(1, 1)], { supersetGroup: 'x' })])[0]!.superset).toBeNull();
  });
  it('arma una rutina con lo que se hizo', () => {
    const copy = routineFromWorkout([exercise('a', [set(60, 8), set(60, 8, { completed: false })], { coachNotes: 'del coach' }), exercise('b', [set(1, 1, { completed: false })])]);
    expect(copy).toHaveLength(1);
    expect(copy[0]!.sets).toEqual([{ id: 'copy-0-a-0', setNumber: 1, weightKg: 60, reps: 8, completed: false }]);
    expect(copy[0]!.coachNotes).toBeNull();
  });
  it('detecta cambios de estructura, no de pesos', () => {
    const base = routineSignature([exercise('a', [set(60, 8)])]);
    expect(routineSignature([exercise('a', [set(80, 3)])])).toBe(base);
    expect(routineSignature([exercise('a', [set(60, 8), set(60, 8)])])).not.toBe(base);
  });
});

describe('hasSameExercises', () => {
  const done = (...ids: string[]) => ids.map((exerciseId) => ({ exerciseId }));
  const saved = [{ id: 'a' }, { id: 'b' }];
  it('no mira el orden', () => expect(hasSameExercises(saved, done('b', 'a'))).toBe(true));
  it('uno de más, de menos o repetido ya es otra rutina', () => {
    expect(hasSameExercises(saved, done('a'))).toBe(false);
    expect(hasSameExercises(saved, done('a', 'b', 'c'))).toBe(false);
    expect(hasSameExercises(saved, done('a', 'b', 'b'))).toBe(false);
  });
});

describe('progreso de un ejercicio', () => {
  const history = [
    { date: '2026-12-20', exercise: exercise('a', [set(20, 10, { type: 'warmup' }), set(50, 10), set(55, 8)]) },
    { date: '2026-12-10', exercise: exercise('a', [set(45, 15), set(50, 10)]) },
  ];
  it('va de la más vieja a la más nueva y no cuenta el calentamiento', () => {
    const days = exerciseTimeline(history);
    expect(days.map((day) => day.date)).toEqual(['2026-12-10', '2026-12-20']);
    expect(days[1]!.values).toEqual({ weight: 55, oneRm: 69.7, setVolume: 500, sessionVolume: 940, setReps: 10, sessionReps: 18 });
    expect(metricsFor(days)[0]).toBe('weight');
  });
  it('sin peso mide repeticiones', () => {
    const days = exerciseTimeline([{ date: '2026-12-20', exercise: exercise('a', [set(null, 10), set(0, 12)]) }]);
    expect(metricsFor(days)).toEqual(['setReps', 'sessionReps']);
    expect(days[0]!.values.setReps).toBe(12);
  });
  it('mejor peso por cantidad de repeticiones, con la primera fecha', () => {
    expect(bestByReps(history)).toEqual([{ reps: 8, weightKg: 55, date: '2026-12-20' }, { reps: 10, weightKg: 50, date: '2026-12-10' }, { reps: 15, weightKg: 45, date: '2026-12-10' }]);
  });
});

describe('filtros', () => {
  it('reconoce el equipamiento', () => {
    expect(equipmentKind(['e-z curl bar'], 'Curl')).toBe('barbell');
    expect(equipmentKind(['body only'], 'Plank')).toBe('none');
    expect(equipmentKind(['other'], 'Tire Flip')).toBe('other');
    expect(equipmentKind(null, 'Lat Pulldown (Band)')).toBe('band');
    expect(equipmentKind([], 'Chest Fly (Suspension)')).toBe('suspension');
    expect(equipmentKind(null, 'Dragon Flag')).toBe('none');
    expect(equipmentKind(null, 'Farmers Walk')).toBe('other');
  });
  it('busca en los dos idiomas y sin acentos', () => {
    const list = [{ name: 'Press de banca', search: searchText('Press de banca (barra)', 'Bench Press (Barbell)'), equipment: 'barbell' as const, muscles: ['Pecho'] }, { name: 'Bíceps', search: searchText('Curl de bíceps', 'Biceps Curl'), equipment: 'dumbbell' as const, muscles: ['Biceps'] }];
    expect(filterExercises(list, { query: 'bench  prÉss' })).toHaveLength(1);
    expect(filterExercises(list, { query: 'biceps', equipment: 'dumbbell', muscle: 'Biceps' })).toHaveLength(1);
    expect(filterExercises(list, { equipment: 'cable' })).toHaveLength(0);
  });
});
