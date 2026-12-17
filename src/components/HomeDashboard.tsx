import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import type { Task } from '../types/stepwise';

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPlannedDateKey(task: Task): string | null {
  return task.plannedDate ? task.plannedDate.slice(0, 10) : null;
}

export function getCompletedLocalDateKey(task: Task): string | null {
  if (task.status !== 'Completed' || !task.completedAt) return null;
  const parsed = new Date(task.completedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return toLocalDateKey(parsed);
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function HomeDashboard() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const addTask = useStepwiseStore((s) => s.addTask);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const openTaskInPanel = useStepwiseStore((s) => s.openTaskInPanel);
  const setActiveSection = useStepwiseStore((s) => s.setActiveSection);
  const getRecommendedTask = useStepwiseStore((s) => s.getRecommendedTask);
  const getPendingSuggestions = useStepwiseStore((s) => s.getPendingSuggestions);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Separate maps so planned date and actual completion date are never conflated.
  const { plannedByDate, completedByDate, unscheduledTasks } = useMemo(() => {
    const planned = new Map<string, Task[]>();
    const completed = new Map<string, Task[]>();
    const unscheduled: Task[] = [];

    for (const task of tasks) {
      if (task.status === 'Archived') continue;
      const pKey = getPlannedDateKey(task);
      if (pKey) {
        const list = planned.get(pKey) ?? [];
        list.push(task);
        planned.set(pKey, list);
      } else if (task.status !== 'Completed') {
        unscheduled.push(task);
      }

      const cKey = getCompletedLocalDateKey(task);
      if (cKey) {
        const list = completed.get(cKey) ?? [];
        list.push(task);
        completed.set(cKey, list);
      }
    }
    return { plannedByDate: planned, completedByDate: completed, unscheduledTasks: unscheduled };
  }, [tasks]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: ({ dateKey: string; day: number } | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = toLocalDateKey(new Date(year, month, day));
      cells.push({ dateKey, day });
    }
    return cells;
  }, [viewMonth]);

  const plannedForDay = useMemo(
    () => plannedByDate.get(selectedDate) ?? [],
    [plannedByDate, selectedDate],
  );
  const completedOnDay = useMemo(
    () => completedByDate.get(selectedDate) ?? [],
    [completedByDate, selectedDate],
  );
  const remainingForDay = useMemo(
    () => plannedForDay.filter((t) => t.status !== 'Completed'),
    [plannedForDay],
  );

  const recommended = getRecommendedTask();
  const pendingSuggestions = getPendingSuggestions();
  const todayCompletedCount = (completedByDate.get(todayKey) ?? []).length;
  const todayPlannedCount = (plannedByDate.get(todayKey) ?? []).length;

  const headerDateLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const monthLabel = viewMonth.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const selectedLabel =
    selectedDate === todayKey
      ? 'Today'
      : new Date(`${selectedDate}T00:00:00`).toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    if (!quickTitle.trim()) return;
    try {
      await addTask({
        title: quickTitle.trim(),
        priority: 'Medium',
        status: 'Planned',
        scheduleBucket: 'MustDo',
        plannedDate: selectedDate,
        energyRequirement: 'Medium',
      });
      setQuickTitle('');
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p
            className="text-xs font-medium uppercase tracking-wider"
            style={{ color: 'var(--sw-accent)' }}
          >
            {headerDateLabel}
          </p>
          <h2 className="mt-0.5 text-xl font-semibold tracking-tight">Progress at your own pace</h2>
        </div>
        <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--sw-muted)' }}>
          <span>
            Today: <strong style={{ color: 'var(--sw-text)' }}>{todayCompletedCount}</strong> done
            {todayPlannedCount > 0 ? ` / ${todayPlannedCount} planned` : ''}
          </span>
          {unscheduledTasks.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveSection('tasks')}
              className="underline-offset-2 hover:underline"
            >
              {unscheduledTasks.length} unscheduled
            </button>
          )}
        </div>
      </header>

      {/* Calendar-Style Daily Progress Tracker */}
      <section aria-label="Daily progress calendar" className="pace-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{monthLabel}</h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="pace-btn-secondary p-1.5"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDate(todayKey);
              }}
              className="pace-btn-secondary px-2.5 py-1 text-xs font-medium"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="pace-btn-secondary p-1.5"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium"
          style={{ color: 'var(--sw-muted)' }}
        >
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="pb-1">
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="h-14" />;
            const plannedList = plannedByDate.get(cell.dateKey) ?? [];
            const completedList = completedByDate.get(cell.dateKey) ?? [];
            const plannedCount = plannedList.length;
            const plannedDone = plannedList.filter((t) => t.status === 'Completed').length;
            const completedCount = completedList.length;
            const pct =
              plannedCount > 0
                ? Math.round((plannedDone / plannedCount) * 100)
                : completedCount > 0
                  ? 100
                  : 0;
            const isSelected = cell.dateKey === selectedDate;
            const isToday = cell.dateKey === todayKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => setSelectedDate(cell.dateKey)}
                aria-label={`${cell.dateKey}, ${completedCount} completed, ${plannedCount} planned`}
                aria-pressed={isSelected}
                className="flex h-14 flex-col justify-between rounded-lg p-2 text-left transition-colors"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--sw-surface-elevated)'
                    : plannedCount > 0 && plannedDone === plannedCount
                      ? 'var(--sw-accent-soft)'
                      : 'transparent',
                  boxShadow: isSelected
                    ? 'inset 0 0 0 1.5px var(--sw-accent)'
                    : isToday
                      ? 'inset 0 0 0 1px var(--sw-border)'
                      : 'none',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-medium"
                    style={{ color: isToday ? 'var(--sw-accent)' : 'var(--sw-text)' }}
                  >
                    {cell.day}
                  </span>
                  {(plannedCount > 0 || completedCount > 0) && (
                    <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                      {plannedCount > 0 ? `${plannedDone}/${plannedCount}` : `${completedCount}✓`}
                    </span>
                  )}
                </div>

                {plannedCount > 0 || completedCount > 0 ? (
                  <div
                    className="h-1 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--sw-border)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(pct, plannedDone === 0 && completedCount === 0 ? 12 : pct)}%`,
                        backgroundColor:
                          plannedDone === 0 && completedCount === 0
                            ? 'var(--sw-muted)'
                            : 'var(--sw-accent)',
                        opacity: plannedDone === 0 && completedCount === 0 ? 0.45 : 1,
                      }}
                    />
                  </div>
                ) : (
                  <div className="h-1" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day's Task Summary & Quick Add */}
      <section aria-label={`Tasks for ${selectedLabel}`} className="pace-card space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{selectedLabel}</h3>
          <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            {completedOnDay.length} completed on {selectedLabel.toLowerCase()} ·{' '}
            {remainingForDay.length} remaining
          </span>
        </div>

        <form onSubmit={(e) => void handleQuickAdd(e)} className="flex gap-2">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={`Plan a small task for ${selectedLabel.toLowerCase()}...`}
            aria-label="Quick plan task for selected date"
            className="pace-input flex-1 px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="pace-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Plan
          </button>
        </form>
        {quickError && (
          <p className="text-xs text-red-400" role="alert">
            {quickError}
          </p>
        )}

        {remainingForDay.length === 0 && completedOnDay.length === 0 ? (
          <p className="py-2 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
            Nothing planned or completed for {selectedLabel.toLowerCase()} yet. Add one small step
            above when ready.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium" style={{ color: 'var(--sw-muted)' }}>
                Remaining ({remainingForDay.length})
              </p>
              {remainingForDay.length === 0 ? (
                <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
                  All planned steps for {selectedLabel.toLowerCase()} are done.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {remainingForDay.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2"
                      style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void updateTaskStatus(task.id, 'Completed')}
                          aria-label={`Complete ${task.title}`}
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          <Circle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openTaskInPanel(task.id)}
                          className="truncate text-left text-xs font-medium hover:underline"
                        >
                          {task.title}
                        </button>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-2 text-[11px]"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        <span>{task.priority}</span>
                        {task.estimatedMinutes && (
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {task.estimatedMinutes}m
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-medium" style={{ color: 'var(--sw-muted)' }}>
                Completed ({completedOnDay.length})
              </p>
              {completedOnDay.length === 0 ? (
                <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
                  No tasks completed on {selectedLabel.toLowerCase()} yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {completedOnDay.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2"
                      style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                    >
                      <button
                        type="button"
                        onClick={() => void updateTaskStatus(task.id, 'Planned')}
                        aria-label={`Reopen ${task.title}`}
                        style={{ color: 'var(--sw-accent)' }}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openTaskInPanel(task.id)}
                        className="truncate text-left text-xs line-through opacity-75 hover:underline"
                      >
                        {task.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Recommended Next Step & Unscheduled Overview */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="pace-card p-4 md:col-span-2">
          <div
            className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider"
            style={{ color: 'var(--sw-accent)' }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Recommended Next Step
          </div>
          {recommended ? (
            <div className="mt-2 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">{recommended.title}</h3>
                {recommended.instructions && (
                  <p
                    className="mt-1 whitespace-pre-line text-xs"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    {recommended.instructions}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void updateTaskStatus(recommended.id, 'Completed')}
                className="pace-btn-primary shrink-0 px-3 py-1.5 text-xs font-medium"
              >
                Done
              </button>
            </div>
          ) : (
            <p className="mt-2 text-xs" style={{ color: 'var(--sw-muted)' }}>
              All caught up! Add a small task when you are ready.
            </p>
          )}
        </div>

        <div className="pace-card flex flex-col justify-between p-4 text-xs">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--sw-muted)' }}>Unscheduled</span>
            <button
              type="button"
              onClick={() => setActiveSection('tasks')}
              className="font-semibold hover:underline"
            >
              {unscheduledTasks.length}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--sw-muted)' }}>Total Tasks</span>
            <span className="font-semibold">{tasks.length}</span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--sw-muted)' }}>Backlog Suggestions</span>
            <button
              type="button"
              onClick={() => setActiveSection('backlog')}
              className="font-semibold hover:underline"
              style={{
                color: pendingSuggestions.length > 0 ? 'var(--sw-accent)' : 'var(--sw-text)',
              }}
            >
              {pendingSuggestions.length}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
