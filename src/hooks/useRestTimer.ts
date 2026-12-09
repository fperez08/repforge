import { useEffect, useRef, useState } from 'react';
import {
  deriveRestTimerSnapshot,
  didRestTimerComplete,
  type RestTimerSnapshot,
} from '../domain/restTimer';
import { playRestChime } from './restChime';

const TICK_INTERVAL_MS = 250;

export interface UseRestTimerOptions {
  restEndsAt: number | null | undefined;
  muted: boolean;
}

export interface UseRestTimerResult extends RestTimerSnapshot {
  pulsing: boolean;
}

function snapshotsEqual(a: RestTimerSnapshot, b: RestTimerSnapshot): boolean {
  return (
    a.phase === b.phase &&
    a.remainingSeconds === b.remainingSeconds &&
    a.endsAt === b.endsAt
  );
}

export function useRestTimer({
  restEndsAt,
  muted,
}: UseRestTimerOptions): UseRestTimerResult {
  const [snapshot, setSnapshot] = useState<RestTimerSnapshot>(() =>
    deriveRestTimerSnapshot(restEndsAt),
  );
  const [pulsing, setPulsing] = useState(false);

  const previousSnapshotRef = useRef<RestTimerSnapshot>(snapshot);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    const sync = (): RestTimerSnapshot => {
      const next = deriveRestTimerSnapshot(restEndsAt);
      const previous = previousSnapshotRef.current;
      previousSnapshotRef.current = next;

      if (previous.endsAt !== next.endsAt) {
        setPulsing(false);
      } else if (didRestTimerComplete(previous, next)) {
        setPulsing(true);
        if (!mutedRef.current) {
          playRestChime();
        }
      } else if (next.phase !== 'completed') {
        setPulsing(false);
      }

      setSnapshot((current) => (snapshotsEqual(current, next) ? current : next));
      return next;
    };

    const initial = sync();
    if (initial.phase !== 'running') {
      return;
    }

    const intervalId = window.setInterval(() => {
      const latest = sync();
      if (latest.phase !== 'running') {
        window.clearInterval(intervalId);
      }
    }, TICK_INTERVAL_MS);

    const handleVisibilityChange = () => {
      const latest = sync();
      if (latest.phase !== 'running') {
        window.clearInterval(intervalId);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [restEndsAt]);

  return {
    ...snapshot,
    pulsing,
  };
}
