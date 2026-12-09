import Dexie, { type Table } from 'dexie';
import { generateId } from '../domain/csvPlanParser';
import {
  buildDeviceBackup,
  type DeviceBackupFile,
} from '../domain/deviceBackup';
import type {
  AppSettings,
  TrainingPlan,
  WeightUnit,
  WorkoutDay,
  WorkoutSession,
} from '../domain/types';
import {
  completeWorkoutSession,
  convertSessionWeightUnit,
  createWorkoutSession,
} from '../domain/workoutSession';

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

export async function startOrResumeWorkoutSession(
  plan: TrainingPlan,
  day: WorkoutDay,
  weightUnit: WeightUnit,
): Promise<WorkoutSession> {
  const existing = await db.workoutSessions
    .where('[planId+status]')
    .equals([plan.id, 'in_progress'])
    .filter((session) => session.dayNumber === day.dayNumber)
    .first();

  if (existing) {
    return existing;
  }

  const completedSessions = await db.workoutSessions
    .where('status')
    .equals('completed')
    .toArray();
  const session = createWorkoutSession(
    plan,
    day,
    weightUnit,
    new Date(),
    completedSessions,
  );
  await db.workoutSessions.add(session);
  return session;
}

export async function saveWorkoutSession(
  session: WorkoutSession,
): Promise<void> {
  await db.workoutSessions.put(session);
}

export async function finishWorkoutSession(
  session: WorkoutSession,
): Promise<WorkoutSession> {
  const completed = completeWorkoutSession(session);
  await db.workoutSessions.put(completed);
  return completed;
}

export async function discardWorkoutSession(sessionId: string): Promise<void> {
  await db.workoutSessions.delete(sessionId);
}

export async function setWeightUnitAndConvertInProgressSessions(
  unit: WeightUnit,
): Promise<void> {
  await db.transaction('rw', db.appSettings, db.workoutSessions, async () => {
    const current =
      (await db.appSettings.get('singleton')) ?? DEFAULT_APP_SETTINGS;
    await db.appSettings.put({
      ...current,
      weightUnit: unit,
      id: 'singleton',
    });

    const inProgress = await db.workoutSessions
      .where('status')
      .equals('in_progress')
      .toArray();

    for (const session of inProgress) {
      const converted = convertSessionWeightUnit(session, unit);
      await db.workoutSessions.put(converted);
    }
  });
}

export async function readDeviceBackup(): Promise<DeviceBackupFile> {
  const [settings, trainingPlans, workoutSessions] = await Promise.all([
    getOrInitSettings(),
    db.trainingPlans.toArray(),
    db.workoutSessions.toArray(),
  ]);
  return buildDeviceBackup({ settings, trainingPlans, workoutSessions });
}

export async function restoreDeviceBackup(
  backup: DeviceBackupFile,
): Promise<void> {
  await db.transaction(
    'rw',
    db.trainingPlans,
    db.workoutSessions,
    db.appSettings,
    async () => {
      await db.trainingPlans.clear();
      await db.workoutSessions.clear();
      await db.appSettings.clear();
      await db.trainingPlans.bulkAdd(backup.trainingPlans);
      await db.workoutSessions.bulkAdd(backup.workoutSessions);
      await db.appSettings.put({ ...backup.settings, id: 'singleton' });
    },
  );
}

export function requestPersistentStorage(): void {
  if (typeof navigator === 'undefined') {
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
}
