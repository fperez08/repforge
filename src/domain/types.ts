export type WeightUnit = 'lb' | 'kg';

export interface NlmReference {
  raw: string;
  kind: 'PMID' | 'PMC';
  id: string;
  url: string;
}

export interface ExercisePrescription {
  id: string;
  order: number;
  exercise: string;
  sets: number;
  reps: string;
  restSeconds: number;
  targetRpe?: string;
  targetWeight?: number;
  targetWeightUnit?: WeightUnit;
  nlmRefs: NlmReference[];
  notes?: string;
}

export interface WorkoutDay {
  dayNumber: number;
  dayName: string;
  exercises: ExercisePrescription[];
}

export interface TrainingPlan {
  id: string;
  name: string;
  status: 'active' | 'archived';
  importedAt: string;
  days: WorkoutDay[];
}

export interface LoggedSet {
  setNumber: number;
  weight: number | null;
  weightUnit: WeightUnit;
  reps: string;
  rpe: string;
  completed: boolean;
  completedAt?: string;
}

export interface LoggedExercise {
  prescriptionId: string;
  exercise: string;
  plannedSets: number;
  plannedReps: string;
  restSeconds: number;
  targetRpe?: string;
  nlmRefs: NlmReference[];
  notes?: string;
  sets: LoggedSet[];
}

export interface WorkoutSession {
  id: string;
  planId: string;
  planName: string;
  dayNumber: number;
  dayName: string;
  date: string;
  startedAt: string;
  completedAt?: string;
  status: 'in_progress' | 'completed';
  restEndsAt?: number | null;
  exercises: LoggedExercise[];
  notes: string;
}

export interface AppSettings {
  id: 'singleton';
  weightUnit: WeightUnit;
  timerMuted: boolean;
}

export type TabId = 'workout' | 'import' | 'export';

export interface TabDefinition {
  id: TabId;
  label: string;
  title: string;
}

export const TABS: readonly TabDefinition[] = [
  { id: 'workout', label: 'Workout', title: 'Workout' },
  { id: 'import', label: 'Plan Import', title: 'Plan Import' },
  { id: 'export', label: 'Export', title: 'Export' },
] as const;

export const TAB_BY_ID: Record<TabId, TabDefinition> = {
  workout: TABS[0],
  import: TABS[1],
  export: TABS[2],
};
