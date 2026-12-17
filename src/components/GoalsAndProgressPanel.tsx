import { useState, type FormEvent } from 'react';
import { Target, TrendingUp } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';

export function GoalsPanel() {
  const goals = useStepwiseStore((s) => s.goals);
  const tasks = useStepwiseStore((s) => s.tasks);
  const addGoal = useStepwiseStore((s) => s.addGoal);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    void addGoal(title, description);
    setTitle('');
    setDescription('');
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <h2 className="mb-2.5 text-sm font-semibold">Create Goal</h2>
        <div className="grid gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Learn Rust & Tauri 2"
            aria-label="Goal title"
            className="rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why this matters (optional)"
            aria-label="Goal description"
            className="rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
        </div>
        <button
          type="submit"
          className="mt-3 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--sw-accent)' }}
        >
          Add Goal
        </button>
      </form>

      <div className="space-y-2.5">
        {goals.map((goal) => {
          const linked = tasks.filter((t) => goal.taskIds.includes(t.id));
          const done = linked.filter((t) => t.status === 'Completed').length;
          const pct = linked.length > 0 ? Math.round((done / linked.length) * 100) : 0;

          return (
            <article
              key={goal.id}
              className="rounded-xl border p-4"
              style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Target
                    className="h-4 w-4"
                    style={{ color: 'var(--sw-accent)' }}
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-semibold">{goal.title}</h3>
                </div>
                <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                  {done}/{linked.length} tasks ({pct}%)
                </span>
              </div>
              {goal.description && (
                <p className="mt-1 text-xs" style={{ color: 'var(--sw-muted)' }}>
                  {goal.description}
                </p>
              )}
              <div
                className="mt-2.5 h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
              >
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: 'var(--sw-accent)' }}
                />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function ProgressPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const reflections = useStepwiseStore((s) => s.reflections);
  const saveReflection = useStepwiseStore((s) => s.saveReflection);

  const [accomplished, setAccomplished] = useState('');
  const [difficult, setDifficult] = useState('');
  const [improve, setImprove] = useState('');

  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const completedSubtasks = tasks.reduce(
    (acc, t) => acc + t.subtasks.filter((s) => s.completed).length,
    0,
  );
  const activeDays = new Set(completedTasks.map((t) => t.completedAt?.slice(0, 10)).filter(Boolean))
    .size;

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!accomplished.trim() && !difficult.trim() && !improve.trim()) return;
    void saveReflection({
      weekStart: new Date().toISOString().slice(0, 10),
      accomplished: accomplished.trim(),
      difficult: difficult.trim(),
      postponed: '',
      worked: '',
      improve: improve.trim(),
    });
    setAccomplished('');
    setDifficult('');
    setImprove('');
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
        >
          <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Completed Tasks
          </p>
          <p className="mt-1 text-2xl font-semibold">{completedTasks.length}</p>
        </div>
        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
        >
          <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Completed Subtasks
          </p>
          <p className="mt-1 text-2xl font-semibold">{completedSubtasks}</p>
        </div>
        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
        >
          <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Active Days Recorded
          </p>
          <p className="mt-1 text-2xl font-semibold">{activeDays}</p>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <div className="mb-2.5 flex items-center gap-2">
          <TrendingUp
            className="h-4 w-4"
            style={{ color: 'var(--sw-accent)' }}
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold">Optional Weekly Reflection (Local Only)</h2>
        </div>
        <div className="space-y-2">
          <input
            type="text"
            value={accomplished}
            onChange={(e) => setAccomplished(e.target.value)}
            placeholder="What did I accomplish?"
            aria-label="What did I accomplish?"
            className="w-full rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
          <input
            type="text"
            value={difficult}
            onChange={(e) => setDifficult(e.target.value)}
            placeholder="What was difficult or repeatedly postponed?"
            aria-label="What was difficult?"
            className="w-full rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
          <input
            type="text"
            value={improve}
            onChange={(e) => setImprove(e.target.value)}
            placeholder="What should I adjust next week?"
            aria-label="What should I adjust?"
            className="w-full rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
        </div>
        <button
          type="submit"
          className="mt-3 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--sw-accent)' }}
        >
          Save Reflection
        </button>
      </form>

      {reflections.length > 0 && (
        <div className="space-y-2">
          {reflections.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border p-3 text-xs"
              style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
            >
              <p className="font-semibold">Week of {r.weekStart}</p>
              {r.accomplished && <p className="mt-1">Accomplished: {r.accomplished}</p>}
              {r.difficult && <p className="mt-0.5">Difficult: {r.difficult}</p>}
              {r.improve && <p className="mt-0.5">Adjust: {r.improve}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
