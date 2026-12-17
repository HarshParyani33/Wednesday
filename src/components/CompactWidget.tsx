import { useState, type FormEvent } from 'react';
import { Bell, CheckSquare, Maximize2, Pin, Plus, Square } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import { PaceLogo } from './PaceLogo';

export function CompactWidget() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const reminders = useStepwiseStore((s) => s.reminders);
  const widgetAlwaysOnTop = useStepwiseStore((s) => s.widgetAlwaysOnTop);
  const toggleWidgetCompact = useStepwiseStore((s) => s.toggleWidgetCompact);
  const toggleWidgetAlwaysOnTop = useStepwiseStore((s) => s.toggleWidgetAlwaysOnTop);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const addTask = useStepwiseStore((s) => s.addTask);

  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter(
    (t) =>
      t.status !== 'Archived' &&
      (t.plannedDate?.slice(0, 10) === todayKey ||
        t.plannedDate === null ||
        t.status === 'InProgress'),
  );
  const completedCount = todayTasks.filter((t) => t.status === 'Completed').length;
  const totalCount = todayTasks.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const nextReminder = reminders.find((r) => r.status === 'Scheduled');

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await addTask({
      title: quickTitle.trim(),
      priority: 'Medium',
      status: 'Planned',
      scheduleBucket: 'MustDo',
      plannedDate: todayKey,
      energyRequirement: 'Medium',
    });
    setQuickTitle('');
    setQuickOpen(false);
  };

  return (
    <section
      aria-label="PACE Compact Widget"
      className="flex h-full w-full flex-col justify-between rounded-xl p-3.5 shadow-xl"
      style={{ backgroundColor: 'var(--sw-surface)', color: 'var(--sw-text)' }}
    >
      {/* Draggable Header */}
      <div>
        <div data-tauri-drag-region className="mb-2 flex items-center justify-between gap-2">
          <div data-tauri-drag-region className="flex min-w-0 items-center gap-1.5">
            <PaceLogo variant="symbol" className="h-4 w-4 shrink-0" decorative />
            <p
              data-tauri-drag-region
              className="text-[11px] font-medium uppercase tracking-wider"
              style={{ color: 'var(--sw-accent)' }}
            >
              {todayLabel}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void toggleWidgetAlwaysOnTop()}
              aria-label={widgetAlwaysOnTop ? 'Unpin widget from top' : 'Pin widget on top'}
              title={widgetAlwaysOnTop ? 'Pinned on top' : 'Not pinned'}
              className="rounded-md p-1 transition-opacity hover:opacity-80"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                color: widgetAlwaysOnTop ? 'var(--sw-accent)' : 'var(--sw-muted)',
              }}
            >
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggleWidgetCompact}
              aria-label="Expand to full dashboard"
              title="Expand"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-opacity hover:opacity-80"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
            >
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
              Expand
            </button>
          </div>
        </div>

        {/* Mini Progress Bar */}
        <div className="mb-2.5 flex items-center gap-2">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${pct}%`, backgroundColor: 'var(--sw-accent)' }}
            />
          </div>
          <span className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
            {completedCount}/{totalCount}
          </span>
        </div>

        {/* Compact Scrollable Task Checklist */}
        <ul className="max-h-40 space-y-1 overflow-y-auto pr-1">
          {todayTasks.length === 0 ? (
            <li className="py-3 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
              No tasks for today. Add one small step below.
            </li>
          ) : (
            todayTasks.map((task) => {
              const isDone = task.status === 'Completed';
              return (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => void updateTaskStatus(task.id, isDone ? 'Planned' : 'Completed')}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-white/5"
                  >
                    {isDone ? (
                      <CheckSquare
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--sw-accent)' }}
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--sw-muted)' }}
                        aria-hidden="true"
                      />
                    )}
                    <span className={`truncate ${isDone ? 'line-through opacity-50' : ''}`}>
                      {task.title}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>

      {/* Quick Add & Upcoming Reminder Footer */}
      <div className="mt-2 space-y-2 border-t pt-2" style={{ borderColor: 'var(--sw-border)' }}>
        {quickOpen ? (
          <form onSubmit={(e) => void handleQuickAdd(e)} className="flex gap-1.5">
            <input
              type="text"
              autoFocus
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="New task..."
              aria-label="Quick add task title"
              className="min-w-0 flex-1 rounded-md px-2 py-1 text-xs"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                color: 'var(--sw-text)',
              }}
            />
            <button
              type="submit"
              className="rounded-md px-2.5 py-1 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--sw-accent)' }}
            >
              Add
            </button>
          </form>
        ) : (
          <div
            className="flex items-center justify-between gap-2 text-[11px]"
            style={{ color: 'var(--sw-muted)' }}
          >
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: 'var(--sw-accent)' }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Quick add
            </button>
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              <Bell className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {nextReminder ? nextReminder.title : 'No upcoming reminder'}
              </span>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
