import { useMemo, useState } from 'react';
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

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTaskCalendarDate(task: Task): string | null {
  if (task.plannedDate) {
    return task.plannedDate.slice(0, 10);
  }
  if (task.status === 'Completed' && task.completedAt) {
    const parsed = new Date(task.completedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalDateKey(parsed);
    }
  }
  return null;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function HomeDashboard() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const openTaskInPanel = useStepwiseStore((s) => s.openTaskInPanel);
  const setActiveSection = useStepwiseStore((s) => s.setActiveSection);
  const getRecommendedTask = useStepwiseStore((s) => s.getRecommendedTask);
  const getPendingSuggestions = useStepwiseStore((s) => s.getPendingSuggestions);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (task.status === 'Archived') continue;
      const dateKey = getTaskCalendarDate(task);
      if (!dateKey) continue;
      const bucket = map.get(dateKey) ?? [];
      bucket.push(task);
      map.set(dateKey, bucket);
    }
    return map;
  }, [tasks]);

  const unscheduledCount = useMemo(
    () => tasks.filter((t) => t.status !== 'Archived' && !getTaskCalendarDate(t)).length,
    [tasks],
  );

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: ({ dateKey: string; day: number } | null)[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = toLocalDateKey(new Date(year, month, day));
      cells.push({ dateKey, day });
    }
    return cells;
  }, [viewMonth]);

  const selectedTasks = useMemo(
    () => tasksByDate.get(selectedDate) ?? [],
    [tasksByDate, selectedDate],
  );
  const completedForDay = useMemo(
    () => selectedTasks.filter((t) => t.status === 'Completed'),
    [selectedTasks],
  );
  const remainingForDay = useMemo(
    () => selectedTasks.filter((t) => t.status !== 'Completed'),
    [selectedTasks],
  );

  const recommended = getRecommendedTask();
  const pendingSuggestions = getPendingSuggestions();
  const totalCompleted = tasks.filter((t) => t.status === 'Completed').length;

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

  return (
    <div className="space-y-5">
      {/* 1. Welcoming Date-Based Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p
            className="text-xs font-medium uppercase tracking-wider"
            style={{ color: 'var(--sw-accent)' }}
          >
            {headerDateLabel}
          </p>
          <h2 className="mt-0.5 text-xl font-semibold tracking-tight">One step at a time</h2>
        </div>
        <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--sw-muted)' }}>
          <span>
            <strong style={{ color: 'var(--sw-text)' }}>{totalCompleted}</strong> completed
          </span>
          {unscheduledCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveSection('tasks')}
              className="underline-offset-2 hover:underline"
            >
              {unscheduledCount} unscheduled
            </button>
          )}
        </div>
      </header>

      {/* 2. Calendar-Style Daily Progress Tracker */}
      <section
        aria-label="Daily progress calendar"
        className="rounded-xl p-4"
        style={{ backgroundColor: 'var(--sw-surface)' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{monthLabel}</h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="rounded-lg p-1.5 hover:opacity-80"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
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
              className="rounded-lg px-2.5 py-1 text-xs font-medium hover:opacity-80"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="rounded-lg p-1.5 hover:opacity-80"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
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
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-14" />;
            }
            const dayTasks = tasksByDate.get(cell.dateKey) ?? [];
            const total = dayTasks.length;
            const done = dayTasks.filter((t) => t.status === 'Completed').length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const isSelected = cell.dateKey === selectedDate;
            const isToday = cell.dateKey === todayKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => setSelectedDate(cell.dateKey)}
                aria-label={`${cell.dateKey}, ${done} of ${total} completed`}
                aria-pressed={isSelected}
                className="flex h-14 flex-col justify-between rounded-lg p-2 text-left transition-colors"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--sw-surface-elevated)'
                    : total > 0 && done === total
                      ? 'rgba(95, 141, 107, 0.14)'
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
                  {total > 0 && (
                    <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                      {done}/{total}
                    </span>
                  )}
                </div>

                {total > 0 ? (
                  <div
                    className="h-1 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--sw-border)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(pct, done === 0 ? 12 : pct)}%`,
                        backgroundColor: done === 0 ? 'var(--sw-muted)' : 'var(--sw-accent)',
                        opacity: done === 0 ? 0.45 : 1,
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

      {/* 3. Selected Day's Task Summary */}
      <section
        aria-label={`Tasks for ${selectedLabel}`}
        className="rounded-xl p-4"
        style={{ backgroundColor: 'var(--sw-surface)' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{selectedLabel}</h3>
          <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            {completedForDay.length} completed · {remainingForDay.length} remaining
          </span>
        </div>

        {selectedTasks.length === 0 ? (
          <div className="py-4 text-center">
            <p className="text-sm" style={{ color: 'var(--sw-muted)' }}>
              Nothing planned for {selectedLabel.toLowerCase()} yet.
            </p>
            <button
              type="button"
              onClick={() => setActiveSection('tasks')}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--sw-accent)' }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add one small task
            </button>
          </div>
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
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition-colors"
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
                Completed ({completedForDay.length})
              </p>
              {completedForDay.length === 0 ? (
                <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
                  No tasks completed yet — pick one small step.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {completedForDay.map((task) => (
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
                        className="truncate text-left text-xs line-through opacity-70 hover:underline"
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

      {/* 4. Recommended Next Step & Compact Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <div
          className="rounded-xl p-4 md:col-span-2"
          style={{ backgroundColor: 'var(--sw-surface)' }}
        >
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
                className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--sw-accent)' }}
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

        <div
          className="flex flex-col justify-between rounded-xl p-4 text-xs"
          style={{ backgroundColor: 'var(--sw-surface)' }}
        >
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--sw-muted)' }}>Total Tasks</span>
            <span className="font-semibold">{tasks.length}</span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--sw-muted)' }}>Completed</span>
            <span className="font-semibold">{totalCompleted}</span>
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
