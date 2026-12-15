import { invoke } from '@tauri-apps/api/core';
import type {
  CreateTaskInput,
  Goal,
  Reflection,
  Reminder,
  SystemTelemetry,
  Task,
} from '../types/stepwise';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export interface PersistedLocalData {
  tasks: Task[];
  goals: Goal[];
  reminders: Reminder[];
  reflections: Reflection[];
}

const STORAGE_KEY = 'stepwise_local_data_v1';

function seedInitialData(): PersistedLocalData {
  const now = new Date().toISOString();
  const tomorrow = new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString();
  const task1Id = 'task-seed-1';
  const task2Id = 'task-seed-2';
  const task3Id = 'task-seed-3';

  return {
    tasks: [
      {
        id: task1Id,
        title: 'Outline 3 key deliverables for today',
        description: 'Keep scope realistic and pick one Must Do item first.',
        instructions: '1. Open Scheduler\n2. Assign 1 task to Must Do\n3. Start a 20m focus block',
        categoryId: null,
        priority: 'High',
        status: 'Planned',
        scheduleBucket: 'MustDo',
        deadline: tomorrow,
        plannedDate: now.slice(0, 10),
        estimatedMinutes: 20,
        energyRequirement: 'Medium',
        notes: '',
        postponementCount: 0,
        dependsOnTaskId: null,
        timeSpentMinutes: 0,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        subtasks: [
          {
            id: 'sub-1',
            taskId: task1Id,
            title: 'Review upcoming deadlines',
            completed: true,
            sortOrder: 0,
            createdAt: now,
          },
          {
            id: 'sub-2',
            taskId: task1Id,
            title: 'Pick one next actionable step',
            completed: false,
            sortOrder: 1,
            createdAt: now,
          },
        ],
      },
      {
        id: task2Id,
        title: 'Clean up old backlog notes',
        description: 'Review stalled items without guilt.',
        instructions: 'Archive anything no longer relevant or reschedule.',
        categoryId: null,
        priority: 'Low',
        status: 'Inbox',
        scheduleBucket: 'IfIHaveEnergy',
        deadline: null,
        plannedDate: null,
        estimatedMinutes: 15,
        energyRequirement: 'Low',
        notes: '',
        postponementCount: 3,
        dependsOnTaskId: null,
        timeSpentMinutes: 0,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        subtasks: [],
      },
      {
        id: task3Id,
        title: 'Practice systems design problem',
        description: 'Part of interview preparation goal.',
        instructions: 'Read prompt, sketch data flow, write 3 trade-offs.',
        categoryId: null,
        priority: 'Medium',
        status: 'Planned',
        scheduleBucket: 'WouldLikeToDo',
        deadline: null,
        plannedDate: now.slice(0, 10),
        estimatedMinutes: 45,
        energyRequirement: 'High',
        notes: '',
        postponementCount: 0,
        dependsOnTaskId: null,
        timeSpentMinutes: 0,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        subtasks: [],
      },
    ],
    goals: [
      {
        id: 'goal-seed-1',
        title: 'Prepare for Technical Interviews',
        description: 'Steady, low-stress weekly progress without burnout.',
        targetDate: null,
        archived: false,
        taskIds: [task1Id, task3Id],
        createdAt: now,
        updatedAt: now,
      },
    ],
    reminders: [
      {
        id: 'rem-seed-1',
        taskId: task1Id,
        title: 'Check in on today’s Must Do step',
        kind: 'OneTime',
        triggerAt: tomorrow,
        recurrenceRule: null,
        snoozedUntil: null,
        status: 'Scheduled',
        lastFiredAt: null,
        createdAt: now,
      },
    ],
    reflections: [],
  };
}

export function loadLocalData(): PersistedLocalData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = seedInitialData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as PersistedLocalData;
  } catch {
    return seedInitialData();
  }
}

export function saveLocalData(data: PersistedLocalData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues in restricted environments
  }
}

export const StepwiseBridge = {
  async listTasks(): Promise<Task[]> {
    if (isTauriRuntime()) {
      return invoke<Task[]>('list_tasks');
    }
    return loadLocalData().tasks;
  },

  async createTask(input: CreateTaskInput): Promise<Task> {
    if (isTauriRuntime()) {
      return invoke<Task>('create_task', { input });
    }
    const data = loadLocalData();
    const now = new Date().toISOString();
    const task: Task = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      description: input.description ?? '',
      instructions: input.instructions ?? '',
      categoryId: null,
      priority: input.priority ?? 'Medium',
      status: input.status ?? 'Inbox',
      scheduleBucket: input.scheduleBucket ?? null,
      deadline: input.deadline ?? null,
      plannedDate: input.plannedDate ?? null,
      estimatedMinutes: input.estimatedMinutes ?? null,
      energyRequirement: input.energyRequirement ?? 'Medium',
      notes: input.notes ?? '',
      postponementCount: 0,
      dependsOnTaskId: null,
      timeSpentMinutes: 0,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      subtasks: [],
    };
    data.tasks = [task, ...data.tasks];
    saveLocalData(data);
    return task;
  },

  async listGoals(): Promise<Goal[]> {
    if (isTauriRuntime()) {
      return invoke<Goal[]>('list_goals');
    }
    return loadLocalData().goals;
  },

  async listReminders(): Promise<Reminder[]> {
    if (isTauriRuntime()) {
      return invoke<Reminder[]>('list_reminders');
    }
    return loadLocalData().reminders;
  },

  async listReflections(): Promise<Reflection[]> {
    if (isTauriRuntime()) {
      return invoke<Reflection[]>('list_reflections');
    }
    return loadLocalData().reflections;
  },

  async getSystemTelemetry(): Promise<SystemTelemetry> {
    if (isTauriRuntime()) {
      return invoke<SystemTelemetry>('get_system_telemetry');
    }
    return {
      availableRamMb: 6144,
      totalRamMb: 16384,
      memoryLoadPercent: 62,
      processWorkingSetMb: 38.4,
      processPrivateMb: 29.1,
      guardianState: 'Normal',
      gamingModeActive: false,
      detectedGameProcess: null,
    };
  },

  async setGamingMode(enabled: boolean): Promise<boolean> {
    if (isTauriRuntime()) {
      return invoke<boolean>('set_gaming_mode', { enabled });
    }
    return enabled;
  },

  async createBackup(): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>('create_backup');
    }
    return JSON.stringify(loadLocalData(), null, 2);
  },
};
