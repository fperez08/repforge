import Dexie, { type Table } from 'dexie';
import { generateId } from '../domain/csvPlanParser';
import type {
  AppSettings,
  TrainingPlan,
  WorkoutDay,
  WorkoutSession,
} from '../domain/types';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'singleton',
  weightUnit: 'lb',
  timerMuted: false,
};

export class RepForgeDB extends Dexie {
  trainingPlans!: Table<TrainingPlan, string>;
  workoutSessions!: Table<WorkoutSession, string>;
  appSettings!: Table<AppSettings, AppSettings['id']>;

  constructor() {
    super('repforge-db');
    this.version(1).stores({
      trainingPlans: 'id, status, importedAt',
      workoutSessions: 'id, planId, status, date, completedAt, [planId+status]',
      appSettings: 'id',
    });
  }
}

export const db = new RepForgeDB();

export async function getOrInitSettings(): Promise<AppSettings> {
  const existing = await db.appSettings.get('singleton');
  if (existing) {
    return existing;
  }
  await db.appSettings.put(DEFAULT_APP_SETTINGS);
  return DEFAULT_APP_SETTINGS;
}

export async function updateSettings(
  patch: Partial<Omit<AppSettings, 'id'>>,
): Promise<AppSettings> {
  const current = await getOrInitSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
    id: 'singleton',
  };
  await db.appSettings.put(next);
  return next;
}

export async function activateTrainingPlan(input: {
  name: string;
  days: WorkoutDay[];
}): Promise<TrainingPlan> {
  const plan: TrainingPlan = {
    id: generateId(),
    name: input.name.trim(),
    status: 'active',
    importedAt: new Date().toISOString(),
    days: input.days,
  };

  await db.transaction('rw', db.trainingPlans, async () => {
    await db.trainingPlans
      .where('status')
      .equals('active')
      .modify({ status: 'archived' });
    await db.trainingPlans.add(plan);
  });

  return plan;
}

export function requestPersistentStorage(): void {
  if (typeof navigator === 'undefined') {
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
}
