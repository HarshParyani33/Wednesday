import { useEffect } from 'react';
import {
  CalendarRange,
  CheckSquare,
  Gamepad2,
  Home,
  Inbox,
  Minimize2,
  Settings,
  Target,
  TrendingUp,
} from 'lucide-react';
import { BacklogPanel } from './components/BacklogPanel';
import { CompactWidget } from './components/CompactWidget';
import { GoalsPanel, ProgressPanel } from './components/GoalsAndProgressPanel';
import { SchedulerPanel } from './components/SchedulerPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { TaskListPanel } from './components/TaskListPanel';
import { StepwiseBridge } from './lib/bridge';
import { useStepwiseStore } from './store/useStepwiseStore';
import type { AppSection } from './types/stepwise';

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'backlog', label: 'Backlog', icon: Inbox },
  { id: 'scheduler', label: 'Scheduler', icon: CalendarRange },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'progress', label: 'Progress', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const initialized = useStepwiseStore((s) => s.initialized);
  const initialize = useStepwiseStore((s) => s.initialize);
  const activeSection = useStepwiseStore((s) => s.activeSection);
  const setActiveSection = useStepwiseStore((s) => s.setActiveSection);
  const widgetCompact = useStepwiseStore((s) => s.widgetCompact);
  const toggleWidgetCompact = useStepwiseStore((s) => s.toggleWidgetCompact);
  const theme = useStepwiseStore((s) => s.theme);
  const telemetry = useStepwiseStore((s) => s.telemetry);
  const setTelemetry = useStepwiseStore((s) => s.setTelemetry);
  const tasks = useStepwiseStore((s) => s.tasks);
  const getRecommendedTask = useStepwiseStore((s) => s.getRecommendedTask);
  const getPendingSuggestions = useStepwiseStore((s) => s.getPendingSuggestions);

  useEffect(() => {
    if (!initialized) {
      void initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    void StepwiseBridge.subscribeTelemetry(setTelemetry).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [setTelemetry]);

  const lowResource = telemetry.guardianState !== 'Normal' || telemetry.gamingModeActive;
  const rootClass = `min-h-screen ${theme === 'light' ? 'theme-light' : ''}`;

  if (widgetCompact) {
    return (
      <div
        data-low-resource={lowResource ? 'true' : 'false'}
        className={`${rootClass} flex items-center justify-center p-4`}
      >
        <CompactWidget />
      </div>
    );
  }

  const recommended = getRecommendedTask();
  const pendingSuggestions = getPendingSuggestions();
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;

  return (
    <div
      data-low-resource={lowResource ? 'true' : 'false'}
      className={`${rootClass} flex min-h-screen flex-col md:flex-row`}
      style={{ backgroundColor: 'var(--sw-bg)', color: 'var(--sw-text)' }}
    >
      <aside
        aria-label="Main navigation"
        className="flex flex-col justify-between border-b p-4 md:w-56 md:border-b-0 md:border-r"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <div>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h1 className="text-base font-bold tracking-tight">Wednesday</h1>
              <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                One step at a time
              </p>
            </div>
            <button
              type="button"
              onClick={toggleWidgetCompact}
              aria-label="Switch to compact widget"
              title="Switch to Compact Desktop Widget"
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium"
              style={{ borderColor: 'var(--sw-border)' }}
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Widget
            </button>
          </div>

          <nav className="flex gap-1 overflow-x-auto md:flex-col">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium"
                  style={{
                    backgroundColor: isActive ? 'var(--sw-surface-elevated)' : 'transparent',
                    color: isActive ? 'var(--sw-accent)' : 'var(--sw-text)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.id === 'backlog' && pendingSuggestions.length > 0 && (
                    <span
                      className="ml-auto rounded-full px-1.5 py-0.5 text-[10px] text-white"
                      style={{ backgroundColor: 'var(--sw-accent)' }}
                    >
                      {pendingSuggestions.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div
          className="mt-4 hidden border-t pt-3 text-xs md:block"
          style={{ borderColor: 'var(--sw-border)' }}
        >
          <p style={{ color: 'var(--sw-muted)' }}>
            Guardian: <strong style={{ color: 'var(--sw-text)' }}>{telemetry.guardianState}</strong>
          </p>
          {telemetry.gamingModeActive && (
            <p className="mt-1 inline-flex items-center gap-1 text-amber-400">
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              Gaming Mode Active
            </p>
          )}
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-7">
        <div className="mx-auto max-w-4xl">
          {activeSection === 'home' && (
            <div className="space-y-4">
              <div
                className="rounded-xl border p-5"
                style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
              >
                <p
                  className="text-xs font-medium uppercase tracking-wider"
                  style={{ color: 'var(--sw-accent)' }}
                >
                  Recommended Next Step
                </p>
                {recommended ? (
                  <div className="mt-2">
                    <h2 className="text-lg font-semibold">{recommended.title}</h2>
                    {recommended.instructions && (
                      <p
                        className="mt-1.5 whitespace-pre-line text-sm"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        {recommended.instructions}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm" style={{ color: 'var(--sw-muted)' }}>
                    All caught up! Add a small task when you are ready.
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div
                  className="rounded-xl border p-4"
                  style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
                >
                  <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                    Total Tasks
                  </p>
                  <p className="mt-1 text-xl font-semibold">{tasks.length}</p>
                </div>
                <div
                  className="rounded-xl border p-4"
                  style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
                >
                  <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                    Completed
                  </p>
                  <p className="mt-1 text-xl font-semibold">{completedCount}</p>
                </div>
                <div
                  className="rounded-xl border p-4"
                  style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
                >
                  <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                    Backlog Suggestions
                  </p>
                  <p className="mt-1 text-xl font-semibold">{pendingSuggestions.length}</p>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'tasks' && <TaskListPanel />}
          {activeSection === 'backlog' && <BacklogPanel />}
          {activeSection === 'scheduler' && <SchedulerPanel />}
          {activeSection === 'goals' && <GoalsPanel />}
          {activeSection === 'progress' && <ProgressPanel />}
          {activeSection === 'settings' && <SettingsPanel />}
        </div>
      </main>
    </div>
  );
}
