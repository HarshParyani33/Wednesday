import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import {
  CreateReminderInputSchema,
  type AppPreferences,
  type CreateGoalInput,
  type CreateReminderInput,
  type CreateRewardInput,
  type CreateTaskInput,
  type Goal,
  type GuardianSettings,
  type ReconcileReport,
  type Reflection,
  type Reminder,
  type Reward,
  type ScheduleBucket,
  type Subtask,
  type SystemTelemetry,
  type Task,
  type TaskStatus,
  type UpdateReminderInput,
  type UpdateTaskInput,
} from '../types/stepwise';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export interface PersistedLocalData {
  tasks: Task[];
  goals: Goal[];
  rewards?: Reward[];
  reminders: Reminder[];
  reflections: Reflection[];
  guardianSettings?: GuardianSettings;
  appPreferences?: AppPreferences;
}

const STORAGE_KEY = 'pace_local_data_v1';

const DEFAULT_APP_PREFERENCES: AppPreferences = {
  theme: 'dark',
  onboardingCompleted: false,
  widgetAlwaysOnTop: true,
  widgetX: null,
  widgetY: null,
  launchOnStartup: false,
};

const DEFAULT_GUARDIAN_SETTINGS: GuardianSettings = {
  lowMemoryEnterMb: 1024,
  lowMemoryExitMb: 1280,
  criticalEnterMb: 384,
  criticalSustainedSamples: 3,
  sampleIntervalSecs: 10,
};

function seedInitialData(): PersistedLocalData {
  const localNow = new Date();
  const todayLocal = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, '0')}-${String(localNow.getDate()).padStart(2, '0')}`;
  const now = localNow.toISOString();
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
        plannedDate: todayLocal,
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
        plannedDate: todayLocal,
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
        durationType: 'Weekly',
        targetValue: 3,
        unit: 'sessions',
        startDate: todayLocal,
        targetDate: null,
        completed: false,
        archived: false,
        taskIds: [task1Id, task3Id],
        createdAt: now,
        updatedAt: now,
      },
    ],
    rewards: [
      {
        id: 'reward-seed-1',
        goalId: 'goal-seed-1',
        title: 'Relaxed coffee & walk break',
        description: 'Celebrate completing your weekly focus target.',
        budget: '$10',
        criteria: 'Complete 3 interview prep sessions',
        claimed: false,
        claimedAt: null,
        createdAt: now,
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
    guardianSettings: DEFAULT_GUARDIAN_SETTINGS,
    appPreferences: DEFAULT_APP_PREFERENCES,
  };
}

export function loadLocalData(): PersistedLocalData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem('stepwise_local_data_v1');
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

  async updateTaskStatus(taskId: string, status: TaskStatus): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('update_task_status', { taskId, status });
    }
  },

  async updateTaskBucket(taskId: string, bucket: ScheduleBucket | null): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('update_task_bucket', { taskId, bucket });
    }
  },

  async postponeTask(taskId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('postpone_task', { taskId });
    }
  },

  async addSubtask(taskId: string, title: string): Promise<Subtask> {
    if (isTauriRuntime()) {
      return invoke<Subtask>('add_subtask', { taskId, title });
    }
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      taskId,
      title: title.trim(),
      completed: false,
      sortOrder: 0,
      createdAt: now,
    };
  },

  async toggleSubtask(subtaskId: string): Promise<boolean> {
    if (isTauriRuntime()) {
      return invoke<boolean>('toggle_subtask', { subtaskId });
    }
    return true;
  },

  async updateTask(taskId: string, input: UpdateTaskInput): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('update_task', { taskId, input });
    }
  },

  async deleteTask(taskId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('delete_task', { taskId });
    }
  },

  async updateSubtask(subtaskId: string, title: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('update_subtask', { subtaskId, title });
    }
  },

  async deleteSubtask(subtaskId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('delete_subtask', { subtaskId });
    }
  },

  async acceptPrioritySuggestion(
    taskId: string,
    suggestedPriority: string,
    reason: string,
  ): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('accept_priority_suggestion', { taskId, suggestedPriority, reason });
    }
  },

  async rejectPrioritySuggestion(
    taskId: string,
    currentPriority: string,
    suggestedPriority: string,
    reason: string,
  ): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('reject_priority_suggestion', {
        taskId,
        currentPriority,
        suggestedPriority,
        reason,
      });
    }
  },

  async listGoals(): Promise<Goal[]> {
    if (isTauriRuntime()) {
      return invoke<Goal[]>('list_goals');
    }
    return loadLocalData().goals;
  },

  async createGoal(input: CreateGoalInput): Promise<Goal> {
    if (isTauriRuntime()) {
      return invoke<Goal>('create_goal', { input });
    }
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      description: input.description.trim(),
      durationType: input.durationType,
      targetValue: Math.max(1, input.targetValue),
      unit: input.unit.trim() || 'tasks',
      startDate: input.startDate,
      targetDate: input.targetDate,
      completed: false,
      archived: false,
      taskIds: [],
      createdAt: now,
      updatedAt: now,
    };
  },

  async toggleGoalCompleted(goalId: string): Promise<boolean> {
    if (isTauriRuntime()) {
      return invoke<boolean>('toggle_goal_completed', { goalId });
    }
    return true;
  },

  async deleteGoal(goalId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('delete_goal', { goalId });
    }
  },

  async linkTaskToGoal(goalId: string, taskId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('link_task_to_goal', { goalId, taskId });
    }
  },

  async listRewards(): Promise<Reward[]> {
    if (isTauriRuntime()) {
      return invoke<Reward[]>('list_rewards');
    }
    return loadLocalData().rewards ?? [];
  },

  async createReward(input: CreateRewardInput): Promise<Reward> {
    if (isTauriRuntime()) {
      return invoke<Reward>('create_reward', { input });
    }
    return {
      id: crypto.randomUUID(),
      goalId: input.goalId,
      title: input.title.trim(),
      description: input.description.trim(),
      budget: input.budget.trim(),
      criteria: input.criteria.trim(),
      claimed: false,
      claimedAt: null,
      createdAt: new Date().toISOString(),
    };
  },

  async toggleRewardClaimed(rewardId: string): Promise<boolean> {
    if (isTauriRuntime()) {
      return invoke<boolean>('toggle_reward_claimed', { rewardId });
    }
    return true;
  },

  async deleteReward(rewardId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('delete_reward', { rewardId });
    }
  },

  async getAppPreferences(): Promise<AppPreferences> {
    if (isTauriRuntime()) {
      return invoke<AppPreferences>('get_app_preferences');
    }
    return loadLocalData().appPreferences ?? DEFAULT_APP_PREFERENCES;
  },

  async saveAppPreferences(prefs: AppPreferences): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('save_app_preferences', { prefs });
    } else {
      const data = loadLocalData();
      data.appPreferences = prefs;
      saveLocalData(data);
    }
  },

  async getDataLocation(): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>('get_data_location');
    }
    return 'Browser localStorage (pace_local_data_v1)';
  },

  async listReminders(): Promise<Reminder[]> {
    if (isTauriRuntime()) {
      return invoke<Reminder[]>('list_reminders');
    }
    return loadLocalData().reminders;
  },

  async createReminder(input: CreateReminderInput): Promise<Reminder> {
    const validated = CreateReminderInputSchema.parse(input);
    if (isTauriRuntime()) {
      return invoke<Reminder>('create_reminder', { input: validated });
    }
    const now = new Date().toISOString();
    const reminder: Reminder = {
      id: crypto.randomUUID(),
      taskId: validated.taskId,
      title: validated.title.trim(),
      kind: validated.kind,
      triggerAt: validated.triggerAt,
      recurrenceRule: validated.recurrenceRule,
      snoozedUntil: null,
      status: 'Scheduled',
      lastFiredAt: null,
      createdAt: now,
    };
    const data = loadLocalData();
    data.reminders = [...data.reminders, reminder];
    saveLocalData(data);
    return reminder;
  },

  async snoozeReminder(reminderId: string, snoozedUntil: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('snooze_reminder', { reminderId, snoozedUntil });
    }
  },

  async updateReminder(reminderId: string, input: UpdateReminderInput): Promise<void> {
    const validated = CreateReminderInputSchema.parse(input);
    if (isTauriRuntime()) {
      await invoke('update_reminder', { reminderId, input: validated });
    }
  },

  async cancelReminder(reminderId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('cancel_reminder', { reminderId });
    }
  },

  async reconcileReminders(): Promise<ReconcileReport> {
    if (isTauriRuntime()) {
      return invoke<ReconcileReport>('reconcile_reminders');
    }
    return { synced: 0, cancelled: 0, failures: [] };
  },

  async listReflections(): Promise<Reflection[]> {
    if (isTauriRuntime()) {
      return invoke<Reflection[]>('list_reflections');
    }
    return loadLocalData().reflections;
  },

  async saveReflection(
    input: Omit<Reflection, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<Reflection> {
    if (isTauriRuntime()) {
      return invoke<Reflection>('save_reflection', input);
    }
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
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

  async getGuardianSettings(): Promise<GuardianSettings> {
    if (isTauriRuntime()) {
      return invoke<GuardianSettings>('get_guardian_settings');
    }
    return loadLocalData().guardianSettings ?? DEFAULT_GUARDIAN_SETTINGS;
  },

  async updateGuardianSettings(settings: GuardianSettings): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('update_guardian_settings', { settings });
    } else {
      const data = loadLocalData();
      data.guardianSettings = settings;
      saveLocalData(data);
    }
  },

  async setWidgetMode(compact: boolean, alwaysOnTop: boolean): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('set_widget_mode', { compact, alwaysOnTop });
    }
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

  async listBackups(): Promise<string[]> {
    if (isTauriRuntime()) {
      return invoke<string[]>('list_backups');
    }
    return [];
  },

  async pickBackupFile(): Promise<string | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    const selected = await open({
      title: 'Select Wednesday Database Backup',
      multiple: false,
      directory: false,
      filters: [{ name: 'Wednesday Database', extensions: ['db'] }],
    });
    return typeof selected === 'string' ? selected : null;
  },

  async restoreBackup(backupPath: string): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>('restore_backup', { backupPath });
    }
    const parsed = JSON.parse(backupPath) as PersistedLocalData;
    if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.reminders)) {
      throw new Error('Invalid Wednesday backup JSON');
    }
    saveLocalData(parsed);
    return 'browser-local-storage';
  },

  async exportTasksJson(): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>('export_tasks_json');
    }
    return JSON.stringify(loadLocalData().tasks, null, 2);
  },

  async exportTasksCsv(): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>('export_tasks_csv');
    }
    const tasks = loadLocalData().tasks;
    const header = 'id,title,priority,status,schedule_bucket,deadline,estimated_minutes\n';
    return (
      header +
      tasks
        .map(
          (t) =>
            `"${t.id}","${t.title.replace(/"/g, '""')}",${t.priority},${t.status},${t.scheduleBucket ?? ''},${t.deadline ?? ''},${t.estimatedMinutes ?? ''}`,
        )
        .join('\n')
    );
  },

  async subscribeTelemetry(
    onUpdate: (telemetry: SystemTelemetry) => void,
  ): Promise<UnlistenFn | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    return listen<SystemTelemetry>('stepwise://telemetry', (event) => {
      onUpdate(event.payload);
    });
  },
};
