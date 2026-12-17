import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import type { EnergyLevel, Priority, ScheduleBucket, Task } from '../types/stepwise';

function todayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const PRIORITY_RANK: Record<Priority, number> = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

export function TaskListPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const focusedTaskId = useStepwiseStore((s) => s.focusedTaskId);
  const clearFocusedTask = useStepwiseStore((s) => s.clearFocusedTask);
  const addTask = useStepwiseStore((s) => s.addTask);
  const updateTask = useStepwiseStore((s) => s.updateTask);
  const deleteTask = useStepwiseStore((s) => s.deleteTask);
  const updateTaskStatus = useStepwiseStore((s) => s.updateTaskStatus);
  const updateTaskBucket = useStepwiseStore((s) => s.updateTaskBucket);
  const addSubtask = useStepwiseStore((s) => s.addSubtask);
  const updateSubtask = useStepwiseStore((s) => s.updateSubtask);
  const deleteSubtask = useStepwiseStore((s) => s.deleteSubtask);
  const toggleSubtask = useStepwiseStore((s) => s.toggleSubtask);
  const postponeTask = useStepwiseStore((s) => s.postponeTask);

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [energy, setEnergy] = useState<EnergyLevel>('Medium');
  const [bucket, setBucket] = useState<ScheduleBucket>('WouldLikeToDo');
  const [estimatedMinutes, setEstimatedMinutes] = useState('25');
  const [plannedDate, setPlannedDate] = useState(todayLocalDate);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'completed'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'priority' | 'plannedDate'>('newest');

  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [editNotes, setEditNotes] = useState('');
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
    setEditNotes(task.notes);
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

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (t.status === 'Archived') return false;
      if (statusFilter === 'open' && t.status === 'Completed') return false;
      if (statusFilter === 'completed' && t.status !== 'Completed') return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${t.title} ${t.instructions} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'priority') {
        return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      }
      if (sortBy === 'plannedDate') {
        return (a.plannedDate ?? '9999-12-31').localeCompare(b.plannedDate ?? '9999-12-31');
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [tasks, searchQuery, statusFilter, priorityFilter, sortBy]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setErrorMsg(null);
    try {
      await addTask({
        title: title.trim(),
        instructions: instructions.trim(),
        notes: notes.trim(),
        priority,
        energyRequirement: energy,
        estimatedMinutes: Number.parseInt(estimatedMinutes, 10) || 25,
        plannedDate: plannedDate || null,
        status: 'Planned',
        scheduleBucket: bucket,
      });
      setTitle('');
      setInstructions('');
      setNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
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
        notes: editNotes.trim(),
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
      <form onSubmit={(e) => void handleCreate(e)} className="pace-card p-4">
        <h2 className="mb-3 text-sm font-semibold">Add Actionable Task</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title..."
            aria-label="Task title"
            className="pace-input px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="First concrete action / instructions..."
            aria-label="Actionable instructions"
            className="pace-input px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)..."
            aria-label="Task notes"
            className="pace-input px-3 py-2 text-xs sm:col-span-2"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            aria-label="Priority"
            className="pace-input px-3 py-2 text-sm"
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
              className="pace-input flex-1 px-3 py-2 text-sm"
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
              className="pace-input w-20 px-2.5 py-2 text-sm"
            />
          </div>
          <select
            value={bucket}
            onChange={(e) => setBucket(e.target.value as ScheduleBucket)}
            aria-label="Schedule bucket"
            className="pace-input px-3 py-2 text-xs"
          >
            <option value="MustDo">Must Do</option>
            <option value="WouldLikeToDo">Would Like To Do</option>
            <option value="IfIHaveEnergy">If I Have Energy</option>
          </select>
          <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--sw-muted)' }}>
            <span>Planned date:</span>
            <input
              type="date"
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
              aria-label="Planned date"
              className="pace-input flex-1 px-2.5 py-1.5 text-xs"
            />
          </label>
        </div>
        <button
          type="submit"
          className="pace-btn-primary mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Task
        </button>
      </form>

      {/* Search, Filter & Sort Controls */}
      <div className="pace-card flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[180px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5"
            style={{ color: 'var(--sw-muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks..."
            aria-label="Search tasks"
            className="pace-input w-full py-1.5 pl-8 pr-2.5 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'completed')}
          aria-label="Filter by status"
          className="pace-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="completed">Completed</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
          aria-label="Filter by priority"
          className="pace-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Priorities</option>
          <option value="Urgent">Urgent</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'priority' | 'plannedDate')}
          aria-label="Sort tasks"
          className="pace-input px-2.5 py-1.5 text-xs"
        >
          <option value="newest">Newest</option>
          <option value="priority">Highest Priority</option>
          <option value="plannedDate">Planned Date</option>
        </select>
      </div>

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
            borderColor: 'var(--sw-danger)',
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
              className="pace-btn-secondary px-3 py-1.5"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {filteredTasks.length === 0 ? (
          <div className="pace-card p-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
            No matching tasks found.
          </div>
        ) : (
          filteredTasks.map((task) => {
            const isDone = task.status === 'Completed';
            const isEditing = editingTaskId === task.id;
            return (
              <article key={task.id} className="pace-card p-3.5">
                {isEditing ? (
                  <form onSubmit={(e) => void handleSaveEdit(e, task.id)} className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label="Edit task title"
                      className="pace-input w-full px-3 py-1.5 text-sm font-medium"
                    />
                    <input
                      type="text"
                      value={editInstructions}
                      onChange={(e) => setEditInstructions(e.target.value)}
                      placeholder="First concrete action / instructions..."
                      aria-label="Edit actionable instructions"
                      className="pace-input w-full px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Notes..."
                      aria-label="Edit task notes"
                      className="pace-input w-full px-3 py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as Priority)}
                        aria-label="Edit priority"
                        className="pace-input px-2.5 py-1.5 text-xs"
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
                        className="pace-input px-2.5 py-1.5 text-xs"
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
                        className="pace-input w-20 px-2 py-1.5 text-xs"
                      />
                      <input
                        type="date"
                        value={editPlannedDate}
                        onChange={(e) => setEditPlannedDate(e.target.value)}
                        aria-label="Edit planned date"
                        className="pace-input px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="pace-btn-primary px-3 py-1.5 text-xs font-medium"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(null)}
                        className="pace-btn-secondary px-3 py-1.5 text-xs"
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
                        {task.notes && (
                          <p className="mt-1 text-xs italic" style={{ color: 'var(--sw-muted)' }}>
                            Note: {task.notes}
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
                          <select
                            aria-label={`Bucket for ${task.title}`}
                            value={task.scheduleBucket ?? ''}
                            onChange={(e) =>
                              void updateTaskBucket(
                                task.id,
                                (e.target.value || null) as ScheduleBucket | null,
                              )
                            }
                            className="pace-input px-1.5 py-0.5 text-[11px]"
                          >
                            <option value="">No Bucket</option>
                            <option value="MustDo">Must Do</option>
                            <option value="WouldLikeToDo">Would Like</option>
                            <option value="IfIHaveEnergy">If Energy</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => beginEdit(task)}
                        aria-label={`Edit ${task.title}`}
                        className="pace-btn-secondary p-1.5 hover:opacity-80"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {!isDone && (
                        <button
                          type="button"
                          onClick={() => void postponeTask(task.id)}
                          className="pace-btn-secondary px-2.5 py-1 text-xs"
                        >
                          Reschedule
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTask(task)}
                        aria-label={`Delete ${task.title}`}
                        className="pace-btn-secondary p-1.5 text-red-400 hover:opacity-80"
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
                        <li
                          key={sub.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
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
                                  className="pace-input flex-1 px-2 py-0.5 text-xs"
                                />
                                <button type="submit" className="pace-btn-primary px-2 py-0.5">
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
                      className="pace-input flex-1 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const draft = subtaskDrafts[task.id] ?? '';
                        if (!draft.trim()) return;
                        void addSubtask(task.id, draft);
                        setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
                      }}
                      className="pace-btn-secondary px-2.5 py-1 text-xs"
                    >
                      + Step
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
