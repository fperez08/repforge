import { describe, expect, it } from 'vitest';
import {
  buildDeviceBackup,
  deviceBackupFilename,
  parseDeviceBackup,
} from './deviceBackup';
import type { TrainingPlan, WorkoutSession } from './types';

const plan: TrainingPlan = {
  id: 'p1',
  name: 'Plan',
  status: 'archived',
  importedAt: '2026-01-01T00:00:00.000Z',
  days: [
    {
      dayNumber: 1,
      dayName: 'Push',
      exercises: [
        {
          id: 'e1',
          order: 1,
          exercise: 'Bench',
          sets: 3,
          reps: '5',
          restSeconds: 120,
          targetWeight: 135,
          targetWeightUnit: 'lb',
          nlmRefs: [],
        },
      ],
    },
  ],
};

const session: WorkoutSession = {
  id: 's1',
  planId: 'p1',
  planName: 'Plan',
  dayNumber: 1,
  dayName: 'Push',
  date: '2026-01-02',
  startedAt: '2026-01-02T10:00:00.000Z',
  completedAt: '2026-01-02T11:00:00.000Z',
  status: 'completed',
  restEndsAt: null,
  notes: 'felt good',
  exercises: [],
};

const backup = buildDeviceBackup(
  {
    settings: { id: 'singleton', weightUnit: 'kg', timerMuted: true },
    trainingPlans: [plan],
    workoutSessions: [session],
  },
  new Date('2026-12-08T12:00:00.000Z'),
);

describe('device backup', () => {
  it('round-trips losslessly through JSON', () => {
    const result = parseDeviceBackup(JSON.stringify(backup));
    expect(result).toEqual({ ok: true, backup });
  });

  it('names the file by local date', () => {
    expect(deviceBackupFilename(new Date(2026, 11, 8))).toBe(
      'repforge-backup-2026-12-08.json',
    );
  });

  it('rejects malformed JSON', () => {
    expect(parseDeviceBackup('{nope').ok).toBe(false);
  });

  it('rejects wrong schemaVersion', () => {
    const r = parseDeviceBackup(JSON.stringify({ ...backup, schemaVersion: 2 }));
    expect(r.ok).toBe(false);
  });

  it('rejects wrong app identifier', () => {
    const r = parseDeviceBackup(JSON.stringify({ ...backup, app: 'other' }));
    expect(r.ok).toBe(false);
  });

  it('rejects missing required arrays', () => {
    const { trainingPlans: _p, ...noPlans } = backup;
    const { workoutSessions: _s, ...noSessions } = backup;
    expect(parseDeviceBackup(JSON.stringify(noPlans)).ok).toBe(false);
    expect(parseDeviceBackup(JSON.stringify(noSessions)).ok).toBe(false);
  });

  it('rejects invalid settings', () => {
    const r = parseDeviceBackup(JSON.stringify({ ...backup, settings: null }));
    expect(r.ok).toBe(false);
  });
});
