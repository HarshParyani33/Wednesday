import { Maximize2, CheckCircle2, Bell, Pin, Sparkles } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';

export function CompactWidget() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const reminders = useStepwiseStore((s) => s.reminders);
  const widgetAlwaysOnTop = useStepwiseStore((s) => s.widgetAlwaysOnTop);
  const toggleWidgetCompact = useStepwiseStore((s) => s.toggleWidgetCompact);
  const toggleWidgetAlwaysOnTop = useStepwiseStore((s) => s.toggleWidgetAlwaysOnTop);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const getRecommendedTask = useStepwiseStore((s) => s.getRecommendedTask);

  const recommended = getRecommendedTask();
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const activeCount = tasks.filter((t) => t.status !== 'Archived').length;
  const nextReminder = reminders.find((r) => r.status === 'Scheduled');
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <section
      aria-label="Wednesday Compact Widget"
      className="mx-auto max-w-sm rounded-2xl border p-4 shadow-lg"
      style={{
        backgroundColor: 'var(--sw-surface)',
        borderColor: 'var(--sw-border)',
      }}
    >
      <div data-tauri-drag-region className="mb-3 flex items-center justify-between">
        <div data-tauri-drag-region>
          <p
            data-tauri-drag-region
            className="text-xs font-medium uppercase tracking-wider"
            style={{ color: 'var(--sw-muted)' }}
          >
            {todayLabel}
          </p>
          <h1 data-tauri-drag-region className="text-sm font-semibold">
            Wednesday
          </h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleWidgetAlwaysOnTop}
            aria-label={widgetAlwaysOnTop ? 'Unpin widget from top' : 'Pin widget on top'}
            title={widgetAlwaysOnTop ? 'Pinned on top' : 'Not pinned'}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium"
            style={{
              borderColor: widgetAlwaysOnTop ? 'var(--sw-accent)' : 'var(--sw-border)',
              backgroundColor: 'var(--sw-surface-elevated)',
              color: widgetAlwaysOnTop ? 'var(--sw-accent)' : 'var(--sw-text)',
            }}
          >
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggleWidgetCompact}
            aria-label="Expand to full dashboard"
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium"
            style={{
              borderColor: 'var(--sw-border)',
              backgroundColor: 'var(--sw-surface-elevated)',
            }}
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Expand
          </button>
        </div>
      </div>

      <div
        className="mb-3 rounded-xl border p-3"
        style={{ borderColor: 'var(--sw-border)', backgroundColor: 'var(--sw-surface-elevated)' }}
      >
        <div
          className="mb-1 flex items-center gap-1.5 text-xs font-medium"
          style={{ color: 'var(--sw-accent)' }}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Next Recommended Step
        </div>
        {recommended ? (
          <div>
            <p className="text-sm font-medium">{recommended.title}</p>
            {recommended.instructions && (
              <p className="mt-1 whitespace-pre-line text-xs" style={{ color: 'var(--sw-muted)' }}>
                {recommended.instructions}
              </p>
            )}
            <button
              type="button"
              onClick={() => void updateTaskStatus(recommended.id, 'Completed')}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--sw-accent)' }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Mark Done
            </button>
          </div>
        ) : (
          <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            No pending tasks. Take a breath or add one small step.
          </p>
        )}
      </div>

      <div
        className="flex items-center justify-between text-xs"
        style={{ color: 'var(--sw-muted)' }}
      >
        <span className="inline-flex items-center gap-1">
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          {nextReminder ? nextReminder.title : 'No upcoming reminder'}
        </span>
        <span>
          {completedCount}/{activeCount} done
        </span>
      </div>
    </section>
  );
}
