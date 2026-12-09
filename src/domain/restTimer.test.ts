import { describe, expect, it } from 'vitest';
import {
  computeRestEndsAt,
  deriveRestTimerSnapshot,
  didRestTimerComplete,
  formatRestTimer,
  type RestTimerSnapshot,
} from './restTimer';

describe('computeRestEndsAt', () => {
  it('returns future epoch ms when restSeconds is positive', () => {
    expect(computeRestEndsAt(90, 1_000_000)).toBe(1_090_000);
    expect(computeRestEndsAt(1, 5_000)).toBe(6_000);
  });

  it('returns null when restSeconds is zero, negative, or non-finite', () => {
    expect(computeRestEndsAt(0, 1_000_000)).toBeNull();
    expect(computeRestEndsAt(-30, 1_000_000)).toBeNull();
    expect(computeRestEndsAt(Number.NaN, 1_000_000)).toBeNull();
    expect(computeRestEndsAt(Number.POSITIVE_INFINITY, 1_000_000)).toBeNull();
  });
});

describe('deriveRestTimerSnapshot', () => {
  it('returns idle snapshot when restEndsAt is null, undefined, or non-finite', () => {
    expect(deriveRestTimerSnapshot(null, 10_000)).toEqual({
      phase: 'idle',
      remainingSeconds: 0,
      endsAt: null,
    });
    expect(deriveRestTimerSnapshot(undefined, 10_000)).toEqual({
      phase: 'idle',
      remainingSeconds: 0,
      endsAt: null,
    });
    expect(deriveRestTimerSnapshot(Number.NaN, 10_000)).toEqual({
      phase: 'idle',
      remainingSeconds: 0,
      endsAt: null,
    });
  });

  it('returns running snapshot with ceiling-rounded remaining seconds', () => {
    expect(deriveRestTimerSnapshot(100_000, 10_000)).toEqual({
      phase: 'running',
      remainingSeconds: 90,
      endsAt: 100_000,
    });
    expect(deriveRestTimerSnapshot(100_000, 99_999)).toEqual({
      phase: 'running',
      remainingSeconds: 1,
      endsAt: 100_000,
    });
  });

  it('returns completed snapshot when restEndsAt is now or in the past', () => {
    expect(deriveRestTimerSnapshot(100_000, 100_000)).toEqual({
      phase: 'completed',
      remainingSeconds: 0,
      endsAt: 100_000,
    });
    expect(deriveRestTimerSnapshot(100_000, 125_000)).toEqual({
      phase: 'completed',
      remainingSeconds: 0,
      endsAt: 100_000,
    });
  });
});

describe('didRestTimerComplete', () => {
  const idle: RestTimerSnapshot = { phase: 'idle', remainingSeconds: 0, endsAt: null };
  const running: RestTimerSnapshot = { phase: 'running', remainingSeconds: 1, endsAt: 5_000 };
  const completed: RestTimerSnapshot = { phase: 'completed', remainingSeconds: 0, endsAt: 5_000 };

  it('returns true only when transitioning from running to completed', () => {
    expect(didRestTimerComplete(running, completed)).toBe(true);
  });

  it('returns false for all other phase transitions', () => {
    expect(didRestTimerComplete(idle, completed)).toBe(false);
    expect(didRestTimerComplete(completed, completed)).toBe(false);
    expect(didRestTimerComplete(running, running)).toBe(false);
    expect(didRestTimerComplete(running, idle)).toBe(false);
    expect(didRestTimerComplete(idle, running)).toBe(false);
  });
});

describe('formatRestTimer', () => {
  it('formats remaining seconds as MM:SS and clamps negative values to 00:00', () => {
    expect(formatRestTimer(0)).toBe('00:00');
    expect(formatRestTimer(-15)).toBe('00:00');
    expect(formatRestTimer(Number.NaN)).toBe('00:00');
    expect(formatRestTimer(5)).toBe('00:05');
    expect(formatRestTimer(60)).toBe('01:00');
    expect(formatRestTimer(90)).toBe('01:30');
    expect(formatRestTimer(605)).toBe('10:05');
  });
});
