import { useEffect, useRef, useState } from 'react';
import { saveWorkoutSession } from '../db/database';
import type { WeightUnit, WorkoutSession } from '../domain/types';
import {
  clearSessionRestTimer,
  convertSessionWeightUnit,
  countCompletedSets,
  parseWeightInput,
  toggleSetCompleted,
  updateLoggedSet,
  updateSessionNotes,
} from '../domain/workoutSession';
import { unlockRestChimeAudio } from '../hooks/restChime';
import { useWakeLock } from '../hooks/useWakeLock';

interface WorkoutSessionViewProps {
  session: WorkoutSession;
  weightUnit: WeightUnit;
  dismissRestTimerToken: number;
  onFinish: (session: WorkoutSession) => Promise<void> | void;
  onDiscard: (sessionId: string) => Promise<void> | void;
}

const SAVE_DEBOUNCE_MS = 150;

function weightKey(exerciseIndex: number, setIndex: number): string {
  return `${exerciseIndex}-${setIndex}`;
}

function buildWeightMap(session: WorkoutSession): Record<string, string> {
  const map: Record<string, string> = {};
  session.exercises.forEach((exercise, eIdx) => {
    exercise.sets.forEach((set, sIdx) => {
      map[weightKey(eIdx, sIdx)] = set.weight === null ? '' : String(set.weight);
    });
  });
  return map;
}

export function WorkoutSessionView({
  session,
  weightUnit,
  dismissRestTimerToken,
  onFinish,
  onDiscard,
}: WorkoutSessionViewProps) {
  const [draft, setDraft] = useState<WorkoutSession>(session);
  const [rawWeights, setRawWeights] = useState<Record<string, string>>(() =>
    buildWeightMap(session),
  );
  const [expandedExercises, setExpandedExercises] = useState<
    Record<number, boolean>
  >({});
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const draftRef = useRef<WorkoutSession>(session);
  const saveTimerRef = useRef<number | null>(null);
  const hasPendingSaveRef = useRef(false);
  const settledRef = useRef(false);
  const sessionIdRef = useRef(session.id);
  const lastUnitRef = useRef<WeightUnit>(weightUnit);
  const lastDismissTokenRef = useRef(dismissRestTimerToken);

  useWakeLock(draft.status === 'in_progress' && !isSubmitting);

  const clearPendingTimer = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  };

  const flushSave = () => {
    clearPendingTimer();
    if (!settledRef.current && hasPendingSaveRef.current) {
      hasPendingSaveRef.current = false;
      void saveWorkoutSession(draftRef.current);
    }
  };

  const scheduleSave = () => {
    hasPendingSaveRef.current = true;
    clearPendingTimer();
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (!settledRef.current && hasPendingSaveRef.current) {
        hasPendingSaveRef.current = false;
        void saveWorkoutSession(draftRef.current);
      }
    }, SAVE_DEBOUNCE_MS);
  };

  const persistNow = (next: WorkoutSession) => {
    clearPendingTimer();
    hasPendingSaveRef.current = false;
    draftRef.current = next;
    setDraft(next);
    void saveWorkoutSession(next);
  };

  useEffect(() => {
    if (sessionIdRef.current !== session.id) {
      clearPendingTimer();
      hasPendingSaveRef.current = false;
      settledRef.current = false;
      sessionIdRef.current = session.id;
      lastUnitRef.current = weightUnit;
      draftRef.current = session;
      setDraft(session);
      setRawWeights(buildWeightMap(session));
      setExpandedExercises({});
      setConfirmingDiscard(false);
      setIsSubmitting(false);
    }
  }, [session, weightUnit]);

  useEffect(() => {
    if (lastUnitRef.current === weightUnit) {
      return;
    }
    lastUnitRef.current = weightUnit;
    clearPendingTimer();
    hasPendingSaveRef.current = false;
    const converted = convertSessionWeightUnit(draftRef.current, weightUnit);
    draftRef.current = converted;
    setDraft(converted);
    setRawWeights(buildWeightMap(converted));
    if (!settledRef.current) {
      void saveWorkoutSession(converted);
    }
  }, [weightUnit]);

  useEffect(() => {
    if (lastDismissTokenRef.current === dismissRestTimerToken) {
      return;
    }
    lastDismissTokenRef.current = dismissRestTimerToken;
    if (settledRef.current) {
      return;
    }
    persistNow(clearSessionRestTimer(draftRef.current));
  }, [dismissRestTimerToken]);

  useEffect(() => {
    return () => {
      clearPendingTimer();
      if (!settledRef.current && hasPendingSaveRef.current) {
        hasPendingSaveRef.current = false;
        void saveWorkoutSession(draftRef.current);
      }
    };
  }, []);

  const { completed, total } = countCompletedSets(draft);

  const handleWeightChange = (
    exerciseIndex: number,
    setIndex: number,
    raw: string,
  ) => {
    const key = weightKey(exerciseIndex, setIndex);
    setRawWeights((prev) => ({ ...prev, [key]: raw }));
    const next = updateLoggedSet(draftRef.current, exerciseIndex, setIndex, {
      weight: parseWeightInput(raw),
    });
    draftRef.current = next;
    setDraft(next);
    scheduleSave();
  };

  const handleWeightBlur = (exerciseIndex: number, setIndex: number) => {
    const set = draftRef.current.exercises[exerciseIndex]?.sets[setIndex];
    if (set) {
      const key = weightKey(exerciseIndex, setIndex);
      setRawWeights((prev) => ({
        ...prev,
        [key]: set.weight === null ? '' : String(set.weight),
      }));
    }
    flushSave();
  };

  const handleRepsChange = (
    exerciseIndex: number,
    setIndex: number,
    value: string,
  ) => {
    const next = updateLoggedSet(draftRef.current, exerciseIndex, setIndex, {
      reps: value,
    });
    draftRef.current = next;
    setDraft(next);
    scheduleSave();
  };

  const handleRpeChange = (
    exerciseIndex: number,
    setIndex: number,
    value: string,
  ) => {
    const next = updateLoggedSet(draftRef.current, exerciseIndex, setIndex, {
      rpe: value,
    });
    draftRef.current = next;
    setDraft(next);
    scheduleSave();
  };

  const handleToggleComplete = (
    exerciseIndex: number,
    setIndex: number,
    currentlyCompleted: boolean,
  ) => {
    const exercise = draftRef.current.exercises[exerciseIndex];
    if (!currentlyCompleted && exercise && exercise.restSeconds > 0) {
      unlockRestChimeAudio();
    }
    const next = toggleSetCompleted(
      draftRef.current,
      exerciseIndex,
      setIndex,
      !currentlyCompleted,
    );
    persistNow(next);
  };

  const handleNotesChange = (value: string) => {
    const next = updateSessionNotes(draftRef.current, value);
    draftRef.current = next;
    setDraft(next);
    scheduleSave();
  };

  const handleToggleExerciseDetails = (exerciseIndex: number) => {
    setExpandedExercises((prev) => ({
      ...prev,
      [exerciseIndex]: !prev[exerciseIndex],
    }));
  };

  const handleFinishClick = async () => {
    if (isSubmitting) {
      return;
    }
    clearPendingTimer();
    hasPendingSaveRef.current = false;
    settledRef.current = true;
    setIsSubmitting(true);
    try {
      await onFinish(draftRef.current);
    } catch {
      settledRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleConfirmDiscard = async () => {
    if (isSubmitting) {
      return;
    }
    clearPendingTimer();
    hasPendingSaveRef.current = false;
    settledRef.current = true;
    setIsSubmitting(true);
    try {
      await onDiscard(draftRef.current.id);
    } catch {
      settledRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-slate-900">
            Day {draft.dayNumber}: {draft.dayName}
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {completed}/{total} sets completed
          </p>
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleFinishClick()}
          className="shrink-0 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50"
        >
          Finish
        </button>
      </section>

      <div className="space-y-3">
        {draft.exercises.map((exercise, exerciseIndex) => {
          const hasNotes = Boolean(exercise.notes && exercise.notes.trim());
          const hasDetails = hasNotes || exercise.nlmRefs.length > 0;
          const isExpanded = Boolean(expandedExercises[exerciseIndex]);
          const prescriptionSummary = `${exercise.plannedSets} × ${exercise.plannedReps} · Rest ${exercise.restSeconds}s${
            exercise.targetRpe ? ` · RPE ${exercise.targetRpe}` : ''
          }`;

          return (
            <section
              key={`${exercise.prescriptionId}-${exerciseIndex}`}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
            >
              {hasDetails ? (
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => handleToggleExerciseDetails(exerciseIndex)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900">
                      {exercise.exercise}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {prescriptionSummary}
                    </p>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              ) : (
                <div className="px-3.5 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    {exercise.exercise}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {prescriptionSummary}
                  </p>
                </div>
              )}

              {hasDetails && isExpanded ? (
                <div className="space-y-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                  {hasNotes ? (
                    <p className="text-xs leading-relaxed text-slate-600">
                      {exercise.notes}
                    </p>
                  ) : null}
                  {exercise.nlmRefs.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {exercise.nlmRefs.map((ref) => (
                        <a
                          key={`${exercise.prescriptionId}-${ref.raw}`}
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
                </div>
              ) : null}

              <div className="border-t border-slate-100">
                <table className="w-full table-fixed border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="w-10 py-1.5 pl-3 pr-1 text-center">Set</th>
                      <th className="px-1.5 py-1.5">Weight ({weightUnit})</th>
                      <th className="w-20 px-1.5 py-1.5">Reps</th>
                      <th className="w-16 px-1.5 py-1.5">RPE</th>
                      <th className="w-12 py-1.5 pl-1 pr-2 text-center">✓</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {exercise.sets.map((set, setIndex) => {
                      const key = weightKey(exerciseIndex, setIndex);
                      const weightVal =
                        rawWeights[key] ??
                        (set.weight === null ? '' : String(set.weight));
                      return (
                        <tr
                          key={set.setNumber}
                          className={
                            set.completed ? 'bg-emerald-50/70' : 'bg-white'
                          }
                        >
                          <td className="py-1 pl-3 pr-1 text-center text-xs font-bold text-slate-500">
                            {set.setNumber}
                          </td>
                          <td className="px-1.5 py-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`${exercise.exercise} set ${set.setNumber} weight in ${weightUnit}`}
                              value={weightVal}
                              placeholder="—"
                              onChange={(event) =>
                                handleWeightChange(
                                  exerciseIndex,
                                  setIndex,
                                  event.target.value,
                                )
                              }
                              onBlur={() =>
                                handleWeightBlur(exerciseIndex, setIndex)
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-1.5 py-1">
                            <input
                              type="text"
                              inputMode="text"
                              aria-label={`${exercise.exercise} set ${set.setNumber} reps`}
                              value={set.reps}
                              onChange={(event) =>
                                handleRepsChange(
                                  exerciseIndex,
                                  setIndex,
                                  event.target.value,
                                )
                              }
                              onBlur={flushSave}
                              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-1.5 py-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`${exercise.exercise} set ${set.setNumber} RPE`}
                              value={set.rpe}
                              placeholder="—"
                              onChange={(event) =>
                                handleRpeChange(
                                  exerciseIndex,
                                  setIndex,
                                  event.target.value,
                                )
                              }
                              onBlur={flushSave}
                              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="py-1 pl-1 pr-2 text-center">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={set.completed}
                              aria-label={`Mark ${exercise.exercise} set ${set.setNumber} ${set.completed ? 'incomplete' : 'complete'}`}
                              onClick={() =>
                                handleToggleComplete(
                                  exerciseIndex,
                                  setIndex,
                                  set.completed,
                                )
                              }
                              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <span
                                className={`flex h-7 w-7 items-center justify-center rounded-lg border text-sm font-bold transition-colors ${
                                  set.completed
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-300 bg-white text-transparent'
                                }`}
                              >
                                ✓
                              </span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <label
          htmlFor="session-notes"
          className="block text-xs font-bold uppercase tracking-wide text-slate-600"
        >
          Session Notes
        </label>
        <textarea
          id="session-notes"
          rows={3}
          value={draft.notes}
          onChange={(event) => handleNotesChange(event.target.value)}
          onBlur={flushSave}
          placeholder="How did the Workout Session feel? Form cues, fatigue, or adjustments for next time..."
          className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
        />
      </section>

      <section className="space-y-3">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleFinishClick()}
          className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
        >
          Finish Session
        </button>

        {confirmingDiscard ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <p className="text-xs font-semibold text-rose-900">
              Discard this Workout Session? All logged sets will be permanently
              deleted.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmingDiscard(false)}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleConfirmDiscard()}
                className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                Confirm Discard
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setConfirmingDiscard(true)}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
          >
            Discard Session
          </button>
        )}
      </section>
    </div>
  );
}
