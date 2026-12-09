export type RestTimerPhase = 'idle' | 'running' | 'completed';

export interface RestTimerSnapshot {
  phase: RestTimerPhase;
  remainingSeconds: number;
  endsAt: number | null;
}

export function computeRestEndsAt(
  restSeconds: number,
  nowMs: number = Date.now(),
): number | null {
  if (!Number.isFinite(restSeconds) || restSeconds <= 0) {
    return null;
  }
  return nowMs + restSeconds * 1000;
}

export function deriveRestTimerSnapshot(
  restEndsAt: number | null | undefined,
  nowMs: number = Date.now(),
): RestTimerSnapshot {
  if (
    restEndsAt === null ||
    restEndsAt === undefined ||
    !Number.isFinite(restEndsAt)
  ) {
    return {
      phase: 'idle',
      remainingSeconds: 0,
      endsAt: null,
    };
  }

  const remainingSeconds = Math.max(0, Math.ceil((restEndsAt - nowMs) / 1000));

  return {
    phase: remainingSeconds > 0 ? 'running' : 'completed',
    remainingSeconds,
    endsAt: restEndsAt,
  };
}

export function didRestTimerComplete(
  previous: RestTimerSnapshot,
  next: RestTimerSnapshot,
): boolean {
  return previous.phase === 'running' && next.phase === 'completed';
}

export function formatRestTimer(remainingSeconds: number): string {
  const clamped = Number.isFinite(remainingSeconds)
    ? Math.max(0, Math.floor(remainingSeconds))
    : 0;
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
