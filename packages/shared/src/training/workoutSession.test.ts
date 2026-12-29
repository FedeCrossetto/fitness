import { describe, expect, it } from 'vitest';
import {
  computeSessionVolumeKg,
  countCompletedSets,
  parseRepsNumber,
  summarizeWorkoutForFeed,
  type WorkoutSessionDetail, describeSetTargets } from './workoutSession';

const sampleDetail: WorkoutSessionDetail = {
  workoutId: 'w1',
  exercises: [
    {
      workoutExerciseId: 'we1',
      exerciseId: 'e1',
      exerciseName: 'Sentadilla',
      imageUrl: null,
      targetSets: 3,
      targetReps: '8',
      targetWeightKg: 60,
      restSeconds: 90,
      previousLabel: null,
      previousSets: [],
      notes: '',
      sets: [
        { id: 's1', setNumber: 1, weightKg: 60, reps: 8, completed: true },
        { id: 's2', setNumber: 2, weightKg: 60, reps: 8, completed: true },
        { id: 's3', setNumber: 3, weightKg: 60, reps: 6, completed: false },
      ],
    },
  ],
};

describe('parseRepsNumber', () => {
  it('parses first number from rep range', () => {
    expect(parseRepsNumber('6-8')).toBe(6);
    expect(parseRepsNumber('10')).toBe(10);
    expect(parseRepsNumber(null)).toBeNull();
  });
});

describe('computeSessionVolumeKg', () => {
  it('sums completed sets only', () => {
    expect(computeSessionVolumeKg(sampleDetail)).toBe(60 * 8 + 60 * 8);
  });
});

describe('countCompletedSets', () => {
  it('counts completed sets across exercises', () => {
    expect(countCompletedSets(sampleDetail)).toBe(2);
  });
});

describe('summarizeWorkoutForFeed', () => {
  it('returns exercise lines with completed set counts', () => {
    expect(summarizeWorkoutForFeed(sampleDetail)).toEqual([
      { name: 'Sentadilla', completedSets: 2 },
    ]);
  });

  it('returns empty for null detail', () => {
    expect(summarizeWorkoutForFeed(null)).toEqual([]);
  });
});

describe('describeSetTargets', () => {
  it('resume series iguales y detalla las que cambian', () => {
    const s = { reps: '10', kg: 20 };
    expect(describeSetTargets([s, s, s])).toBe('3 × 10 · 20 kg');
    expect(describeSetTargets([{ reps: '10', kg: 20, rpe: 7 }, { reps: '8', kg: 22.5, rpe: 8 }])).toBe('10 / 8 reps · 20 / 22,5 kg · RPE 7 / 8');
    expect(describeSetTargets([{ reps: '', kg: null }, { reps: null, kg: null }])).toBe('2 series');
    expect(describeSetTargets([{ reps: '10', kg: 20, type: 'warmup' }, { reps: '8', kg: 22.5 }], 'en')).toBe('1 warm-up + 1 × 8 · 22.5 kg');
    expect(describeSetTargets([{ reps: '5', kg: 80 }, { reps: '', kg: null }, { reps: null, kg: 85 }])).toBe('3 × 5 · 80 / 80 / 85 kg');
    expect(describeSetTargets([{ reps: null, kg: null, rpe: 7 }, { reps: '8', kg: null }])).toBe('– / 8 reps · RPE 7 / –');
  });
});
