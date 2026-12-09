import type { LoggedExercise, WeightUnit, WorkoutSession } from './types';
import { formatWeight } from './units';

export type ExportScope =
  | { kind: 'active-plan'; planId: string | null }
  | { kind: 'single-session'; sessionId: string | null }
  | { kind: 'full-history' };

export const EMPTY_EXPORT_MESSAGE =
  '_No logged Workout Sessions in this scope yet._';

const HEADER = '# RepForge — Workout Session History Export';

export function sessionsInScope(
  sessions: WorkoutSession[],
  scope: ExportScope,
): WorkoutSession[] {
  const completed = sessions.filter((s) => s.status === 'completed');
  const selected = completed.filter((s) => {
    switch (scope.kind) {
      case 'active-plan':
        return scope.planId !== null && s.planId === scope.planId;
      case 'single-session':
        return s.id === scope.sessionId;
      case 'full-history':
        return true;
    }
  });
  return selected.sort((a, b) =>
    (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt),
  );
}

function exerciseRow(exercise: LoggedExercise, unit: WeightUnit): string | null {
  const done = exercise.sets.filter((set) => set.completed);
  if (done.length === 0) {
    return null;
  }
  const reps = done.map((set) => set.reps.trim() || '—').join(', ');
  const weights = done
    .map((set) =>
      set.weight === null ? '—' : formatWeight(set.weight, set.weightUnit, unit),
    )
    .join(', ');
  const rpe = done.map((set) => set.rpe.trim() || '—').join(', ');
  const planned = `${exercise.plannedSets} × ${exercise.plannedReps}`;
  const count = `${done.length} ${done.length === 1 ? 'set' : 'sets'}`;
  return `| ${exercise.exercise} | ${planned} | ${count} (${reps}) | ${weights} | ${rpe} |`;
}

function sessionBlock(session: WorkoutSession, unit: WeightUnit): string {
  const lines = [
    `## ${session.date} — Day ${session.dayNumber}: ${session.dayName}`,
    `_Plan: ${session.planName}_`,
    '',
    '| Exercise | Planned | Actual Sets × Reps | Weight | RPE |',
    '|---|---|---|---|---|',
  ];
  for (const exercise of session.exercises) {
    const row = exerciseRow(exercise, unit);
    if (row) {
      lines.push(row);
    }
  }
  const notes = session.notes.trim();
  if (notes) {
    lines.push('', `**Session Notes:** ${notes}`);
  }
  return lines.join('\n');
}

export function buildHistoryExport(
  sessions: WorkoutSession[],
  scope: ExportScope,
  unit: WeightUnit,
): string {
  const selected = sessionsInScope(sessions, scope);
  const body =
    selected.length === 0
      ? EMPTY_EXPORT_MESSAGE
      : selected.map((s) => sessionBlock(s, unit)).join('\n\n');
  return `${HEADER}\n\n${body}\n`;
}

export function historyExportFilename(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `repforge-history-${y}-${m}-${d}.md`;
}
