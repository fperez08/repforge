import { describe, expect, it } from 'vitest';
import type {
  ExercisePrescription,
  LoggedSet,
  WeightUnit,
  WorkoutSession,
} from './types';
import { resolveSetWeights, resolveWeightBadge } from './weightHistory';
import { createWorkoutSession } from './workoutSession';

function prescription(
  overrides: Partial<ExercisePrescription> = {},
): ExercisePrescription {
  return {
    id: 'p1',
    order: 1,
    exercise: 'Bench Press',
    sets: 3,
    reps: '8',
    restSeconds: 90,
    nlmRefs: [],
    ...overrides,
  };
}

function set(
  n: number,
  weight: number | null,
  completed = true,
  unit: WeightUnit = 'lb',
): LoggedSet {
  return {
    setNumber: n,
    weight,
    weightUnit: unit,
    reps: '8',
    rpe: '',
    completed,
  };
}

function session(
  completedAt: string,
  exerciseName: string,
  sets: LoggedSet[],
  planId = 'old-plan',
): WorkoutSession {
  return {
    id: `${planId}-${completedAt}`,
    planId,
    planName: 'Old',
    dayNumber: 1,
    dayName: 'D',
    date: completedAt.slice(0, 10),
    startedAt: completedAt,
    completedAt,
    status: 'completed',
    restEndsAt: null,
    notes: '',
    exercises: [
      {
        prescriptionId: 'x',
        exercise: exerciseName,
        plannedSets: sets.length,
        plannedReps: '8',
        restSeconds: 60,
        nlmRefs: [],
        sets,
      },
    ],
  };
}

describe('resolveSetWeights', () => {
  it('matches case-insensitively across archived plans and picks the most recent', () => {
    const older = session('2026-01-01T10:00:00Z', 'bench press', [
      set(1, 100),
      set(2, 100),
      set(3, 100),
    ]);
    const newer = session(
      '2026-02-01T10:00:00Z',
      '  BENCH PRESS ',
      [set(1, 110), set(2, 115), set(3, 120)],
      'archived-plan',
    );
    expect(resolveSetWeights(prescription(), [newer, older], 'lb')).toEqual([
      110, 115, 120,
    ]);
    expect(resolveSetWeights(prescription(), [older, newer], 'lb')).toEqual([
      110, 115, 120,
    ]);
  });

  it('skips sessions with no completed weighted set for the exercise', () => {
    const newest = session('2026-03-01T10:00:00Z', 'Bench Press', [
      set(1, 200, false),
      set(2, null),
    ]);
    const older = session('2026-01-01T10:00:00Z', 'Bench Press', [set(1, 100)]);
    expect(resolveSetWeights(prescription({ sets: 1 }), [newest, older], 'lb')).toEqual([100]);
  });

  it('falls back to the last completed weight when the prescription has more sets', () => {
    const prev = session('2026-01-01T10:00:00Z', 'Bench Press', [
      set(1, 100),
      set(2, 105),
    ]);
    expect(resolveSetWeights(prescription({ sets: 4 }), [prev], 'lb')).toEqual([
      100, 105, 105, 105,
    ]);
  });

  it('falls back to targetWeight converted into the active unit', () => {
    const p = prescription({ targetWeight: 135, targetWeightUnit: 'lb' });
    expect(resolveSetWeights(p, [], 'kg')).toEqual([61, 61, 61]);
  });

  it('returns null when there is neither history nor target', () => {
    expect(resolveSetWeights(prescription(), [], 'lb')).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('converts history logged in another unit into the active unit', () => {
    const prev = session('2026-01-01T10:00:00Z', 'Bench Press', [
      set(1, 100, true, 'lb'),
    ]);
    expect(resolveSetWeights(prescription({ sets: 1 }), [prev], 'kg')).toEqual([45.5]);
  });
});

describe('resolveWeightBadge', () => {
  it('reports last-logged vs target vs none', () => {
    const prev = session('2026-01-01T10:00:00Z', 'Bench Press', [set(1, 100)]);
    expect(resolveWeightBadge(prescription(), [prev], 'lb')).toEqual({
      weight: 100,
      source: 'last',
    });
    expect(
      resolveWeightBadge(
        prescription({ targetWeight: 50, targetWeightUnit: 'kg' }),
        [],
        'lb',
      )?.source,
    ).toBe('target');
    expect(resolveWeightBadge(prescription(), [], 'lb')).toBeNull();
  });
});

describe('createWorkoutSession with history', () => {
  it('pre-fills set weights from completed sessions and keeps reps/RPE from the prescription', () => {
    const prev = session('2026-01-01T10:00:00Z', 'Bench Press', [
      set(1, 100),
      set(2, 110),
      set(3, 120),
    ]);
    const created = createWorkoutSession(
      {
        id: 'plan',
        name: 'P',
        status: 'active',
        importedAt: '2026-04-01T00:00:00Z',
        days: [],
      },
      {
        dayNumber: 1,
        dayName: 'D',
        exercises: [prescription({ targetRpe: '8', targetWeight: 50, targetWeightUnit: 'lb' })],
      },
      'lb',
      new Date(),
      [prev],
    );
    const sets = created.exercises[0].sets;
    expect(sets.map((s) => s.weight)).toEqual([100, 110, 120]);
    expect(sets[0].reps).toBe('8');
    expect(sets[0].rpe).toBe('8');
  });
});
