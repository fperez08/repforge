import { describe, expect, it } from 'vitest';
import type { TrainingPlan, WorkoutDay } from './types';
import {
  clearSessionRestTimer,
  completeWorkoutSession,
  convertSessionWeightUnit,
  countCompletedSets,
  createWorkoutSession,
  formatLocalDate,
  parseWeightInput,
  toggleSetCompleted,
  updateLoggedSet,
  updateSessionNotes,
} from './workoutSession';

const sampleDay: WorkoutDay = {
  dayNumber: 1,
  dayName: 'Upper Push',
  exercises: [
    {
      id: 'ex-1',
      order: 1,
      exercise: 'Bench Press',
      sets: 3,
      reps: '8-10',
      restSeconds: 120,
      targetRpe: '8',
      targetWeight: 135,
      targetWeightUnit: 'lb',
      nlmRefs: [
        {
          raw: 'PMID:12345678',
          kind: 'PMID',
          id: '12345678',
          url: 'https://pubmed.ncbi.nlm.nih.gov/12345678/',
        },
      ],
      notes: 'Pause on chest',
    },
    {
      id: 'ex-2',
      order: 2,
      exercise: 'Lateral Raise',
      sets: 2,
      reps: '12-15',
      restSeconds: 60,
      nlmRefs: [],
    },
  ],
};

const samplePlan: TrainingPlan = {
  id: 'plan-1',
  name: 'Hypertrophy Block 1',
  status: 'active',
  importedAt: '2026-04-01T12:00:00.000Z',
  days: [sampleDay],
};

describe('formatLocalDate', () => {
  it('formats a Date as YYYY-MM-DD in local time', () => {
    const date = new Date(2026, 3, 7, 15, 30, 0);
    expect(formatLocalDate(date)).toBe('2026-04-07');
  });
});

describe('createWorkoutSession', () => {
  it('creates an in-progress session with converted target weights, defaults, and local date', () => {
    const now = new Date(2026, 3, 9, 8, 15, 0);
    const session = createWorkoutSession(samplePlan, sampleDay, 'kg', now);

    expect(session.id).toBeTruthy();
    expect(session.planId).toBe('plan-1');
    expect(session.planName).toBe('Hypertrophy Block 1');
    expect(session.dayNumber).toBe(1);
    expect(session.dayName).toBe('Upper Push');
    expect(session.date).toBe('2026-04-09');
    expect(session.startedAt).toBe(now.toISOString());
    expect(session.status).toBe('in_progress');
    expect(session.notes).toBe('');
    expect(session.exercises).toHaveLength(2);

    const bench = session.exercises[0];
    expect(bench.sets).toHaveLength(3);
    expect(bench.sets.map((s) => s.setNumber)).toEqual([1, 2, 3]);
    expect(bench.sets[0]).toEqual({
      setNumber: 1,
      weight: 61,
      weightUnit: 'kg',
      reps: '8-10',
      rpe: '8',
      completed: false,
    });
    expect(bench.notes).toBe('Pause on chest');
    expect(bench.nlmRefs).toHaveLength(1);

    const lateral = session.exercises[1];
    expect(lateral.sets).toHaveLength(2);
    expect(lateral.sets[0]).toEqual({
      setNumber: 1,
      weight: null,
      weightUnit: 'kg',
      reps: '12-15',
      rpe: '',
      completed: false,
    });
  });
});

describe('updateLoggedSet', () => {
  it('immutably updates weight, reps, and rpe on a specific set', () => {
    const session = createWorkoutSession(samplePlan, sampleDay, 'lb');
    const updated = updateLoggedSet(session, 0, 1, {
      weight: 145,
      reps: '9',
      rpe: '8.5',
    });

    expect(updated.exercises[0].sets[1].weight).toBe(145);
    expect(updated.exercises[0].sets[1].reps).toBe('9');
    expect(updated.exercises[0].sets[1].rpe).toBe('8.5');
    expect(session.exercises[0].sets[1].weight).toBe(135);
    expect(updated.exercises[0].sets[0].weight).toBe(135);
  });
});

describe('toggleSetCompleted', () => {
  it('sets completedAt and starts restEndsAt when checked, and preserves restEndsAt when unchecked', () => {
    const session = createWorkoutSession(samplePlan, sampleDay, 'lb');
    const checkedAt = new Date('2026-04-09T14:00:00.000Z');

    const checked = toggleSetCompleted(session, 0, 0, true, checkedAt);
    expect(checked.exercises[0].sets[0].completed).toBe(true);
    expect(checked.exercises[0].sets[0].completedAt).toBe(
      '2026-04-09T14:00:00.000Z',
    );
    expect(checked.restEndsAt).toBe(checkedAt.getTime() + 120 * 1000);

    const unchecked = toggleSetCompleted(checked, 0, 0, false);
    expect(unchecked.exercises[0].sets[0].completed).toBe(false);
    expect('completedAt' in unchecked.exercises[0].sets[0]).toBe(false);
    expect(unchecked.restEndsAt).toBe(checkedAt.getTime() + 120 * 1000);
  });

  it('resets restEndsAt when completing another set with positive restSeconds', () => {
    const session = createWorkoutSession(samplePlan, sampleDay, 'lb');
    const firstAt = new Date('2026-04-09T14:00:00.000Z');
    const secondAt = new Date('2026-04-09T14:01:00.000Z');

    const first = toggleSetCompleted(session, 0, 0, true, firstAt);
    const second = toggleSetCompleted(first, 1, 0, true, secondAt);

    expect(second.restEndsAt).toBe(secondAt.getTime() + 60 * 1000);
  });

  it('leaves restEndsAt unchanged when restSeconds is 0', () => {
    const zeroRestDay: WorkoutDay = {
      ...sampleDay,
      exercises: [
        {
          ...sampleDay.exercises[0],
          restSeconds: 0,
        },
      ],
    };
    const existingEndsAt = new Date('2026-04-09T14:05:00.000Z').getTime();
    const session = {
      ...createWorkoutSession(samplePlan, zeroRestDay, 'lb'),
      restEndsAt: existingEndsAt,
    };
    const checkedAt = new Date('2026-04-09T14:00:00.000Z');

    const checked = toggleSetCompleted(session, 0, 0, true, checkedAt);
    expect(checked.exercises[0].sets[0].completed).toBe(true);
    expect(checked.restEndsAt).toBe(existingEndsAt);
  });
});

describe('clearSessionRestTimer', () => {
  it('clears restEndsAt to null without mutating the original session', () => {
    const session = {
      ...createWorkoutSession(samplePlan, sampleDay, 'lb'),
      restEndsAt: 1_700_000_000_000,
    };

    const cleared = clearSessionRestTimer(session);
    expect(cleared.restEndsAt).toBeNull();
    expect(session.restEndsAt).toBe(1_700_000_000_000);
  });
});

describe('updateSessionNotes', () => {
  it('updates notes without mutating the original session', () => {
    const session = createWorkoutSession(samplePlan, sampleDay, 'lb');
    const updated = updateSessionNotes(session, 'Shoulder felt strong');

    expect(updated.notes).toBe('Shoulder felt strong');
    expect(session.notes).toBe('');
  });
});

describe('convertSessionWeightUnit', () => {
  it('converts non-null weights across lb and kg with rounding and preserves nulls', () => {
    let session = createWorkoutSession(samplePlan, sampleDay, 'lb');
    session = updateLoggedSet(session, 0, 0, { weight: 100 });
    session = updateLoggedSet(session, 0, 1, { weight: 45 });

    const inKg = convertSessionWeightUnit(session, 'kg');
    expect(inKg.exercises[0].sets[0].weight).toBe(45.5);
    expect(inKg.exercises[0].sets[0].weightUnit).toBe('kg');
    expect(inKg.exercises[0].sets[1].weight).toBe(20.5);
    expect(inKg.exercises[0].sets[2].weight).toBe(61);
    expect(inKg.exercises[1].sets[0].weight).toBeNull();
    expect(inKg.exercises[1].sets[0].weightUnit).toBe('kg');

    const backToLb = convertSessionWeightUnit(inKg, 'lb');
    expect(backToLb.exercises[0].sets[0].weight).toBe(100);
    expect(backToLb.exercises[0].sets[0].weightUnit).toBe('lb');
    expect(backToLb.exercises[0].sets[1].weight).toBe(45);
    expect(backToLb.exercises[1].sets[0].weight).toBeNull();
    expect(backToLb.exercises[1].sets[0].weightUnit).toBe('lb');
  });
});

describe('completeWorkoutSession', () => {
  it('marks session completed with completedAt and clears restEndsAt', () => {
    const session = {
      ...createWorkoutSession(samplePlan, sampleDay, 'lb'),
      restEndsAt: Date.now() + 60_000,
    };
    const finishedAt = new Date('2026-04-09T15:00:00.000Z');
    const completed = completeWorkoutSession(session, finishedAt);

    expect(completed.status).toBe('completed');
    expect(completed.completedAt).toBe('2026-04-09T15:00:00.000Z');
    expect(completed.restEndsAt).toBeNull();
  });
});

describe('countCompletedSets', () => {
  it('counts completed and total sets across all exercises', () => {
    let session = createWorkoutSession(samplePlan, sampleDay, 'lb');
    expect(countCompletedSets(session)).toEqual({ completed: 0, total: 5 });

    session = toggleSetCompleted(session, 0, 0, true);
    session = toggleSetCompleted(session, 1, 1, true);
    expect(countCompletedSets(session)).toEqual({ completed: 2, total: 5 });
  });
});

describe('parseWeightInput', () => {
  it('parses valid non-negative numbers and returns null for blank or invalid inputs', () => {
    expect(parseWeightInput('')).toBeNull();
    expect(parseWeightInput('   ')).toBeNull();
    expect(parseWeightInput('0')).toBe(0);
    expect(parseWeightInput('135')).toBe(135);
    expect(parseWeightInput(' 62.5 ')).toBe(62.5);
    expect(parseWeightInput('-10')).toBeNull();
    expect(parseWeightInput('abc')).toBeNull();
    expect(parseWeightInput('Infinity')).toBeNull();
  });
});
