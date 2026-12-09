import type {
  TrainingPlan,
  WeightUnit,
  WorkoutDay,
  WorkoutSession,
} from '../domain/types';
import { formatWeight } from '../domain/units';
import { resolveWeightBadge } from '../domain/weightHistory';
import { countCompletedSets } from '../domain/workoutSession';

interface ActivePlanViewProps {
  plan: TrainingPlan;
  weightUnit: WeightUnit;
  inProgressSessions: WorkoutSession[];
  completedSessions: WorkoutSession[];
  onStartOrResumeDay: (day: WorkoutDay) => void;
  onResumeSession: (session: WorkoutSession) => void;
}

function formatImportDate(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function ActivePlanView({
  plan,
  weightUnit,
  inProgressSessions,
  completedSessions,
  onStartOrResumeDay,
  onResumeSession,
}: ActivePlanViewProps) {
  const totalExercises = plan.days.reduce(
    (sum, day) => sum + day.exercises.length,
    0,
  );

  const planInProgressByDay = new Map<number, WorkoutSession>();
  for (const session of inProgressSessions) {
    if (session.planId === plan.id && !planInProgressByDay.has(session.dayNumber)) {
      planInProgressByDay.set(session.dayNumber, session);
    }
  }

  const primaryResumeSession =
    inProgressSessions.find((session) => session.planId === plan.id) ??
    inProgressSessions[0] ??
    null;

  const resumeCounts = primaryResumeSession
    ? countCompletedSets(primaryResumeSession)
    : null;

  return (
    <div className="space-y-4">
      {primaryResumeSession && resumeCounts ? (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                Resume Session
              </p>
              <h2 className="mt-0.5 truncate text-sm font-bold text-slate-900">
                Day {primaryResumeSession.dayNumber}:{' '}
                {primaryResumeSession.dayName}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-amber-900/80">
                {resumeCounts.completed}/{resumeCounts.total} sets completed
              </p>
            </div>
            <button
              type="button"
              onClick={() => onResumeSession(primaryResumeSession)}
              className="shrink-0 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-amber-700 active:scale-[0.98]"
            >
              Resume
            </button>
          </div>
        </section>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
          Active Training Plan
        </p>
        <h2 className="mt-1 text-lg font-bold text-slate-900">{plan.name}</h2>
        <p className="mt-1 text-xs text-slate-500">
          Imported {formatImportDate(plan.importedAt)} · {plan.days.length}{' '}
          Workout {plan.days.length === 1 ? 'Day' : 'Days'} · {totalExercises}{' '}
          {totalExercises === 1 ? 'Exercise' : 'Exercises'}
        </p>
      </section>

      <div className="space-y-3">
        {plan.days.map((day) => {
          const hasInProgress = planInProgressByDay.has(day.dayNumber);
          return (
            <section
              key={day.dayNumber}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-900">
                    Day {day.dayNumber}: {day.dayName}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {day.exercises.length}{' '}
                    {day.exercises.length === 1 ? 'exercise' : 'exercises'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartOrResumeDay(day)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-colors active:scale-[0.98] ${
                    hasInProgress
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {hasInProgress ? 'Resume' : 'Start'}
                </button>
              </div>

              <ul className="mt-2.5 divide-y divide-slate-100">
                {day.exercises.map((exercise) => {
                  const badge = resolveWeightBadge(
                    exercise,
                    completedSessions,
                    weightUnit,
                  );
                  return (
                  <li key={exercise.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm text-slate-900">
                        <span className="font-semibold">
                          {exercise.exercise}
                        </span>{' '}
                        <span className="text-slate-500">
                          — {exercise.sets} × {exercise.reps}
                        </span>
                      </p>
                      {badge ? (
                        <span
                          title={
                            badge.source === 'last' ? 'Last logged' : 'Target'
                          }
                          className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700"
                        >
                          {formatWeight(badge.weight, weightUnit, weightUnit)}
                        </span>
                      ) : null}
                    </div>

                    {exercise.nlmRefs.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {exercise.nlmRefs.map((ref) => (
                          <a
                            key={`${exercise.id}-${ref.raw}`}
                            href={ref.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            {ref.raw}
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
