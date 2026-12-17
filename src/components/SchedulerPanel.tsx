import { useStepwiseStore } from '../store/useStepwiseStore';
import type { EnergyLevel, ScheduleBucket } from '../types/stepwise';

const BUCKETS: { key: ScheduleBucket; label: string; hint: string }[] = [
  { key: 'MustDo', label: 'Must Do', hint: 'Core commitments for today' },
  { key: 'WouldLikeToDo', label: 'Would Like To Do', hint: 'Meaningful progress if time permits' },
  { key: 'IfIHaveEnergy', label: 'If I Have Energy', hint: 'Low-pressure optional steps' },
];

export function SchedulerPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const availableMinutes = useStepwiseStore((s) => s.availableMinutes);
  const currentEnergy = useStepwiseStore((s) => s.currentEnergy);
  const setAvailableMinutes = useStepwiseStore((s) => s.setAvailableMinutes);
  const setCurrentEnergy = useStepwiseStore((s) => s.setCurrentEnergy);
  const updateTaskBucket = useStepwiseStore((s) => s.updateTaskBucket);
  const getRecommendedTask = useStepwiseStore((s) => s.getRecommendedTask);

  const openTasks = tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Archived');
  const recommended = getRecommendedTask();

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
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
              className="ml-1.5 rounded-lg border px-2 py-1 text-xs"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                borderColor: 'var(--sw-border)',
                color: 'var(--sw-text)',
              }}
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
              className="ml-1.5 rounded-lg border px-2 py-1 text-xs"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                borderColor: 'var(--sw-border)',
                color: 'var(--sw-text)',
              }}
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
          className="rounded-xl border p-3.5"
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
            <section
              key={bucket.key}
              aria-label={bucket.label}
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
            >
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
                          className="rounded border px-1.5 py-0.5 text-xs"
                          style={{
                            backgroundColor: 'var(--sw-surface)',
                            borderColor: 'var(--sw-border)',
                          }}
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
    </div>
  );
}
