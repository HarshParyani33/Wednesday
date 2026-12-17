import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Bell, RefreshCw } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import type { EnergyLevel, RecurrenceRule, ScheduleBucket } from '../types/stepwise';

const BUCKETS: { key: ScheduleBucket; label: string; hint: string }[] = [
  { key: 'MustDo', label: 'Must Do', hint: 'Core commitments for today' },
  { key: 'WouldLikeToDo', label: 'Would Like To Do', hint: 'Meaningful progress if time permits' },
  { key: 'IfIHaveEnergy', label: 'If I Have Energy', hint: 'Low-pressure optional steps' },
];

type RecurrenceChoice = 'OneTime' | RecurrenceRule;

export function SchedulerPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const reminders = useStepwiseStore((s) => s.reminders);
  const availableMinutes = useStepwiseStore((s) => s.availableMinutes);
  const currentEnergy = useStepwiseStore((s) => s.currentEnergy);
  const setAvailableMinutes = useStepwiseStore((s) => s.setAvailableMinutes);
  const setCurrentEnergy = useStepwiseStore((s) => s.setCurrentEnergy);
  const updateTaskBucket = useStepwiseStore((s) => s.updateTaskBucket);
  const getRecommendedTask = useStepwiseStore((s) => s.getRecommendedTask);
  const createReminder = useStepwiseStore((s) => s.createReminder);
  const snoozeReminder = useStepwiseStore((s) => s.snoozeReminder);
  const cancelReminder = useStepwiseStore((s) => s.cancelReminder);
  const reconcileReminders = useStepwiseStore((s) => s.reconcileReminders);

  const [remTitle, setRemTitle] = useState('');
  const [remTaskId, setRemTaskId] = useState<string>('');
  const [remMinutes, setRemMinutes] = useState('15');
  const [remChoice, setRemChoice] = useState<RecurrenceChoice>('OneTime');
  const [remError, setRemError] = useState<string | null>(null);
  const [remStatus, setRemStatus] = useState<string | null>(null);

  const openTasks = tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Archived');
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

  const handleCreateReminder = async (e: FormEvent) => {
    e.preventDefault();
    setRemError(null);
    setRemStatus(null);
    if (!remTitle.trim()) {
      setRemError('Please enter a reminder message.');
      return;
    }
    const mins = Math.max(1, Number.parseInt(remMinutes, 10) || 15);
    const triggerAt = new Date(Date.now() + mins * 60 * 1000).toISOString();
    const isRecurring = remChoice !== 'OneTime';
    try {
      await createReminder({
        taskId: remTaskId || null,
        title: remTitle.trim(),
        kind: isRecurring ? 'Recurring' : 'OneTime',
        triggerAt,
        recurrenceRule: isRecurring ? remChoice : null,
      });
      setRemTitle('');
      setRemTaskId('');
      setRemStatus('Reminder scheduled in SQLite and Windows Task Scheduler.');
    } catch (err) {
      setRemError(err instanceof Error ? err.message : String(err));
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

  return (
    <div className="space-y-5">
      {/* Flexible Daily Planner */}
      <div className="pace-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-sm font-semibold">Flexible Daily Planner</h2>
          <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Plan by capacity and energy — no rigid hourly timetable.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Time:
            <select
              value={availableMinutes}
              onChange={(e) => setAvailableMinutes(Number(e.target.value))}
              className="pace-input ml-1.5 px-2 py-1 text-xs"
            >
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={60}>1 hour</option>
              <option value={120}>2 hours</option>
            </select>
          </label>
          <label className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Energy:
            <select
              value={currentEnergy}
              onChange={(e) => setCurrentEnergy(e.target.value as EnergyLevel)}
              className="pace-input ml-1.5 px-2 py-1 text-xs"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </label>
        </div>
      </div>

      {recommended && (
        <div
          className="pace-card p-3.5"
          style={{ backgroundColor: 'var(--sw-surface-elevated)', borderColor: 'var(--sw-accent)' }}
        >
          <p className="text-xs font-medium" style={{ color: 'var(--sw-accent)' }}>
            Best fit for {availableMinutes}m / {currentEnergy} energy:
          </p>
          <p className="mt-0.5 text-sm font-semibold">{recommended.title}</p>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        {BUCKETS.map((bucket) => {
          const bucketTasks = openTasks.filter((t) => t.scheduleBucket === bucket.key);
          return (
            <section key={bucket.key} aria-label={bucket.label} className="pace-card p-3.5">
              <h3 className="text-sm font-semibold">{bucket.label}</h3>
              <p className="mb-3 text-xs" style={{ color: 'var(--sw-muted)' }}>
                {bucket.hint}
              </p>
              <div className="space-y-2">
                {bucketTasks.length === 0 ? (
                  <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
                    No tasks assigned.
                  </p>
                ) : (
                  bucketTasks.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border p-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--sw-surface-elevated)',
                        borderColor: 'var(--sw-border)',
                      }}
                    >
                      <p className="font-medium">{t.title}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <span style={{ color: 'var(--sw-muted)' }}>{t.priority}</span>
                        <select
                          aria-label={`Move ${t.title} to bucket`}
                          value={t.scheduleBucket ?? ''}
                          onChange={(e) =>
                            void updateTaskBucket(
                              t.id,
                              (e.target.value || null) as ScheduleBucket | null,
                            )
                          }
                          className="pace-input px-1.5 py-0.5 text-xs"
                        >
                          <option value="MustDo">Must Do</option>
                          <option value="WouldLikeToDo">Would Like</option>
                          <option value="IfIHaveEnergy">If Energy</option>
                        </select>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Reminders & Task Scheduler Dashboard */}
      <section aria-label="Reminders dashboard" className="pace-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4" style={{ color: 'var(--sw-accent)' }} aria-hidden="true" />
            <h2 className="text-sm font-semibold">Reminders & Independent Notifications</h2>
          </div>
          <button
            type="button"
            onClick={() => void handleReconcile()}
            className="pace-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Sync Scheduler
          </button>
        </div>

        <form onSubmit={(e) => void handleCreateReminder(e)} className="grid gap-2 sm:grid-cols-4">
          <input
            type="text"
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="Reminder message..."
            aria-label="Reminder message"
            className="pace-input px-2.5 py-1.5 text-xs sm:col-span-2"
          />
          <select
            value={remTaskId}
            onChange={(e) => setRemTaskId(e.target.value)}
            aria-label="Link reminder to task"
            className="pace-input px-2 py-1.5 text-xs"
          >
            <option value="">No linked task</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <input
              type="number"
              min={1}
              max={10080}
              value={remMinutes}
              onChange={(e) => setRemMinutes(e.target.value)}
              aria-label="Minutes from now"
              className="pace-input w-16 px-2 py-1.5 text-xs"
            />
            <select
              value={remChoice}
              onChange={(e) => setRemChoice(e.target.value as RecurrenceChoice)}
              aria-label="Reminder recurrence"
              className="pace-input flex-1 px-2 py-1.5 text-xs"
            >
              <option value="OneTime">One-time</option>
              <option value="hourly">Hourly</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
            <button type="submit" className="pace-btn-primary px-3 py-1.5 text-xs font-medium">
              Add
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
            {failedReminders.map((rem) => (
              <div
                key={rem.id}
                className="flex items-center justify-between rounded-lg border border-red-500/40 px-3 py-2 text-xs"
                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
              >
                <div>
                  <p className="font-medium">{rem.title}</p>
                  <p className="text-red-400">{rem.lastDeliveryError ?? 'Notification error'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void snoozeReminder(rem.id, 5)}
                  className="pace-btn-secondary px-2 py-1"
                >
                  Retry +5m
                </button>
              </div>
            ))}
          </div>
        )}

        {overdueReminders.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-amber-400">
              Overdue ({overdueReminders.length})
            </p>
            {overdueReminders.map((rem) => (
              <div
                key={rem.id}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--sw-warning)',
                  backgroundColor: 'var(--sw-surface-elevated)',
                }}
              >
                <div>
                  <p className="font-medium">{rem.title}</p>
                  <p style={{ color: 'var(--sw-muted)' }}>
                    Due {new Date(rem.triggerAt).toLocaleString()}
                    {rem.taskId && taskTitleById.get(rem.taskId)
                      ? ` · Task: ${taskTitleById.get(rem.taskId)}`
                      : ''}
                  </p>
                </div>
                <div className="flex gap-1.5">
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
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--sw-muted)' }}>
            Upcoming ({upcomingReminders.length})
          </p>
          {upcomingReminders.length === 0 ? (
            <p className="text-xs italic" style={{ color: 'var(--sw-muted)' }}>
              No upcoming reminders scheduled.
            </p>
          ) : (
            upcomingReminders.map((rem) => (
              <div
                key={rem.id}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--sw-border)',
                  backgroundColor: 'var(--sw-surface-elevated)',
                }}
              >
                <div>
                  <p className="font-medium">{rem.title}</p>
                  <p style={{ color: 'var(--sw-muted)' }}>
                    {rem.kind}
                    {rem.recurrenceRule ? ` (${rem.recurrenceRule})` : ''} ·{' '}
                    {new Date(rem.triggerAt).toLocaleString()}
                    {rem.taskId && taskTitleById.get(rem.taskId)
                      ? ` · Task: ${taskTitleById.get(rem.taskId)}`
                      : ''}
                    {rem.syncState && rem.syncState !== 'Synced' ? ` · Sync: ${rem.syncState}` : ''}
                  </p>
                </div>
                <div className="flex gap-1.5">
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
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
