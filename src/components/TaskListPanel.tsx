import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, CheckCircle2, Circle, Clock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import type { EnergyLevel, Priority, Task } from '../types/stepwise';

function todayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TaskListPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const focusedTaskId = useStepwiseStore((s) => s.focusedTaskId);
  const clearFocusedTask = useStepwiseStore((s) => s.clearFocusedTask);
  const addTask = useStepwiseStore((s) => s.addTask);
  const updateTask = useStepwiseStore((s) => s.updateTask);
  const deleteTask = useStepwiseStore((s) => s.deleteTask);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const addSubtask = useStepwiseStore((s) => s.addSubtask);
  const updateSubtask = useStepwiseStore((s) => s.updateSubtask);
  const deleteSubtask = useStepwiseStore((s) => s.deleteSubtask);
  const toggleSubtask = useStepwiseStore((s) => s.toggleSubtask);
  const postponeTask = useStepwiseStore((s) => s.postponeTask);

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [energy, setEnergy] = useState<EnergyLevel>('Medium');
  const [estimatedMinutes, setEstimatedMinutes] = useState('25');
  const [plannedDate, setPlannedDate] = useState(todayLocalDate);

  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('Medium');
  const [editEnergy, setEditEnergy] = useState<EnergyLevel>('Medium');
  const [editMinutes, setEditMinutes] = useState('25');
  const [editPlannedDate, setEditPlannedDate] = useState('');

  const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const beginEdit = (task: Task) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditInstructions(task.instructions);
    setEditPriority(task.priority);
    setEditEnergy(task.energyRequirement);
    setEditMinutes(task.estimatedMinutes ? String(task.estimatedMinutes) : '');
    setEditPlannedDate(task.plannedDate ? task.plannedDate.slice(0, 10) : '');
    setErrorMsg(null);
  };

  useEffect(() => {
    if (!focusedTaskId) return;
    const match = tasks.find((t) => t.id === focusedTaskId);
    if (match) {
      beginEdit(match);
    }
    clearFocusedTask();
  }, [focusedTaskId, tasks, clearFocusedTask]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setErrorMsg(null);
    await addTask({
      title: title.trim(),
      instructions: instructions.trim(),
      priority,
      energyRequirement: energy,
      estimatedMinutes: Number.parseInt(estimatedMinutes, 10) || 25,
      plannedDate: plannedDate || null,
      status: 'Planned',
      scheduleBucket: 'WouldLikeToDo',
    });
    setTitle('');
    setInstructions('');
  };

  const handleSaveEdit = async (e: FormEvent, taskId: string) => {
    e.preventDefault();
    if (!editTitle.trim()) {
      setErrorMsg('Task title cannot be empty.');
      return;
    }
    setErrorMsg(null);
    try {
      const parsedMins = Number.parseInt(editMinutes, 10);
      await updateTask(taskId, {
        title: editTitle.trim(),
        instructions: editInstructions.trim(),
        priority: editPriority,
        energyRequirement: editEnergy,
        estimatedMinutes: Number.isNaN(parsedMins) || parsedMins <= 0 ? null : parsedMins,
        plannedDate: editPlannedDate || null,
      });
      setEditingTaskId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTask) return;
    setErrorMsg(null);
    try {
      await deleteTask(confirmDeleteTask.id);
      if (editingTaskId === confirmDeleteTask.id) {
        setEditingTaskId(null);
      }
      setConfirmDeleteTask(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl p-4"
        style={{ backgroundColor: 'var(--sw-surface)' }}
      >
        <h2 className="mb-3 text-sm font-semibold">Add Actionable Task</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title..."
            aria-label="Task title"
            className="rounded-lg px-3 py-2 text-sm sm:col-span-2"
            style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
          />
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="First concrete action / instructions..."
            aria-label="Actionable instructions"
            className="rounded-lg px-3 py-2 text-sm sm:col-span-2"
            style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            aria-label="Priority"
            className="rounded-lg px-3 py-2 text-sm"
            style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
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
              className="flex-1 rounded-lg px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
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
              className="w-20 rounded-lg px-2.5 py-2 text-sm"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
            />
          </div>
          <label
            className="flex items-center gap-2 text-xs sm:col-span-2"
            style={{ color: 'var(--sw-muted)' }}
          >
            <span>Planned date:</span>
            <input
              type="date"
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
              aria-label="Planned date"
              className="rounded-lg px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                color: 'var(--sw-text)',
              }}
            />
          </label>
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

      {errorMsg && (
        <p className="text-xs text-red-400" role="alert">
          {errorMsg}
        </p>
      )}

      {confirmDeleteTask && (
        <div
          role="dialog"
          aria-label="Confirm delete task"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--sw-surface-elevated)',
            borderColor: '#b91c1c',
          }}
        >
          <span>
            Delete <strong>{confirmDeleteTask.title}</strong>? This also removes its subtasks and
            scheduled reminders.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              className="rounded-lg bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-600"
            >
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteTask(null)}
              className="rounded-lg border px-3 py-1.5"
              style={{ borderColor: 'var(--sw-border)' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {tasks.map((task) => {
          const isDone = task.status === 'Completed';
          const isEditing = editingTaskId === task.id;
          return (
            <article
              key={task.id}
              className="rounded-xl p-3.5"
              style={{ backgroundColor: 'var(--sw-surface)' }}
            >
              {isEditing ? (
                <form onSubmit={(e) => void handleSaveEdit(e, task.id)} className="space-y-2.5">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    aria-label="Edit task title"
                    className="w-full rounded-lg px-3 py-1.5 text-sm font-medium"
                    style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                  />
                  <input
                    type="text"
                    value={editInstructions}
                    onChange={(e) => setEditInstructions(e.target.value)}
                    placeholder="First concrete action / instructions..."
                    aria-label="Edit actionable instructions"
                    className="w-full rounded-lg px-3 py-1.5 text-xs"
                    style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                  />
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as Priority)}
                      aria-label="Edit priority"
                      className="rounded-lg px-2.5 py-1.5 text-xs"
                      style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                    <select
                      value={editEnergy}
                      onChange={(e) => setEditEnergy(e.target.value as EnergyLevel)}
                      aria-label="Edit energy"
                      className="rounded-lg px-2.5 py-1.5 text-xs"
                      style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                    >
                      <option value="Low">Low Energy</option>
                      <option value="Medium">Medium Energy</option>
                      <option value="High">High Energy</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={editMinutes}
                      onChange={(e) => setEditMinutes(e.target.value)}
                      placeholder="min"
                      aria-label="Edit estimated minutes"
                      className="w-20 rounded-lg px-2 py-1.5 text-xs"
                      style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                    />
                    <input
                      type="date"
                      value={editPlannedDate}
                      onChange={(e) => setEditPlannedDate(e.target.value)}
                      aria-label="Edit planned date"
                      className="rounded-lg px-2 py-1.5 text-xs"
                      style={{
                        backgroundColor: 'var(--sw-surface-elevated)',
                        color: 'var(--sw-text)',
                      }}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                      style={{ backgroundColor: 'var(--sw-accent)' }}
                    >
                      Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTaskId(null)}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                      style={{ borderColor: 'var(--sw-border)' }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void updateTaskStatus(task.id, isDone ? 'Planned' : 'Completed')
                      }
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
                        {task.plannedDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" aria-hidden="true" />
                            {task.plannedDate.slice(0, 10)}
                          </span>
                        )}
                        {task.postponementCount > 0 && (
                          <span>Postponed {task.postponementCount}x</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => beginEdit(task)}
                      aria-label={`Edit ${task.title}`}
                      className="rounded-lg p-1.5 hover:opacity-80"
                      style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => void postponeTask(task.id)}
                        className="rounded-lg px-2.5 py-1 text-xs"
                        style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                      >
                        Reschedule
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTask(task)}
                      aria-label={`Delete ${task.title}`}
                      className="rounded-lg p-1.5 text-red-400 hover:opacity-80"
                      style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 border-t pt-2.5" style={{ borderColor: 'var(--sw-border)' }}>
                {task.subtasks.length > 0 && (
                  <ul className="mb-2 space-y-1">
                    {task.subtasks.map((sub) => (
                      <li key={sub.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={sub.completed}
                            onChange={() => void toggleSubtask(task.id, sub.id)}
                            aria-label={sub.title}
                          />
                          {editingSubtaskId === sub.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void updateSubtask(task.id, sub.id, editingSubtaskTitle);
                                setEditingSubtaskId(null);
                              }}
                              className="flex flex-1 gap-1"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={editingSubtaskTitle}
                                onChange={(e) => setEditingSubtaskTitle(e.target.value)}
                                aria-label="Edit subtask title"
                                className="flex-1 rounded px-2 py-0.5 text-xs"
                                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                              />
                              <button
                                type="submit"
                                className="rounded px-2 py-0.5 text-white"
                                style={{ backgroundColor: 'var(--sw-accent)' }}
                              >
                                Save
                              </button>
                            </form>
                          ) : (
                            <span
                              className={`truncate ${sub.completed ? 'line-through opacity-60' : ''}`}
                            >
                              {sub.title}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubtaskId(sub.id);
                              setEditingSubtaskTitle(sub.title);
                            }}
                            aria-label={`Edit subtask ${sub.title}`}
                            className="p-0.5 opacity-60 hover:opacity-100"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteSubtask(task.id, sub.id)}
                            aria-label={`Remove subtask ${sub.title}`}
                            className="p-0.5 text-red-400 opacity-70 hover:opacity-100"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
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
                    className="flex-1 rounded px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const draft = subtaskDrafts[task.id] ?? '';
                      if (!draft.trim()) return;
                      void addSubtask(task.id, draft);
                      setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
                    }}
                    className="rounded px-2.5 py-1 text-xs"
                    style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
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
