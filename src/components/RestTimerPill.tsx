import { formatRestTimer, type RestTimerPhase } from '../domain/restTimer';

interface RestTimerPillProps {
  phase: RestTimerPhase;
  remainingSeconds: number;
  muted: boolean;
  pulsing: boolean;
  onToggleMute: () => void;
  onDismiss: () => void;
}

export function RestTimerPill({
  phase,
  remainingSeconds,
  muted,
  pulsing,
  onToggleMute,
  onDismiss,
}: RestTimerPillProps) {
  const isCompleted = phase === 'completed';
  const shouldPulse = isCompleted || pulsing;
  const formatted = formatRestTimer(remainingSeconds);

  return (
    <div
      role="status"
      aria-live="off"
      className={`inline-flex shrink-0 items-center overflow-hidden rounded-full border transition-colors ${
        isCompleted
          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/60'
          : 'border-slate-700 bg-slate-800 text-slate-100'
      } ${shouldPulse ? 'animate-pulse' : ''}`}
    >
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={
          muted
            ? `Rest timer ${formatted}, chime muted. Tap to unmute`
            : `Rest timer ${formatted}, chime on. Tap to mute`
        }
        aria-pressed={muted}
        className="inline-flex items-center gap-1.5 py-1 pl-2.5 pr-2 text-xs font-bold transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-400"
      >
        <span className="tabular-nums tracking-tight">{formatted}</span>
        {muted ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5 text-slate-400"
          >
            <path d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" />
            <path
              fillRule="evenodd"
              d="M12.293 7.293a1 1 0 011.414 0L15 8.586l1.293-1.293a1 1 0 111.414 1.414L16.414 10l1.293 1.293a1 1 0 01-1.414 1.414L15 11.414l-1.293 1.293a1 1 0 01-1.414-1.414L13.586 10l-1.293-1.293a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className={`h-3.5 w-3.5 ${isCompleted ? 'text-emerald-300' : 'text-blue-400'}`}
          >
            <path d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" />
            <path d="M13.536 6.464a1 1 0 011.414 0 5 5 0 010 7.072 1 1 0 11-1.414-1.414 3 3 0 000-4.244 1 1 0 010-1.414z" />
          </svg>
        )}
      </button>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss rest timer"
        className={`inline-flex items-center justify-center border-l px-2 py-1 text-xs font-bold transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-400 ${
          isCompleted
            ? 'border-emerald-400/40 text-emerald-200'
            : 'border-slate-700 text-slate-300 hover:text-white'
        }`}
      >
        ×
      </button>
    </div>
  );
}
