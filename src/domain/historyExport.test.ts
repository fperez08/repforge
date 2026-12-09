import { describe, expect, it } from 'vitest';
import {
  EMPTY_EXPORT_MESSAGE,
  buildHistoryExport,
  historyExportFilename,
} from './historyExport';
import type { LoggedSet, WeightUnit, WorkoutSession } from './types';

function set(
  n: number,
  weight: number | null,
  reps: string,
  rpe: string,
  completed = true,
  weightUnit: WeightUnit = 'lb',
): LoggedSet {
  return { setNumber: n, weight, weightUnit, reps, rpe, completed };
}

function session(over: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: 's1',
    planId: 'p1',
    planName: 'Training Plan — 2026-12-01',
    dayNumber: 1,
    dayName: 'Upper Push',
    date: '2026-12-02',
    startedAt: '2026-12-02T10:00:00.000Z',
    completedAt: '2026-12-02T11:00:00.000Z',
    status: 'completed',
    notes: '',
    exercises: [
      {
        prescriptionId: 'e1',
        exercise: 'Incline Dumbbell Press',
        plannedSets: 3,
        plannedReps: '8-10',
        restSeconds: 90,
        nlmRefs: [],
        sets: [
          set(1, 50, '10', '8'),
          set(2, 50, '9', '8.5'),
          set(3, 50, '8', '9'),
        ],
      },
    ],
    ...over,
  };
}

describe('buildHistoryExport', () => {
  it('formats a session as the target markdown', () => {
    const md = buildHistoryExport(
      [session()],
      { kind: 'full-history' },
      'lb',
    );
    expect(md).toBe(
      [
        '# RepForge — Workout Session History Export',
        '',
        '## 2026-12-02 — Day 1: Upper Push',
        '_Plan: Training Plan — 2026-12-01_',
        '',
        '| Exercise | Planned | Actual Sets × Reps | Weight | RPE |',
        '|---|---|---|---|---|',
        '| Incline Dumbbell Press | 3 × 8-10 | 3 sets (10, 9, 8) | 50 lb, 50 lb, 50 lb | 8, 8.5, 9 |',
        '',
      ].join('\n'),
    );
  });

  it('omits unchecked sets and exercises with zero completed sets', () => {
    const s = session();
    s.exercises[0].sets[2] = set(3, 50, '8', '9', false);
    s.exercises.push({
      ...s.exercises[0],
      exercise: 'Skipped Lift',
      sets: [set(1, 20, '5', '7', false)],
    });
    const md = buildHistoryExport([s], { kind: 'full-history' }, 'lb');
    expect(md).toContain('2 sets (10, 9)');
    expect(md).not.toContain('Skipped Lift');
  });

  it('converts weights to the active unit', () => {
    const md = buildHistoryExport(
      [session()],
      { kind: 'full-history' },
      'kg',
    );
    expect(md).toContain('22.5 kg, 22.5 kg, 22.5 kg');
  });

  it('includes notes only when non-empty', () => {
    const withNotes = buildHistoryExport(
      [session({ notes: 'Felt strong' })],
      { kind: 'full-history' },
      'lb',
    );
    expect(withNotes).toContain('**Session Notes:** Felt strong');
    expect(
      buildHistoryExport([session({ notes: '  ' })], { kind: 'full-history' }, 'lb'),
    ).not.toContain('Session Notes');
  });

  it('scopes to active plan, single session, and full history, newest first', () => {
    const old = session({
      id: 'old',
      planId: 'archived',
      date: '2026-11-01',
      completedAt: '2026-11-01T11:00:00.000Z',
    });
    const cur = session({ id: 'cur' });
    const inProgress = session({ id: 'wip', status: 'in_progress' });
    const all = [old, cur, inProgress];

    const active = buildHistoryExport(
      all,
      { kind: 'active-plan', planId: 'p1' },
      'lb',
    );
    expect(active).toContain('2026-12-02');
    expect(active).not.toContain('2026-11-01');

    const single = buildHistoryExport(
      all,
      { kind: 'single-session', sessionId: 'old' },
      'lb',
    );
    expect(single).toContain('2026-11-01');
    expect(single).not.toContain('2026-12-02');

    const full = buildHistoryExport(all, { kind: 'full-history' }, 'lb');
    expect(full.indexOf('2026-12-02')).toBeLessThan(full.indexOf('2026-11-01'));
    expect(full.match(/^## /gm)).toHaveLength(2);
  });

  it('renders the empty message when nothing matches', () => {
    expect(
      buildHistoryExport([], { kind: 'active-plan', planId: null }, 'lb'),
    ).toContain(EMPTY_EXPORT_MESSAGE);
  });
});

describe('historyExportFilename', () => {
  it('uses the local date', () => {
    expect(historyExportFilename(new Date(2026, 11, 8))).toBe(
      'repforge-history-2026-12-08.md',
    );
  });
});
