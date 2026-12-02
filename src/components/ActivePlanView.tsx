import type { TrainingPlan, WeightUnit } from '../domain/types';
import { formatWeight } from '../domain/units';

interface ActivePlanViewProps {
  plan: TrainingPlan;
  weightUnit: WeightUnit;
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

export function ActivePlanView({ plan, weightUnit }: ActivePlanViewProps) {
  const totalExercises = plan.days.reduce(
    (sum, day) => sum + day.exercises.length,
    0,
  );

  return (
    <div className="space-y-4">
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
        {plan.days.map((day) => (
          <section
            key={day.dayNumber}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                Day {day.dayNumber}: {day.dayName}
              </h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {day.exercises.length}{' '}
                {day.exercises.length === 1 ? 'exercise' : 'exercises'}
              </span>
            </div>

            <ul className="mt-2.5 divide-y divide-slate-100">
              {day.exercises.map((exercise) => (
                <li key={exercise.id} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-sm text-slate-900">
                      <span className="font-semibold">{exercise.exercise}</span>{' '}
                      <span className="text-slate-500">
                        — {exercise.sets} × {exercise.reps}
                      </span>
                    </p>
                    {exercise.targetWeight !== undefined &&
                    exercise.targetWeightUnit ? (
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                        {formatWeight(
                          exercise.targetWeight,
                          exercise.targetWeightUnit,
                          weightUnit,
                        )}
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
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
