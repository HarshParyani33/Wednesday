import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import { PaceLogo } from './PaceLogo';
import type {
  EnergyLevel,
  RecurrenceRule,
  Reminder,
  ScheduleBucket,
  Task,
} from '../types/stepwise';
import { toLocalDateKey } from './HomeDashboard';

const BUCKETS: { key: ScheduleBucket; label: string; hint: string; badge: string }[] = [
  {
    key: 'MustDo',
    label: 'Must Do',
    hint: 'Core commitments & highest-priority steps',
    badge: 'Core',
  },
  {
    key: 'WouldLikeToDo',
    label: 'Would Like To Do',
    hint: 'Meaningful progress if time permits',
    badge: 'Focus',
  },
  {
    key: 'IfIHaveEnergy',
    label: 'If I Have Energy',
    hint: 'Optional, low-pressure activities',
    badge: 'Light',
  },
];

type RecurrenceChoice = 'OneTime' | RecurrenceRule;

function defaultReminderDateTime(): { date: string; time: string } {
  const target = new Date(Date.now() + 15 * 60 * 1000);
  const date = toLocalDateKey(target);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return { date, time: `${hh}:${mm}` };
}

function isoToLocalDateAndTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return defaultReminderDateTime();
  return {
    date: toLocalDateKey(d),
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

const RECURRENCE_HELP: Record<RecurrenceChoice, string> = {
  OneTime: 'Fires once at the selected local date and time.',
  hourly: 'Repeats every 1 hour after each delivery.',
  daily: 'Repeats every 24 hours at the scheduled time.',
  weekly: 'Repeats every 7 days on the same weekday and time.',
};

export function SchedulerPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const reminders = useStepwiseStore((s) => s.reminders);
  const availableMinutes = useStepwiseStore((s) => s.availableMinutes);
  const currentEnergy = useStepwiseStore((s) => s.currentEnergy);
  const setAvailableMinutes = useStepwiseStore((s) => s.setAvailableMinutes);
  const setCurrentEnergy = useStepwiseStore((s) => s.setCurrentEnergy);
  const updateTaskBucket = useStepwiseStore((s) => s.updateTaskBucket);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const openTaskInPanel = useStepwiseStore((s) => s.openTaskInPanel);
  const setActiveSection = useStepwiseStore((s) => s.setActiveSection);
  const getRecommendedTask = useStepwiseStore((s) => s.getRecommendedTask);
  const createReminder = useStepwiseStore((s) => s.createReminder);
  const updateReminder = useStepwiseStore((s) => s.updateReminder);
  const snoozeReminder = useStepwiseStore((s) => s.snoozeReminder);
  const cancelReminder = useStepwiseStore((s) => s.cancelReminder);
  const reconcileReminders = useStepwiseStore((s) => s.reconcileReminders);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [dateScope, setDateScope] = useState<'today' | 'all'>('today');

  const initDt = useMemo(() => defaultReminderDateTime(), []);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [remTitle, setRemTitle] = useState('');
  const [remTaskId, setRemTaskId] = useState<string>('');
  const [remDate, setRemDate] = useState(initDt.date);
  const [remTime, setRemTime] = useState(initDt.time);
  const [remChoice, setRemChoice] = useState<RecurrenceChoice>('OneTime');
  const [remSaving, setRemSaving] = useState(false);
  const [remError, setRemError] = useState<string | null>(null);
  const [remStatus, setRemStatus] = useState<string | null>(null);

  const activeTasks = useMemo(() => tasks.filter((t) => t.status !== 'Archived'), [tasks]);
  const scopedTasks = useMemo(() => {
    if (dateScope === 'all') return activeTasks;
    return activeTasks.filter(
      (t) =>
        t.plannedDate?.slice(0, 10) === todayKey ||
        t.plannedDate === null ||
        t.status === 'InProgress',
    );
  }, [activeTasks, dateScope, todayKey]);

  const bucketedTasks = useMemo(
    () => scopedTasks.filter((t) => t.scheduleBucket !== null),
    [scopedTasks],
  );
  const completedBucketedCount = bucketedTasks.filter((t) => t.status === 'Completed').length;
  const completionPct =
    bucketedTasks.length > 0
      ? Math.round((completedBucketedCount / bucketedTasks.length) * 100)
      : 0;

  const openTasks = useMemo(
    () => activeTasks.filter((t) => t.status !== 'Completed'),
    [activeTasks],
  );
  const recommended = getRecommendedTask();
  const taskTitleById = useMemo(() => new Map(tasks.map((t) => [t.id, t.title])), [tasks]);

  const nowMs = Date.now();
  const failedReminders = reminders.filter((r) => r.deliveryState === 'Failed');
  const overdueReminders = reminders.filter(
    (r) =>
      (r.status === 'Scheduled' || r.status === 'Snoozed') &&
      Date.parse(r.triggerAt) <= nowMs &&
      r.deliveryState !== 'Failed',
  );
  const upcomingReminders = reminders.filter(
    (r) =>
      (r.status === 'Scheduled' || r.status === 'Snoozed') &&
      Date.parse(r.triggerAt) > nowMs &&
      r.deliveryState !== 'Failed',
  );
  const historyReminders = reminders.filter(
    (r) => r.status === 'Fired' || r.status === 'Cancelled',
  );

  const todayHeaderLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const resetReminderForm = () => {
    const next = defaultReminderDateTime();
    setEditingReminderId(null);
    setRemTitle('');
    setRemTaskId('');
    setRemDate(next.date);
    setRemTime(next.time);
    setRemChoice('OneTime');
  };

  const beginEditReminder = (rem: Reminder) => {
    const { date, time } = isoToLocalDateAndTime(rem.triggerAt);
    setEditingReminderId(rem.id);
    setRemTitle(rem.title);
    setRemTaskId(rem.taskId ?? '');
    setRemDate(date);
    setRemTime(time);
    setRemChoice(
      rem.kind === 'Recurring' &&
        (rem.recurrenceRule === 'hourly' ||
          rem.recurrenceRule === 'daily' ||
          rem.recurrenceRule === 'weekly')
        ? rem.recurrenceRule
        : 'OneTime',
    );
    setRemError(null);
    setRemStatus(null);
  };

  const handleSaveReminder = async (e: FormEvent) => {
    e.preventDefault();
    if (remSaving) return;
    setRemError(null);
    setRemStatus(null);

    if (!remTitle.trim()) {
      setRemError('Please enter a reminder message.');
      return;
    }
    if (!remDate || !remTime) {
      setRemError('Please choose both a local date and time.');
      return;
    }
    const localDateObj = new Date(`${remDate}T${remTime}:00`);
    if (Number.isNaN(localDateObj.getTime())) {
      setRemError('The selected date or time is invalid.');
      return;
    }

    const triggerAt = localDateObj.toISOString();
    const isRecurring = remChoice !== 'OneTime';
    const payload = {
      taskId: remTaskId || null,
      title: remTitle.trim(),
      kind: (isRecurring ? 'Recurring' : 'OneTime') as 'Recurring' | 'OneTime',
      triggerAt,
      recurrenceRule: isRecurring ? remChoice : null,
    };

    setRemSaving(true);
    try {
      if (editingReminderId) {
        await updateReminder(editingReminderId, payload);
        setRemStatus('Reminder updated in SQLite and Windows Task Scheduler.');
      } else {
        await createReminder(payload);
        setRemStatus('Reminder scheduled in SQLite and Windows Task Scheduler.');
      }
      resetReminderForm();
    } catch (err) {
      setRemError(err instanceof Error ? err.message : String(err));
    } finally {
      setRemSaving(false);
    }
  };

  const handleReconcile = async () => {
    setRemError(null);
    setRemStatus(null);
    try {
      const report = await reconcileReminders();
      if (report.failures.length > 0) {
        setRemError(
          `Sync completed with ${report.failures.length} failure(s): ${report.failures.join('; ')}`,
        );
      } else {
        setRemStatus(`Scheduler synced (${report.synced} active, ${report.cancelled} cleaned up).`);
      }
    } catch (err) {
      setRemError(err instanceof Error ? err.message : String(err));
    }
  };

  const renderTaskRow = (t: Task) => {
    const isDone = t.status === 'Completed';
    return (
      <div
        key={t.id}
        className="rounded-lg border p-2.5 text-xs transition-colors"
        style={{
          backgroundColor: 'var(--sw-surface-elevated)',
          borderColor: 'var(--sw-border)',
        }}
      >
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => void updateTaskStatus(t.id, isDone ? 'Planned' : 'Completed')}
            aria-label={isDone ? `Reopen ${t.title}` : `Complete ${t.title}`}
            className="mt-0.5 shrink-0"
            style={{ color: isDone ? 'var(--sw-accent)' : 'var(--sw-muted)' }}
          >
            {isDone ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => openTaskInPanel(t.id)}
            className={`min-w-0 flex-1 text-left font-medium hover:underline ${
              isDone ? 'line-through opacity-60' : ''
            }`}
          >
            {t.title}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-2" style={{ color: 'var(--sw-muted)' }}>
            <span>{t.priority}</span>
            {t.estimatedMinutes && (
              <span className="inline-flex items-center gap-0.5">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {t.estimatedMinutes}m
              </span>
            )}
          </div>
          <select
            aria-label={`Move ${t.title} to bucket`}
            value={t.scheduleBucket ?? ''}
            onChange={(e) =>
              void updateTaskBucket(t.id, (e.target.value || null) as ScheduleBucket | null)
            }
            className="pace-input px-1.5 py-0.5 text-[11px]"
          >
            <option value="MustDo">Must Do</option>
            <option value="WouldLikeToDo">Would Like</option>
            <option value="IfIHaveEnergy">If Energy</option>
          </select>
        </div>
      </div>
    );
  };

  const renderReminderCard = (rem: Reminder, isHistory = false) => {
    const linkedTitle = rem.taskId ? taskTitleById.get(rem.taskId) : undefined;
    return (
      <div
        key={rem.id}
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
        style={{
          borderColor: 'var(--sw-border)',
          backgroundColor: 'var(--sw-surface-elevated)',
        }}
      >
        <div className="min-w-0 flex-1">
          <p
            className={`font-medium ${rem.status === 'Cancelled' ? 'line-through opacity-60' : ''}`}
          >
            {rem.title}
          </p>
          <div
            className="mt-0.5 flex flex-wrap items-center gap-2"
            style={{ color: 'var(--sw-muted)' }}
          >
            <span>
              {rem.kind}
              {rem.recurrenceRule ? ` (${rem.recurrenceRule})` : ''}
            </span>
            <span>·</span>
            <span>{new Date(rem.triggerAt).toLocaleString()}</span>
            <span>·</span>
            <span>{rem.status}</span>
            {rem.syncState && rem.syncState !== 'Synced' && <span>· Sync: {rem.syncState}</span>}
            {linkedTitle && rem.taskId && (
              <>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => openTaskInPanel(rem.taskId as string)}
                  className="underline-offset-2 hover:underline"
                  style={{ color: 'var(--sw-accent)' }}
                >
                  Task: {linkedTitle}
                </button>
              </>
            )}
          </div>
          {(rem.lastSyncError || rem.lastDeliveryError) && (
            <p className="mt-0.5 text-red-400">{rem.lastSyncError ?? rem.lastDeliveryError}</p>
          )}
        </div>
        {!isHistory && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => beginEditReminder(rem)}
              aria-label={`Edit reminder ${rem.title}`}
              className="pace-btn-secondary p-1"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void snoozeReminder(rem.id, 15)}
              className="pace-btn-secondary px-2 py-1"
            >
              +15m
            </button>
            <button
              type="button"
              onClick={() => void cancelReminder(rem.id)}
              className="pace-btn-secondary px-2 py-1"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Phase 2A: Page Header */}
      <header className="pace-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p
              className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider"
              style={{ color: 'var(--sw-accent)' }}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {todayHeaderLabel} · {dateScope === 'today' ? 'Today Focus' : 'All Scheduled'}
            </p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-tight">Your Schedule</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--sw-muted)' }}>
              Make space for what matters. Plan around your time and energy.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setDateScope('today')}
                className={
                  dateScope === 'today'
                    ? 'pace-btn-primary px-2.5 py-1 text-xs font-medium'
                    : 'pace-btn-secondary px-2.5 py-1 text-xs'
                }
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDateScope('all')}
                className={
                  dateScope === 'all'
                    ? 'pace-btn-primary px-2.5 py-1 text-xs font-medium'
                    : 'pace-btn-secondary px-2.5 py-1 text-xs'
                }
              >
                All Open
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--sw-muted)' }}>
              <span>
                {completedBucketedCount}/{bucketedTasks.length} scheduled done
              </span>
              <div
                className="h-1.5 w-20 overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${completionPct}%`, backgroundColor: 'var(--sw-accent)' }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Phase 2C: Planning Controls */}
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3"
          style={{ borderColor: 'var(--sw-border)' }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs" style={{ color: 'var(--sw-muted)' }}>
              Estimated focus time:
              <select
                aria-label="Estimated focus time"
                value={availableMinutes}
                onChange={(e) => setAvailableMinutes(Number(e.target.value))}
                className="pace-input ml-1.5 px-2.5 py-1 text-xs"
              >
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={60}>1 hour</option>
                <option value={120}>2 hours</option>
              </select>
            </label>
            <label className="text-xs" style={{ color: 'var(--sw-muted)' }}>
              Current energy:
              <select
                aria-label="Current energy"
                value={currentEnergy}
                onChange={(e) => setCurrentEnergy(e.target.value as EnergyLevel)}
                className="pace-input ml-1.5 px-2.5 py-1 text-xs"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </label>
          </div>

          {recommended && (
            <div className="flex items-center gap-2 text-xs">
              <Sparkles
                className="h-3.5 w-3.5"
                style={{ color: 'var(--sw-accent)' }}
                aria-hidden="true"
              />
              <span style={{ color: 'var(--sw-muted)' }}>Best fit:</span>
              <button
                type="button"
                onClick={() => openTaskInPanel(recommended.id)}
                className="font-medium hover:underline"
              >
                {recommended.title}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Phase 2B: Three Planning Categories */}
      <div className="grid gap-3 md:grid-cols-3">
        {BUCKETS.map((bucket) => {
          const bucketList = scopedTasks.filter((t) => t.scheduleBucket === bucket.key);
          const doneCount = bucketList.filter((t) => t.status === 'Completed').length;

          return (
            <section key={bucket.key} aria-label={bucket.label} className="pace-card p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{bucket.label}</h3>
                <span
                  className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: 'var(--sw-surface-elevated)',
                    color: 'var(--sw-accent)',
                  }}
                >
                  {bucket.badge} · {doneCount}/{bucketList.length}
                </span>
              </div>
              <p className="mb-3 mt-0.5 text-xs" style={{ color: 'var(--sw-muted)' }}>
                {bucket.hint}
              </p>

              {bucketList.length === 0 ? (
                <div
                  className="rounded-lg border border-dashed p-3 text-center text-xs"
                  style={{ borderColor: 'var(--sw-border)', color: 'var(--sw-muted)' }}
                >
                  <PaceLogo
                    variant="symbol"
                    className="mx-auto mb-1.5 h-5 w-5 opacity-75"
                    decorative
                  />
                  <PaceLogo
                    variant="symbol"
                    className="mx-auto mb-1.5 h-5 w-5 opacity-75"
                    decorative
                  />
                  <p>No tasks in {bucket.label} yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveSection('tasks')}
                    className="pace-btn-secondary mt-2 inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    Add a task
                  </button>
                </div>
              ) : (
                <div className="space-y-2">{bucketList.map(renderTaskRow)}</div>
              )}
            </section>
          );
        })}
      </div>

      {/* Phase 3: Dedicated Reminders Workspace */}
      <section aria-label="Reminders dashboard" className="pace-card space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4" style={{ color: 'var(--sw-accent)' }} aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold">Reminders & Independent Notifications</h2>
              <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                Scheduled in SQLite and Windows Task Scheduler so reminders fire even when PACE is
                closed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleReconcile()}
            className="pace-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Sync Scheduler
          </button>
        </div>

        {/* Clean Responsive Creation / Edit Form */}
        <form
          onSubmit={(e) => void handleSaveReminder(e)}
          className="rounded-lg border p-3.5"
          style={{
            borderColor: editingReminderId ? 'var(--sw-accent)' : 'var(--sw-border)',
            backgroundColor: 'var(--sw-surface-elevated)',
          }}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-semibold">
              {editingReminderId ? 'Edit Reminder' : 'New Reminder'}
            </h3>
            {editingReminderId && (
              <button
                type="button"
                onClick={resetReminderForm}
                className="text-xs underline-offset-2 hover:underline"
                style={{ color: 'var(--sw-muted)' }}
              >
                Cancel edit
              </button>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="text-xs sm:col-span-2" style={{ color: 'var(--sw-muted)' }}>
              Reminder message
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="e.g., Review DSA notes or take a stretch break"
                aria-label="Reminder message"
                className="pace-input mt-1 w-full px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="text-xs" style={{ color: 'var(--sw-muted)' }}>
              Linked task (optional)
              <select
                value={remTaskId}
                onChange={(e) => setRemTaskId(e.target.value)}
                aria-label="Link reminder to task"
                className="pace-input mt-1 w-full px-2.5 py-1.5 text-xs"
              >
                <option value="">No linked task</option>
                {openTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                Local date
                <input
                  type="date"
                  value={remDate}
                  onChange={(e) => setRemDate(e.target.value)}
                  aria-label="Reminder local date"
                  className="pace-input mt-1 w-full px-2 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                Local time
                <input
                  type="time"
                  value={remTime}
                  onChange={(e) => setRemTime(e.target.value)}
                  aria-label="Reminder local time"
                  className="pace-input mt-1 w-full px-2 py-1.5 text-xs"
                />
              </label>
            </div>

            <label className="text-xs sm:col-span-2" style={{ color: 'var(--sw-muted)' }}>
              Recurrence
              <select
                value={remChoice}
                onChange={(e) => setRemChoice(e.target.value as RecurrenceChoice)}
                aria-label="Reminder recurrence"
                className="pace-input mt-1 w-full px-2.5 py-1.5 text-xs"
              >
                <option value="OneTime">One-time</option>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
              <span className="mt-1 block text-[11px]">{RECURRENCE_HELP[remChoice]}</span>
            </label>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={remSaving}
              className="pace-btn-primary px-3.5 py-1.5 text-xs font-medium disabled:opacity-60"
            >
              {remSaving ? 'Saving...' : editingReminderId ? 'Save Reminder' : 'Schedule Reminder'}
            </button>
          </div>
        </form>

        {remStatus && (
          <p className="text-xs" role="status" style={{ color: 'var(--sw-accent)' }}>
            {remStatus}
          </p>
        )}
        {remError && (
          <p className="text-xs text-red-400" role="alert">
            {remError}
          </p>
        )}

        {failedReminders.length > 0 && (
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1 text-xs font-medium text-red-400">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Failed Delivery ({failedReminders.length})
            </p>
            {failedReminders.map((rem) => renderReminderCard(rem))}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium" style={{ color: 'var(--sw-muted)' }}>
              Upcoming ({upcomingReminders.length})
            </p>
            {upcomingReminders.length === 0 ? (
              <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
                No upcoming reminders. Use the form above to schedule a gentle check-in.
              </p>
            ) : (
              upcomingReminders.map((rem) => renderReminderCard(rem))
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium" style={{ color: 'var(--sw-warning)' }}>
              Overdue ({overdueReminders.length})
            </p>
            {overdueReminders.length === 0 ? (
              <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
                No overdue reminders — you are up to date.
              </p>
            ) : (
              overdueReminders.map((rem) => renderReminderCard(rem))
            )}
          </div>
        </div>

        <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--sw-border)' }}>
          <p className="text-xs font-medium" style={{ color: 'var(--sw-muted)' }}>
            Completed & Cancelled History ({historyReminders.length})
          </p>
          {historyReminders.length === 0 ? (
            <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
              Delivered and cancelled reminders will appear here for reference.
            </p>
          ) : (
            <div className="space-y-1.5">
              {historyReminders.slice(0, 6).map((rem) => renderReminderCard(rem, true))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
