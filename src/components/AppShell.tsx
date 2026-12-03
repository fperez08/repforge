import type { ReactNode } from 'react';
import { TABS, type TabId } from '../domain/types';

interface AppShellProps {
  title: string;
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  headerLeft?: ReactNode;
  headerCenter?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  title,
  activeTab,
  onTabChange,
  headerLeft,
  headerCenter,
  headerRight,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900">
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-slate-100">
        <header className="safe-top sticky top-0 z-30 bg-slate-900 text-white shadow-sm">
          <div className="flex h-13 items-center justify-between gap-2 px-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              {headerLeft ? (
                <div className="flex shrink-0 items-center">{headerLeft}</div>
              ) : null}
              <h1 className="truncate text-base font-bold tracking-tight">
                {title}
              </h1>
            </div>
            {headerCenter ? (
              <div className="flex shrink-0 items-center">{headerCenter}</div>
            ) : null}
            {headerRight ? (
              <div className="flex shrink-0 items-center">{headerRight}</div>
            ) : null}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-4 pb-24">
          {children}
        </main>

        <nav
          aria-label="Primary navigation"
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white"
        >
          <div className="mx-auto grid max-w-lg grid-cols-3">
            {TABS.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center px-2 py-2 text-xs font-bold transition-colors ${
                    isActive
                      ? 'bg-slate-50 text-blue-600'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`mt-1 h-0.5 w-6 rounded-full transition-opacity ${
                      isActive ? 'bg-blue-600 opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
