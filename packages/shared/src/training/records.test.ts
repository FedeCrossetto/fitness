import { describe, expect, it } from 'vitest';
import { countSessionRecords, estimateOneRm, platesPerSide, sessionRecords, warmupPlan } from './records';
import { computeSessionVolumeKg, createDefaultSets, describeSetTargets, matchingSet, setBadges, type SetType, type WorkoutSessionSet } from './workoutSession';

const set = (id: string, weightKg: number | null, reps: number | null, type?: SetType, completed = true): WorkoutSessionSet => ({ id, setNumber: 1, weightKg, reps, completed, type });
const best = { weight: 80, oneRm: 93.3, volume: 400 };

describe('sessionRecords', () => {
  it('da cada récord a una sola serie, la mejor', () => {
    const r = sessionRecords({ previousSets: [], bestMarks: best, sets: [set('a', 82.5, 3), set('b', 85, 2), set('c', 70, 10)] });
    expect(Object.fromEntries(r)).toEqual({ b: ['weight'], c: ['volume'] });
  });
  it('un mismo levantamiento puede batir los tres', () => {
    const sets = [set('a', 90, 6)];
    expect(sessionRecords({ previousSets: [], bestMarks: best, sets }).get('a')).toEqual(['weight', 'oneRm', 'volume']);
    expect(countSessionRecords([{ previousSets: [], bestMarks: best, sets }])).toBe(3);
  });
  it('igualar no es récord; calentamiento, sin tildar o sin peso tampoco', () => {
    expect(sessionRecords({ previousSets: [], bestMarks: best, sets: [set('a', 80, 5), set('b', 200, 10, 'warmup'), set('c', 200, 10, 'normal', false), set('d', null, 10)] }).size).toBe(0);
  });
  it('la primera vez no hay récord; sin conexión compara con la vez anterior', () => {
    expect(sessionRecords({ previousSets: [], bestMarks: null, sets: [set('a', 100, 5)] }).size).toBe(0);
    expect(sessionRecords({ previousSets: [{ setNumber: 1, weightKg: 60, reps: 10 }], sets: [set('a', 62.5, 8)] }).get('a')).toEqual(['weight']);
  });
  it('1RM de una repetición es el peso', () => { expect(estimateOneRm(100, 1)).toBe(100); expect(estimateOneRm(80, 5)).toBe(93.3); });
});

describe('discos y calentamiento', () => {
  it('arma la barra', () => {
    expect(platesPerSide(100, 20)).toEqual({ plates: [25, 15], missing: 0 });
    expect(platesPerSide(62.5, 20)).toEqual({ plates: [20, 1.25], missing: 0 });
    expect(platesPerSide(61, 20)).toEqual({ plates: [20], missing: 1 });
    expect(platesPerSide(15, 20)).toEqual({ plates: [], missing: 0 });
  });
  it('propone aproximaciones sin repetir ni llegar al peso de trabajo', () => {
    expect(warmupPlan(100)).toEqual([{ weightKg: 40, reps: 10 }, { weightKg: 60, reps: 6 }, { weightKg: 80, reps: 3 }]);
    expect(warmupPlan(5)).toEqual([{ weightKg: 2.5, reps: 10 }]);
    expect(warmupPlan(0)).toEqual([]);
  });
});

describe('tipos de serie', () => {
  const sets: { type?: SetType }[] = [{ type: 'warmup' }, {}, { type: 'drop' }, { type: 'failure' }, {}];
  it('numera solo las de trabajo', () => {
    expect(setBadges(sets)).toEqual(['C', '1', 'D', 'F', '4']);
    expect(setBadges(sets, 'en')[0]).toBe('W');
  });
  it('empareja trabajo con trabajo aunque haya calentamiento', () => {
    const list = [{ kg: 1 }, { kg: 2 }] as { kg: number; type?: SetType }[];
    expect(matchingSet(list, sets, 1)?.kg).toBe(1);
    expect(matchingSet(list, sets, 2)?.kg).toBe(2);
    expect(matchingSet(list, sets, 0)).toBeUndefined();
  });
  it('respeta los tipos del entrenador y el calentamiento no suma volumen', () => {
    expect(createDefaultSets('x', 2, null, '10', [{ reps: '10', kg: 20, type: 'warmup' }, { reps: '8', kg: 50 }]).map((s) => s.type)).toEqual(['warmup', undefined]);
    expect(computeSessionVolumeKg({ exercises: [{ sets: [set('a', 20, 10, 'warmup'), set('b', 50, 8)] } as never] })).toBe(400);
    expect(describeSetTargets([{ reps: '10', kg: 20, type: 'warmup' }, { reps: '8', kg: 50 }, { reps: '8', kg: 50 }])).toBe('1 de calentamiento + 2 × 8 · 50 kg');
  });
});
