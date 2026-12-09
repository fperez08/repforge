import type { AppSettings, TrainingPlan, WorkoutSession } from './types';

export interface DeviceBackupFile {
  schemaVersion: 1;
  app: 'repforge';
  exportedAt: string;
  settings: AppSettings;
  trainingPlans: TrainingPlan[];
  workoutSessions: WorkoutSession[];
}

export type ParseBackupResult =
  | { ok: true; backup: DeviceBackupFile }
  | { ok: false; error: string };

export function buildDeviceBackup(
  data: Pick<DeviceBackupFile, 'settings' | 'trainingPlans' | 'workoutSessions'>,
  now: Date = new Date(),
): DeviceBackupFile {
  return {
    schemaVersion: 1,
    app: 'repforge',
    exportedAt: now.toISOString(),
    settings: data.settings,
    trainingPlans: data.trainingPlans,
    workoutSessions: data.workoutSessions,
  };
}

export function deviceBackupFilename(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `repforge-backup-${y}-${m}-${d}.json`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseDeviceBackup(text: string): ParseBackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  if (!isRecord(raw)) {
    return { ok: false, error: 'This file is not a RepForge backup.' };
  }
  if (raw.app !== 'repforge') {
    return { ok: false, error: 'This file is not a RepForge backup.' };
  }
  if (raw.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported backup schemaVersion: ${String(raw.schemaVersion)}.`,
    };
  }
  if (!Array.isArray(raw.trainingPlans) || !Array.isArray(raw.workoutSessions)) {
    return {
      ok: false,
      error: 'Backup is missing trainingPlans or workoutSessions.',
    };
  }
  const settings = raw.settings;
  if (
    !isRecord(settings) ||
    (settings.weightUnit !== 'lb' && settings.weightUnit !== 'kg')
  ) {
    return { ok: false, error: 'Backup settings are missing or invalid.' };
  }
  return {
    ok: true,
    backup: {
      schemaVersion: 1,
      app: 'repforge',
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
      settings: { ...(settings as unknown as AppSettings), id: 'singleton' },
      trainingPlans: raw.trainingPlans as TrainingPlan[],
      workoutSessions: raw.workoutSessions as WorkoutSession[],
    },
  };
}
