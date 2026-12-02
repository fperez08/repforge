import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  DEFAULT_APP_SETTINGS,
  db,
  getOrInitSettings,
  requestPersistentStorage,
  updateSettings,
} from './db/database';
import { TAB_BY_ID, type TabId, type WeightUnit } from './domain/types';
import { AppShell } from './components/AppShell';
import { UnitToggle } from './components/UnitToggle';
import { Toast } from './components/Toast';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('workout');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const settings = useLiveQuery(
    () => db.appSettings.get('singleton'),
    [],
    DEFAULT_APP_SETTINGS,
  );
  const activePlan = useLiveQuery(
    () => db.trainingPlans.where('status').equals('active').first(),
    [],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    requestPersistentStorage();
    void getOrInitSettings();
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const weightUnit: WeightUnit = settings?.weightUnit ?? 'lb';

  const handleUnitChange = useCallback(
    async (unit: WeightUnit) => {
      await updateSettings({ weightUnit: unit });
      showToast(`Weight unit set to ${unit}`);
    },
    [showToast],
  );

  const headerTitle =
    activeTab === 'workout' && activePlan
      ? activePlan.name
      : TAB_BY_ID[activeTab].title;

  return (
    <>
      <AppShell
        title={headerTitle}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        headerRight={
          <UnitToggle value={weightUnit} onChange={handleUnitChange} />
        }
      >
        {activeTab === 'workout' ? (
          activePlan ? (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                Active Training Plan
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                {activePlan.name}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {activePlan.days.length} Workout{' '}
                {activePlan.days.length === 1 ? 'Day' : 'Days'} ready in{' '}
                {weightUnit}.
              </p>
            </section>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                RepForge
              </p>
              <h2 className="mt-2 text-lg font-bold text-slate-900">
                No active Training Plan yet
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Import a CSV Training Plan from your chatbot to start logging
                Workout Sessions on this device.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('import')}
                className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 active:scale-[0.99]"
              >
                Import Training Plan
              </button>
            </section>
          )
        ) : null}

        {activeTab === 'import' ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Plan Import</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Paste or upload a CSV Training Plan here to preview Workout Days
              and Exercise Prescriptions before activating it.
            </p>
          </section>
        ) : null}

        {activeTab === 'export' ? (
          <div className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">
                History Export
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Copy or download logged Workout Sessions as Markdown in{' '}
                {weightUnit} to share back with your chatbot.
              </p>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">
                Device Backup
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Export or restore a lossless JSON snapshot of all Training
                Plans, Workout Sessions, and settings stored on this device.
              </p>
            </section>
          </div>
        ) : null}
      </AppShell>
      <Toast message={toast} />
    </>
  );
}
export default App;
