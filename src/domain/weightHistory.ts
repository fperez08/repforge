import type {
  ExercisePrescription,
  LoggedExercise,
  WeightUnit,
  WorkoutSession,
} from './types';
import { convertWeight } from './units';

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function hasWeightedCompletedSet(exercise: LoggedExercise): boolean {
  return exercise.sets.some((set) => set.completed && set.weight !== null);
}

function findLastLoggedExercise(
  exerciseName: string,
  completedSessions: WorkoutSession[],
): LoggedExercise | null {
  const wanted = normalizeName(exerciseName);
  let bestExercise: LoggedExercise | null = null;
  let bestCompletedAt = '';

  for (const session of completedSessions) {
    if (session.status !== 'completed' || !session.completedAt) {
      continue;
    }
    if (bestExercise && session.completedAt <= bestCompletedAt) {
      continue;
    }
    const match = session.exercises.find(
      (exercise) =>
        normalizeName(exercise.exercise) === wanted &&
        hasWeightedCompletedSet(exercise),
    );
    if (match) {
      bestExercise = match;
      bestCompletedAt = session.completedAt;
    }
  }

  return bestExercise;
}

/**
 * Resolves the starting weight for each set of a prescription, in `unit`.
 * Priority: last completed session (any plan) > targetWeight > null.
 */
export function resolveSetWeights(
  prescription: ExercisePrescription,
  completedSessions: WorkoutSession[],
  unit: WeightUnit,
): Array<number | null> {
  const previous = findLastLoggedExercise(
    prescription.exercise,
    completedSessions,
  );

  if (previous) {
    const weighted = previous.sets.filter(
      (set) => set.completed && set.weight !== null,
    );
    const lastWeighted = weighted[weighted.length - 1];
    return Array.from({ length: prescription.sets }, (_, index) => {
      const sameIndex = previous.sets[index];
      const source =
        sameIndex && sameIndex.completed && sameIndex.weight !== null
          ? sameIndex
          : lastWeighted;
      return convertWeight(source.weight as number, source.weightUnit, unit);
    });
  }

  const fallback =
    prescription.targetWeight !== undefined
      ? convertWeight(
          prescription.targetWeight,
          prescription.targetWeightUnit ?? unit,
          unit,
        )
      : null;
  return Array.from({ length: prescription.sets }, () => fallback);
}

export interface ResolvedWeightBadge {
  weight: number;
  source: 'last' | 'target';
}

/** Single weight shown on a Workout Day card, or null when nothing is known. */
export function resolveWeightBadge(
  prescription: ExercisePrescription,
  completedSessions: WorkoutSession[],
  unit: WeightUnit,
): ResolvedWeightBadge | null {
  const [first] = resolveSetWeights(
    { ...prescription, sets: 1 },
    completedSessions,
    unit,
  );
  if (first === null || first === undefined) {
    return null;
  }
  const hasHistory =
    findLastLoggedExercise(prescription.exercise, completedSessions) !== null;
  return { weight: first, source: hasHistory ? 'last' : 'target' };
}
