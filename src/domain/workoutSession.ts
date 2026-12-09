import { generateId } from './csvPlanParser';
import { computeRestEndsAt } from './restTimer';
import type {
  LoggedExercise,
  LoggedSet,
  TrainingPlan,
  WeightUnit,
  WorkoutDay,
  WorkoutSession,
} from './types';
import { convertWeight } from './units';

export function formatLocalDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createWorkoutSession(
  plan: TrainingPlan,
  day: WorkoutDay,
  weightUnit: WeightUnit,
  now: Date = new Date(),
): WorkoutSession {
  const exercises: LoggedExercise[] = day.exercises.map((prescription) => {
    const initialWeight =
      prescription.targetWeight !== undefined
        ? convertWeight(
            prescription.targetWeight,
            prescription.targetWeightUnit ?? weightUnit,
            weightUnit,
          )
        : null;

    const sets: LoggedSet[] = Array.from(
      { length: prescription.sets },
      (_, index) => ({
        setNumber: index + 1,
        weight: initialWeight,
        weightUnit,
        reps: prescription.reps,
        rpe: prescription.targetRpe ?? '',
        completed: false,
      }),
    );

    const loggedExercise: LoggedExercise = {
      prescriptionId: prescription.id,
      exercise: prescription.exercise,
      plannedSets: prescription.sets,
      plannedReps: prescription.reps,
      restSeconds: prescription.restSeconds,
      nlmRefs: prescription.nlmRefs.map((ref) => ({ ...ref })),
      sets,
    };

    if (prescription.targetRpe !== undefined) {
      loggedExercise.targetRpe = prescription.targetRpe;
    }
    if (prescription.notes !== undefined) {
      loggedExercise.notes = prescription.notes;
    }

    return loggedExercise;
  });

  return {
    id: generateId(),
    planId: plan.id,
    planName: plan.name,
    dayNumber: day.dayNumber,
    dayName: day.dayName,
    date: formatLocalDate(now),
    startedAt: now.toISOString(),
    status: 'in_progress',
    restEndsAt: null,
    exercises,
    notes: '',
  };
}

export function updateLoggedSet(
  session: WorkoutSession,
  exerciseIndex: number,
  setIndex: number,
  patch: Partial<Pick<LoggedSet, 'weight' | 'reps' | 'rpe'>>,
): WorkoutSession {
  const targetExercise = session.exercises[exerciseIndex];
  if (!targetExercise || !targetExercise.sets[setIndex]) {
    return session;
  }

  return {
    ...session,
    exercises: session.exercises.map((exercise, eIdx) => {
      if (eIdx !== exerciseIndex) {
        return exercise;
      }
      return {
        ...exercise,
        sets: exercise.sets.map((set, sIdx) =>
          sIdx === setIndex ? { ...set, ...patch } : set,
        ),
      };
    }),
  };
}

export function toggleSetCompleted(
  session: WorkoutSession,
  exerciseIndex: number,
  setIndex: number,
  completed: boolean,
  now: Date = new Date(),
): WorkoutSession {
  const targetExercise = session.exercises[exerciseIndex];
  if (!targetExercise || !targetExercise.sets[setIndex]) {
    return session;
  }

  const nextRestEndsAt =
    completed && targetExercise.restSeconds > 0
      ? computeRestEndsAt(targetExercise.restSeconds, now.getTime())
      : session.restEndsAt;

  return {
    ...session,
    restEndsAt: nextRestEndsAt,
    exercises: session.exercises.map((exercise, eIdx) => {
      if (eIdx !== exerciseIndex) {
        return exercise;
      }
      return {
        ...exercise,
        sets: exercise.sets.map((set, sIdx) => {
          if (sIdx !== setIndex) {
            return set;
          }
          if (completed) {
            return {
              ...set,
              completed: true,
              completedAt: now.toISOString(),
            };
          }
          const { completedAt: _removed, ...rest } = set;
          return {
            ...rest,
            completed: false,
          };
        }),
      };
    }),
  };
}

export function clearSessionRestTimer(session: WorkoutSession): WorkoutSession {
  return {
    ...session,
    restEndsAt: null,
  };
}

export function updateSessionNotes(
  session: WorkoutSession,
  notes: string,
): WorkoutSession {
  return {
    ...session,
    notes,
  };
}

export function convertSessionWeightUnit(
  session: WorkoutSession,
  targetUnit: WeightUnit,
): WorkoutSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => ({
        ...set,
        weight:
          set.weight !== null
            ? convertWeight(set.weight, set.weightUnit, targetUnit)
            : null,
        weightUnit: targetUnit,
      })),
    })),
  };
}

export function completeWorkoutSession(
  session: WorkoutSession,
  now: Date = new Date(),
): WorkoutSession {
  return {
    ...session,
    status: 'completed',
    completedAt: now.toISOString(),
    restEndsAt: null,
  };
}

export function countCompletedSets(session: WorkoutSession): {
  completed: number;
  total: number;
} {
  let completed = 0;
  let total = 0;
  for (const exercise of session.exercises) {
    for (const set of exercise.sets) {
      total += 1;
      if (set.completed) {
        completed += 1;
      }
    }
  }
  return { completed, total };
}

export function parseWeightInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}
