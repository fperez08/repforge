import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  DEFAULT_APP_SETTINGS,
  db,
  discardWorkoutSession,
  finishWorkoutSession,
  getOrInitSettings,
  requestPersistentStorage,
  setWeightUnitAndConvertInProgressSessions,
  startOrResumeWorkoutSession,
  updateSettings,
} from './db/database';
import {
  TAB_BY_ID,
  type TabId,
  type TrainingPlan,
  type WeightUnit,
  type WorkoutDay,
  type WorkoutSession,
} from './domain/types';
import { ActivePlanView } from './components/ActivePlanView';
import { AppShell } from './components/AppShell';
import { PlanImportView } from './components/PlanImportView';
import { RestTimerPill } from './components/RestTimerPill';
import { Toast, type ToastAction } from './components/Toast';
import { UnitToggle } from './components/UnitToggle';
import { WorkoutSessionView } from './components/WorkoutSessionView';
import { unlockRestChimeAudio } from './hooks/restChime';
import { useRestTimer } from './hooks/useRestTimer';

interface ToastState {
  message: string;
  action?: ToastAction;
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('workout');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [dismissRestTimerToken, setDismissRestTimerToken] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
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
  const inProgressSessions = useLiveQuery(
    () => db.workoutSessions.where('status').equals('in_progress').toArray(),
    [],
    [],
  );

  const completedSessions = useLiveQuery(
    () => db.workoutSessions.where('status').equals('completed').toArray(),
    [],
    [],
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      options?: { action?: ToastAction; durationMs?: number },
    ) => {
      const wrappedAction = options?.action
        ? {
            label: options.action.label,
            onClick: () => {
              dismissToast();
              options.action?.onClick();
            },
          }
        : undefined;

      setToast({ message, action: wrappedAction });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, options?.durationMs ?? 2200);
    },
    [dismissToast],
  );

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
  const timerMuted = settings?.timerMuted ?? false;

  const activeSession =
    activeSessionId !== null
      ? (inProgressSessions.find((s) => s.id === activeSessionId) ?? null)
      : null;

  const isViewingSession = activeTab === 'workout' && activeSession !== null;

  const timer = useRestTimer({
    restEndsAt: isViewingSession ? (activeSession.restEndsAt ?? null) : null,
    muted: timerMuted,
  });

  const handleToggleTimerMute = useCallback(() => {
    const nextMuted = !timerMuted;
    if (!nextMuted) {
      unlockRestChimeAudio();
    }
    void updateSettings({ timerMuted: nextMuted });
  }, [timerMuted]);

  const handleDismissRestTimer = useCallback(() => {
    setDismissRestTimerToken((token) => token + 1);
  }, []);

  const handleUnitChange = useCallback(
    async (unit: WeightUnit) => {
      await setWeightUnitAndConvertInProgressSessions(unit);
      showToast(`Weight unit set to ${unit}`);
    },
    [showToast],
  );

  const handlePlanActivated = useCallback(
    (plan: TrainingPlan) => {
      setActiveSessionId(null);
      setActiveTab('workout');
      showToast(`Activated "${plan.name}"`);
    },
    [showToast],
  );

  const handleStartOrResumeDay = useCallback(
    async (day: WorkoutDay) => {
      if (!activePlan) {
        return;
      }
      const session = await startOrResumeWorkoutSession(
        activePlan,
        day,
        weightUnit,
      );
      setActiveSessionId(session.id);
    },
    [activePlan, weightUnit],
  );

  const handleResumeSession = useCallback((session: WorkoutSession) => {
    setActiveSessionId(session.id);
  }, []);

  const handleFinishSession = useCallback(
    async (session: WorkoutSession) => {
      await finishWorkoutSession(session);
      setActiveSessionId(null);
      showToast('Workout Session saved', {
        durationMs: 4500,
        action: {
          label: 'Export',
          onClick: () => setActiveTab('export'),
        },
      });
    },
    [showToast],
  );

  const handleDiscardSession = useCallback(
    async (sessionId: string) => {
      await discardWorkoutSession(sessionId);
      setActiveSessionId(null);
      showToast('Workout Session discarded');
    },
    [showToast],
  );

  const headerTitle = isViewingSession
    ? `Day ${activeSession.dayNumber}: ${activeSession.dayName}`
    : activeTab === 'workout' && activePlan
      ? activePlan.name
      : TAB_BY_ID[activeTab].title;

  const headerLeft = isViewingSession ? (
    <button
      type="button"
      onClick={() => setActiveSessionId(null)}
      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
    >
      <span aria-hidden="true">←</span>
      <span>Days</span>
    </button>
  ) : undefined;

  const headerCenter =
    isViewingSession && timer.phase !== 'idle' ? (
      <RestTimerPill
        phase={timer.phase}
        remainingSeconds={timer.remainingSeconds}
        muted={timerMuted}
        pulsing={timer.pulsing}
        onToggleMute={handleToggleTimerMute}
        onDismiss={handleDismissRestTimer}
      />
    ) : undefined;

  return (
    <>
      <AppShell
        title={headerTitle}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        headerLeft={headerLeft}
        headerCenter={headerCenter}
        headerRight={
          <UnitToggle value={weightUnit} onChange={handleUnitChange} />
        }
      >
        {activeTab === 'workout' ? (
          activeSession ? (
            <WorkoutSessionView
              session={activeSession}
              weightUnit={weightUnit}
              dismissRestTimerToken={dismissRestTimerToken}
              onFinish={handleFinishSession}
              onDiscard={handleDiscardSession}
            />
          ) : activePlan ? (
            <ActivePlanView
              plan={activePlan}
              weightUnit={weightUnit}
              inProgressSessions={inProgressSessions}
              completedSessions={completedSessions}
              onStartOrResumeDay={handleStartOrResumeDay}
              onResumeSession={handleResumeSession}
            />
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
          <PlanImportView
            activePlan={activePlan}
            weightUnit={weightUnit}
            onActivated={handlePlanActivated}
            onToast={showToast}
          />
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
      <Toast message={toast?.message ?? null} action={toast?.action} />
    </>
  );
}
export default App;
