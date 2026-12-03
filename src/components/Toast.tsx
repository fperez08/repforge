export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastProps {
  message: string | null;
  action?: ToastAction | null;
}

export function Toast({ message, action }: ToastProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-18 z-40 px-4"
    >
      <div className="mx-auto max-w-lg">
        <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          <span className={action ? 'text-left' : 'w-full text-center'}>
            {message}
          </span>
          {action ? (
            <button
              type="button"
              onClick={action.onClick}
              className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-500 active:scale-[0.98]"
            >
              {action.label}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
