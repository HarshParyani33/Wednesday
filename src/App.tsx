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
import { HomeDashboard } from './components/HomeDashboard';
import { PaceLogo } from './components/PaceLogo';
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
  const onboardingCompleted = useStepwiseStore((s) => s.onboardingCompleted);
  const completeOnboarding = useStepwiseStore((s) => s.completeOnboarding);
  const telemetry = useStepwiseStore((s) => s.telemetry);
  const setTelemetry = useStepwiseStore((s) => s.setTelemetry);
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

  if (!initialized) {
    return (
      <div
        data-low-resource={lowResource ? 'true' : 'false'}
        className={`${rootClass} flex min-h-screen flex-col items-center justify-center gap-3 p-6`}
        style={{ backgroundColor: 'var(--sw-bg)', color: 'var(--sw-text)' }}
        role="status"
        aria-live="polite"
      >
        <PaceLogo variant="full" className="h-14 w-auto" />
        <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
          Loading your workspace...
        </p>
      </div>
    );
  }

  if (widgetCompact) {
    return (
      <div
        data-low-resource={lowResource ? 'true' : 'false'}
        className={`${rootClass} h-screen w-screen overflow-hidden`}
      >
        <CompactWidget />
      </div>
    );
  }

  const pendingSuggestions = getPendingSuggestions();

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
          <div className="mb-5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="sr-only">PACE</h1>
              <PaceLogo variant="full" className="h-9 w-auto max-w-[132px]" />
            </div>
            <button
              type="button"
              onClick={toggleWidgetCompact}
              aria-label="Switch to compact widget"
              title="Switch to Compact Desktop Widget"
              className="pace-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs font-medium"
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
        <div className="mx-auto max-w-4xl space-y-4">
          {initialized && !onboardingCompleted && (
            <section
              aria-label="Welcome to PACE"
              className="pace-card flex flex-wrap items-center justify-between gap-3 p-4"
              style={{ borderColor: 'var(--sw-accent)' }}
            >
              <div className="flex items-center gap-3">
                <PaceLogo variant="symbol" className="h-8 w-8 shrink-0" decorative />
                <div>
                  <p className="text-xs font-semibold" style={{ color: 'var(--sw-accent)' }}>
                    Welcome to PACE — Plan. Act. Celebrate. Evolve.
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--sw-muted)' }}>
                    Organize tasks by energy and capacity without rigid schedules or guilt.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void completeOnboarding()}
                className="pace-btn-primary px-3 py-1.5 text-xs font-medium"
              >
                Got it
              </button>
            </section>
          )}

          {activeSection === 'home' && <HomeDashboard />}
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
