import { useState, type ChangeEvent } from 'react';
import { readDeviceBackup, restoreDeviceBackup } from '../db/database';
import {
  deviceBackupFilename,
  parseDeviceBackup,
  type DeviceBackupFile,
} from '../domain/deviceBackup';

interface DeviceBackupSectionProps {
  onToast: (message: string) => void;
}

export function DeviceBackupSection({ onToast }: DeviceBackupSectionProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<DeviceBackupFile | null>(null);

  const handleExport = async () => {
    const backup = await readDeviceBackup();
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = deviceBackupFilename();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast('Backup downloaded');
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const result = parseDeviceBackup(await file.text());
    if (result.ok) {
      setError(null);
      setPending(result.backup);
    } else {
      setPending(null);
      setError(result.error);
    }
  };

  const handleConfirm = async () => {
    if (!pending) {
      return;
    }
    try {
      await restoreDeviceBackup(pending);
      setPending(null);
      onToast('Backup restored');
    } catch {
      setPending(null);
      setError('Restore failed. Your existing data was left unchanged.');
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="text-base font-bold text-slate-900">Device Backup</h2>
      <p className="mt-1.5 text-sm text-slate-500">
        Export or restore a lossless JSON snapshot of all Training Plans,
        Workout Sessions, and settings stored on this device.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleExport()}
          className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Export Backup (.json)
        </button>
        <label className="flex cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50">
          Restore Backup (.json)
          <input
            type="file"
            accept=".json,application/json"
            aria-label="Restore Backup file"
            onChange={(event) => void handleFile(event)}
            className="sr-only"
          />
        </label>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-red-600">
          {error}
        </p>
      ) : null}

      {pending ? (
        <div
          role="dialog"
          aria-label="Confirm restore"
          className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <h3 className="text-sm font-bold text-slate-900">Restore preview</h3>
          <dl className="mt-2 space-y-1 text-sm text-slate-700">
            <div>Backup timestamp: {pending.exportedAt || 'unknown'}</div>
            <div>Training Plans: {pending.trainingPlans.length}</div>
            <div>Workout Sessions: {pending.workoutSessions.length}</div>
          </dl>
          <p className="mt-2 text-sm font-semibold text-amber-800">
            Restore performs a full replace of all local data on this device.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleConfirm()}
              className="rounded-xl bg-red-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
            >
              Confirm Full Replace
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
