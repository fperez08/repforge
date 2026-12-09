import { useMemo, useState } from 'react';
import {
  buildHistoryExport,
  historyExportFilename,
  sessionsInScope,
  type ExportScope,
} from '../domain/historyExport';
import type { WeightUnit, WorkoutSession } from '../domain/types';

type ScopeKind = ExportScope['kind'];

const SCOPE_OPTIONS: ReadonlyArray<{ kind: ScopeKind; label: string }> = [
  { kind: 'active-plan', label: 'Active Plan' },
  { kind: 'single-session', label: 'Single Session' },
  { kind: 'full-history', label: 'Full History' },
];

interface ExportViewProps {
  sessions: WorkoutSession[];
  activePlanId: string | null;
  weightUnit: WeightUnit;
  onToast: (message: string) => void;
}

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to the legacy path
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(area);
  }
}

export function ExportView({
  sessions,
  activePlanId,
  weightUnit,
  onToast,
}: ExportViewProps) {
  const [kind, setKind] = useState<ScopeKind>('active-plan');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const completed = useMemo(
    () => sessionsInScope(sessions, { kind: 'full-history' }),
    [sessions],
  );
  const sessionId = selectedId ?? completed[0]?.id ?? null;

  const scope: ExportScope =
    kind === 'active-plan'
      ? { kind, planId: activePlanId }
      : kind === 'single-session'
        ? { kind, sessionId }
        : { kind };
  const markdown = buildHistoryExport(sessions, scope, weightUnit);

  const handleCopy = async () => {
    const ok = await copyText(markdown);
    onToast(ok ? 'Markdown copied to clipboard' : 'Copy failed');
  };

  const handleDownload = () => {
    const url = URL.createObjectURL(
      new Blob([markdown], { type: 'text/markdown' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = historyExportFilename();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="text-base font-bold text-slate-900">History Export</h2>
      <p className="mt-1.5 text-sm text-slate-500">
        Copy or download logged Workout Sessions as Markdown in {weightUnit} to
        share back with your chatbot.
      </p>

      <div
        role="group"
        aria-label="Export scope"
        className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
      >
        {SCOPE_OPTIONS.map((option) => (
          <button
            key={option.kind}
            type="button"
            aria-pressed={kind === option.kind}
            onClick={() => setKind(option.kind)}
            className={`rounded-lg px-1 py-2 text-xs font-semibold transition-colors ${
              kind === option.kind
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {kind === 'single-session' ? (
        <select
          aria-label="Session to export"
          value={sessionId ?? ''}
          onChange={(event) => setSelectedId(event.target.value)}
          disabled={completed.length === 0}
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          {completed.length === 0 ? <option value="">No sessions</option> : null}
          {completed.map((s) => (
            <option key={s.id} value={s.id}>
              {s.date} — Day {s.dayNumber}: {s.dayName}
            </option>
          ))}
        </select>
      ) : null}

      <pre
        aria-label="Markdown preview"
        className="mt-3 max-h-80 overflow-auto whitespace-pre rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100"
      >
        {markdown}
      </pre>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Copy Markdown
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
        >
          Download .md
        </button>
      </div>
    </section>
  );
}
