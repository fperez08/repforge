import { useRef, useState, type ChangeEvent } from 'react';
import { activateTrainingPlan } from '../db/database';
import {
  defaultPlanName,
  parsePlanCsv,
  type ParsePlanResult,
} from '../domain/csvPlanParser';
import type { TrainingPlan, WeightUnit } from '../domain/types';
import { formatWeight } from '../domain/units';

interface PlanImportViewProps {
  activePlan?: TrainingPlan;
  weightUnit: WeightUnit;
  onActivated: (plan: TrainingPlan) => void;
  onToast: (message: string) => void;
}

type ImportStep =
  | { kind: 'input'; rawCsv: string }
  | {
      kind: 'preview';
      rawCsv: string;
      planName: string;
      parsed: ParsePlanResult;
    };

const CSV_PLACEHOLDER = [
  'day_number,day_name,exercise,sets,reps,rest_seconds,target_rpe,target_weight,weight_unit,nlm_ref,notes',
  '1,Upper Push,Incline Dumbbell Press,3,8-10,90,8,50,lb,PMID:38123456,"Control eccentric, pause at chest"',
].join('\n');

export function PlanImportView({
  activePlan,
  weightUnit,
  onActivated,
  onToast,
}: PlanImportViewProps) {
  const [step, setStep] = useState<ImportStep>({ kind: 'input', rawCsv: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePasteFromClipboard = async () => {
    if (!navigator.clipboard?.readText) {
      textareaRef.current?.focus();
      onToast('Tap and hold in the box to paste your CSV');
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onToast('Clipboard is empty');
        return;
      }
      setStep({ kind: 'input', rawCsv: text });
      onToast('CSV pasted from clipboard');
    } catch {
      textareaRef.current?.focus();
      onToast('Tap and hold in the box to paste your CSV');
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      setStep({ kind: 'input', rawCsv: text });
      onToast(`Loaded ${file.name}`);
    } catch {
      onToast('Could not read the selected file');
    }
  };

  const handleParsePreview = () => {
    if (step.kind !== 'input') {
      return;
    }
    const parsed = parsePlanCsv(step.rawCsv, weightUnit);
    setStep({
      kind: 'preview',
      rawCsv: step.rawCsv,
      planName: defaultPlanName(),
      parsed,
    });
  };

  const handleConfirmActivate = async () => {
    if (step.kind !== 'preview' || step.parsed.exerciseCount === 0 || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      const resolvedName = step.planName.trim() || defaultPlanName();
      const activated = await activateTrainingPlan({
        name: resolvedName,
        days: step.parsed.days,
      });
      setStep({ kind: 'input', rawCsv: '' });
      onActivated(activated);
    } catch {
      onToast('Could not activate Training Plan');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (step.kind === 'input') {
    return (
      <div className="space-y-4">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            Import CSV Training Plan
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Paste a CSV block from your chatbot or upload a{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-slate-700">
              .csv
            </code>{' '}
            file to preview Workout Days before activating.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handlePasteFromClipboard()}
              className="flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 active:scale-[0.99]"
            >
              Paste from Clipboard
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 active:scale-[0.99]"
            >
              Upload .csv File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={(event) => void handleFileChange(event)}
              className="sr-only"
              aria-label="Upload CSV file"
            />
          </div>

          <div className="mt-4">
            <label
              htmlFor="plan-csv-input"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Raw CSV
            </label>
            <textarea
              id="plan-csv-input"
              ref={textareaRef}
              value={step.rawCsv}
              onChange={(event) =>
                setStep({ kind: 'input', rawCsv: event.target.value })
              }
              rows={10}
              placeholder={CSV_PLACEHOLDER}
              spellCheck={false}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <button
            type="button"
            onClick={handleParsePreview}
            className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 active:scale-[0.99]"
          >
            Parse &amp; Preview
          </button>
        </section>
      </div>
    );
  }

  const { parsed, planName } = step;
  const canConfirm = parsed.exerciseCount > 0 && !isSubmitting;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            Preview &amp; Confirm
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
            {parsed.days.length}{' '}
            {parsed.days.length === 1 ? 'Day' : 'Days'} · {parsed.exerciseCount}{' '}
            {parsed.exerciseCount === 1 ? 'Exercise' : 'Exercises'}
          </span>
        </div>

        <div className="mt-3">
          <label
            htmlFor="plan-name-input"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Plan Name
          </label>
          <input
            id="plan-name-input"
            type="text"
            value={planName}
            onChange={(event) =>
              setStep({
                ...step,
                planName: event.target.value,
              })
            }
            placeholder={defaultPlanName()}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        {activePlan ? (
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs leading-relaxed text-blue-900">
            Activating this plan will archive{' '}
            <span className="font-semibold">{activePlan.name}</span> (all logged
            sessions are preserved).
          </div>
        ) : null}

        {parsed.warnings.length > 0 ? (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950"
          >
            <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
              Warnings ({parsed.warnings.length})
            </p>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed">
              {parsed.warnings.map((warning, index) => (
                <li key={`${warning.rowNumber}-${warning.field ?? 'row'}-${index}`}>
                  <span className="font-semibold">
                    Row {warning.rowNumber}
                    {warning.field ? ` (${warning.field})` : ''}:
                  </span>{' '}
                  {warning.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => void handleConfirmActivate()}
            className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
          >
            {isSubmitting ? 'Activating...' : 'Confirm & Activate Plan'}
          </button>
          <button
            type="button"
            onClick={() => setStep({ kind: 'input', rawCsv: step.rawCsv })}
            className="flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Back to Edit
          </button>
        </div>
      </section>

      {parsed.exerciseCount === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-900">
            No valid Exercise Prescriptions found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Review the warnings above and go back to fix the CSV before
            activating.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {parsed.days.map((day) => (
            <section
              key={day.dayNumber}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  Day {day.dayNumber}: {day.dayName}
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  {day.exercises.length}{' '}
                  {day.exercises.length === 1 ? 'exercise' : 'exercises'}
                </span>
              </div>

              <ul className="mt-2.5 divide-y divide-slate-100">
                {day.exercises.map((exercise) => (
                  <li key={exercise.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {exercise.exercise}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {exercise.sets} × {exercise.reps} · Rest{' '}
                          {exercise.restSeconds}s
                          {exercise.targetRpe
                            ? ` · RPE ${exercise.targetRpe}`
                            : ''}
                        </p>
                      </div>
                      {exercise.targetWeight !== undefined &&
                      exercise.targetWeightUnit ? (
                        <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">
                          {formatWeight(
                            exercise.targetWeight,
                            exercise.targetWeightUnit,
                            weightUnit,
                          )}
                        </span>
                      ) : null}
                    </div>

                    {exercise.notes ? (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {exercise.notes}
                      </p>
                    ) : null}

                    {exercise.nlmRefs.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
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
      )}
    </div>
  );
}
