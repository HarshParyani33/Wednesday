import { useState, type FormEvent } from 'react';
import { CheckCircle2, Circle, Clock, Plus } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import type { EnergyLevel, Priority } from '../types/stepwise';

export function TaskListPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const addTask = useStepwiseStore((s) => s.addTask);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const addSubtask = useStepwiseStore((s) => s.addSubtask);
  const toggleSubtask = useStepwiseStore((s) => s.toggleSubtask);
  const postponeTask = useStepwiseStore((s) => s.postponeTask);

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [energy, setEnergy] = useState<EnergyLevel>('Medium');
  const [estimatedMinutes, setEstimatedMinutes] = useState('25');
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addTask({
      title: title.trim(),
      instructions: instructions.trim(),
      priority,
      energyRequirement: energy,
      estimatedMinutes: Number.parseInt(estimatedMinutes, 10) || 25,
      status: 'Planned',
      scheduleBucket: 'WouldLikeToDo',
    });
    setTitle('');
    setInstructions('');
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <h2 className="mb-3 text-sm font-semibold">Add Actionable Task</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title..."
            aria-label="Task title"
            className="rounded-lg border px-3 py-2 text-sm sm:col-span-2"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="First concrete action / instructions..."
            aria-label="Actionable instructions"
            className="rounded-lg border px-3 py-2 text-sm sm:col-span-2"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            aria-label="Priority"
            className="rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          >
            <option value="Low">Low Priority</option>
            <option value="Medium">Medium Priority</option>
            <option value="High">High Priority</option>
            <option value="Urgent">Urgent</option>
          </select>
          <div className="flex gap-2">
            <select
              value={energy}
              onChange={(e) => setEnergy(e.target.value as EnergyLevel)}
              aria-label="Energy requirement"
              className="flex-1 rounded-lg border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                borderColor: 'var(--sw-border)',
              }}
            >
              <option value="Low">Low Energy</option>
              <option value="Medium">Medium Energy</option>
              <option value="High">High Energy</option>
            </select>
            <input
              type="number"
              min={5}
              max={240}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              aria-label="Estimated minutes"
              className="w-20 rounded-lg border px-2.5 py-2 text-sm"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                borderColor: 'var(--sw-border)',
              }}
            />
          </div>
        </div>
        <button
          type="submit"
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--sw-accent)' }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Task
        </button>
      </form>

      <div className="space-y-2.5">
        {tasks.map((task) => {
          const isDone = task.status === 'Completed';
          return (
            <article
              key={task.id}
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => void updateTaskStatus(task.id, isDone ? 'Planned' : 'Completed')}
                    aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    className="mt-0.5"
                    style={{ color: isDone ? 'var(--sw-accent)' : 'var(--sw-muted)' }}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Circle className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                  <div>
                    <h3
                      className={`text-sm font-medium ${isDone ? 'line-through opacity-60' : ''}`}
                    >
                      {task.title}
                    </h3>
                    {task.instructions && (
                      <p
                        className="mt-1 whitespace-pre-line text-xs"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        {task.instructions}
                      </p>
                    )}
                    <div
                      className="mt-2 flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      <span
                        className="rounded px-1.5 py-0.5"
                        style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                      >
                        {task.priority}
                      </span>
                      <span>Energy: {task.energyRequirement}</span>
                      {task.estimatedMinutes && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {task.estimatedMinutes}m
                        </span>
                      )}
                      {task.postponementCount > 0 && (
                        <span>Postponed {task.postponementCount}x</span>
                      )}
                    </div>
                  </div>
                </div>
                {!isDone && (
                  <button
                    type="button"
                    onClick={() => void postponeTask(task.id)}
                    className="rounded-lg border px-2.5 py-1 text-xs"
                    style={{ borderColor: 'var(--sw-border)' }}
                  >
                    Reschedule
                  </button>
                )}
              </div>

              <div className="mt-3 border-t pt-2.5" style={{ borderColor: 'var(--sw-border)' }}>
                {task.subtasks.length > 0 && (
                  <ul className="mb-2 space-y-1">
                    {task.subtasks.map((sub) => (
                      <li key={sub.id} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={sub.completed}
                          onChange={() => void toggleSubtask(task.id, sub.id)}
                          aria-label={sub.title}
                        />
                        <span className={sub.completed ? 'line-through opacity-60' : ''}>
                          {sub.title}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={subtaskDrafts[task.id] ?? ''}
                    onChange={(e) =>
                      setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                    }
                    placeholder="Add subtask..."
                    aria-label={`Add subtask for ${task.title}`}
                    className="flex-1 rounded border px-2 py-1 text-xs"
                    style={{
                      backgroundColor: 'var(--sw-surface-elevated)',
                      borderColor: 'var(--sw-border)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const draft = subtaskDrafts[task.id] ?? '';
                      if (!draft.trim()) return;
                      void addSubtask(task.id, draft);
                      setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
                    }}
                    className="rounded border px-2 py-1 text-xs"
                    style={{ borderColor: 'var(--sw-border)' }}
                  >
                    + Step
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
