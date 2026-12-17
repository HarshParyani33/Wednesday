import { create } from 'zustand';
import { isTauriRuntime, loadLocalData, saveLocalData, StepwiseBridge } from '../lib/bridge';
import { evaluateBacklogSuggestions, recommendNextTask } from '../lib/engine';
import type {
  AppPreferences,
  AppSection,
  CreateGoalInput,
  CreateReminderInput,
  CreateRewardInput,
  CreateTaskInput,
  EnergyLevel,
  Goal,
  GuardianSettings,
  Priority,
  PrioritySuggestion,
  ReconcileReport,
  Reflection,
  Reminder,
  Reward,
  ScheduleBucket,
  SystemTelemetry,
  Task,
  TaskStatus,
  UpdateReminderInput,
  UpdateTaskInput,
} from '../types/stepwise';

interface StepwiseState {
  tasks: Task[];
  goals: Goal[];
  rewards: Reward[];
  reminders: Reminder[];
  reflections: Reflection[];
  dismissedSuggestionIds: string[];
  activeSection: AppSection;
  focusedTaskId: string | null;
  widgetCompact: boolean;
  widgetAlwaysOnTop: boolean;
  theme: 'dark' | 'light';
  onboardingCompleted: boolean;
  preferences: AppPreferences;
  dataLocation: string;
  availableMinutes: number;
  currentEnergy: EnergyLevel;
  telemetry: SystemTelemetry;
  guardianSettings: GuardianSettings;
  backups: string[];
  initialized: boolean;

  initialize: () => Promise<void>;
  setActiveSection: (section: AppSection) => void;
  openTaskInPanel: (taskId: string) => void;
  clearFocusedTask: () => void;
  toggleWidgetCompact: () => void;
  toggleWidgetAlwaysOnTop: () => Promise<void>;
  toggleTheme: () => Promise<void>;
  setTheme: (theme: 'dark' | 'light') => Promise<void>;
  completeOnboarding: () => Promise<void>;
  setAvailableMinutes: (minutes: number) => void;
  setCurrentEnergy: (energy: EnergyLevel) => void;
  setTelemetry: (telemetry: SystemTelemetry) => void;
  addTask: (input: CreateTaskInput) => Promise<void>;
  updateTask: (taskId: string, input: UpdateTaskInput) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  updateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  updateTaskBucket: (taskId: string, bucket: ScheduleBucket | null) => Promise<void>;
  addSubtask: (taskId: string, title: string) => Promise<void>;
  updateSubtask: (taskId: string, subtaskId: string, title: string) => Promise<void>;
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  postponeTask: (taskId: string) => Promise<void>;
  acceptSuggestion: (suggestion: PrioritySuggestion) => Promise<void>;
  rejectSuggestion: (suggestion: PrioritySuggestion) => Promise<void>;
  addGoal: (input: CreateGoalInput) => Promise<void>;
  toggleGoalCompleted: (goalId: string) => Promise<void>;
  deleteGoal: (goalId: string) => Promise<void>;
  linkTaskToGoal: (goalId: string, taskId: string) => Promise<void>;
  addReward: (input: CreateRewardInput) => Promise<void>;
  toggleRewardClaimed: (rewardId: string) => Promise<void>;
  deleteReward: (rewardId: string) => Promise<void>;
  saveReflection: (reflection: Omit<Reflection, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  createReminder: (input: CreateReminderInput) => Promise<void>;
  updateReminder: (reminderId: string, input: UpdateReminderInput) => Promise<void>;
  snoozeReminder: (reminderId: string, minutes: number) => Promise<void>;
  cancelReminder: (reminderId: string) => Promise<void>;
  reconcileReminders: () => Promise<ReconcileReport>;
  refreshBackups: () => Promise<void>;
  restoreBackup: (backupPath: string) => Promise<string>;
  updateGuardianSettings: (settings: GuardianSettings) => Promise<void>;
  toggleGamingMode: () => Promise<void>;
  refreshTelemetry: () => Promise<void>;
  getPendingSuggestions: () => PrioritySuggestion[];
  getRecommendedTask: () => Task | null;
}

export const useStepwiseStore = create<StepwiseState>((set, get) => ({
  tasks: [],
  goals: [],
  rewards: [],
  reminders: [],
  reflections: [],
  dismissedSuggestionIds: [],
  activeSection: 'home',
  focusedTaskId: null,
  widgetCompact: false,
  widgetAlwaysOnTop: true,
  theme: 'dark',
  onboardingCompleted: false,
  preferences: {
    theme: 'dark',
    onboardingCompleted: false,
    widgetAlwaysOnTop: true,
    widgetX: null,
    widgetY: null,
    launchOnStartup: false,
  },
  dataLocation: '',
  availableMinutes: 30,
  currentEnergy: 'Medium',
  telemetry: {
    availableRamMb: 6144,
    totalRamMb: 16384,
    memoryLoadPercent: 62,
    processWorkingSetMb: 38.4,
    processPrivateMb: 29.1,
    guardianState: 'Normal',
    gamingModeActive: false,
    detectedGameProcess: null,
  },
  guardianSettings: {
    lowMemoryEnterMb: 1024,
    lowMemoryExitMb: 1280,
    criticalEnterMb: 384,
    criticalSustainedSamples: 3,
    sampleIntervalSecs: 10,
  },
  backups: [],
  initialized: false,

  initialize: async () => {
    const [
      tasks,
      goals,
      rewards,
      reminders,
      reflections,
      telemetry,
      guardianSettings,
      backups,
      preferences,
      dataLocation,
    ] = await Promise.all([
      StepwiseBridge.listTasks(),
      StepwiseBridge.listGoals(),
      StepwiseBridge.listRewards(),
      StepwiseBridge.listReminders(),
      StepwiseBridge.listReflections(),
      StepwiseBridge.getSystemTelemetry(),
      StepwiseBridge.getGuardianSettings(),
      StepwiseBridge.listBackups(),
      StepwiseBridge.getAppPreferences(),
      StepwiseBridge.getDataLocation(),
    ]);
    set({
      tasks,
      goals,
      rewards,
      reminders,
      reflections,
      telemetry,
      guardianSettings,
      backups,
      preferences,
      theme: preferences.theme,
      onboardingCompleted: preferences.onboardingCompleted,
      widgetAlwaysOnTop: preferences.widgetAlwaysOnTop,
      dataLocation,
      initialized: true,
    });
  },

  setActiveSection: (section) => set({ activeSection: section }),
  openTaskInPanel: (taskId) => set({ activeSection: 'tasks', focusedTaskId: taskId }),
  clearFocusedTask: () => set({ focusedTaskId: null }),
  toggleWidgetCompact: () =>
    set((s) => {
      const nextCompact = !s.widgetCompact;
      const alwaysOnTop = nextCompact ? s.widgetAlwaysOnTop : false;
      void StepwiseBridge.setWidgetMode(nextCompact, alwaysOnTop);
      return { widgetCompact: nextCompact };
    }),
  toggleWidgetAlwaysOnTop: async () => {
    const nextPin = !get().widgetAlwaysOnTop;
    const nextPrefs = { ...get().preferences, widgetAlwaysOnTop: nextPin };
    await StepwiseBridge.saveAppPreferences(nextPrefs);
    if (get().widgetCompact) {
      await StepwiseBridge.setWidgetMode(true, nextPin);
    }
    set({ widgetAlwaysOnTop: nextPin, preferences: nextPrefs });
  },
  toggleTheme: async () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark';
    await get().setTheme(nextTheme);
  },
  setTheme: async (theme) => {
    const nextPrefs = { ...get().preferences, theme };
    await StepwiseBridge.saveAppPreferences(nextPrefs);
    set({ theme, preferences: nextPrefs });
  },
  completeOnboarding: async () => {
    const nextPrefs = { ...get().preferences, onboardingCompleted: true };
    await StepwiseBridge.saveAppPreferences(nextPrefs);
    set({ onboardingCompleted: true, preferences: nextPrefs });
  },
  setAvailableMinutes: (minutes) => set({ availableMinutes: minutes }),
  setCurrentEnergy: (energy) => set({ currentEnergy: energy }),
  setTelemetry: (telemetry) => set({ telemetry }),

  addTask: async (input) => {
    const created = await StepwiseBridge.createTask(input);
    set((s) => ({ tasks: [created, ...s.tasks] }));
  },

  updateTask: async (taskId, input) => {
    await StepwiseBridge.updateTask(taskId, input);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              title: input.title.trim(),
              instructions: input.instructions.trim(),
              notes: input.notes.trim(),
              priority: input.priority,
              energyRequirement: input.energyRequirement,
              estimatedMinutes: input.estimatedMinutes,
              plannedDate: input.plannedDate,
              updatedAt: now,
            }
          : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  deleteTask: async (taskId) => {
    await StepwiseBridge.deleteTask(taskId);
    set((s) => {
      const updated = s.tasks.filter((t) => t.id !== taskId);
      const reminders = s.reminders.filter((r) => r.taskId !== taskId);
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        local.reminders = reminders;
        saveLocalData(local);
      }
      return { tasks: updated, reminders };
    });
  },

  updateTaskStatus: async (taskId, status) => {
    await StepwiseBridge.updateTaskStatus(taskId, status);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status,
              updatedAt: now,
              completedAt: status === 'Completed' ? now : null,
            }
          : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  updateTaskBucket: async (taskId, bucket) => {
    await StepwiseBridge.updateTaskBucket(taskId, bucket);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId ? { ...t, scheduleBucket: bucket, updatedAt: now } : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  addSubtask: async (taskId, title) => {
    if (!title.trim()) return;
    const created = await StepwiseBridge.addSubtask(taskId, title);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId ? { ...t, updatedAt: now, subtasks: [...t.subtasks, created] } : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  updateSubtask: async (taskId, subtaskId, title) => {
    const clean = title.trim();
    if (!clean) return;
    await StepwiseBridge.updateSubtask(subtaskId, clean);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              updatedAt: now,
              subtasks: t.subtasks.map((sub) =>
                sub.id === subtaskId ? { ...sub, title: clean } : sub,
              ),
            }
          : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  deleteSubtask: async (taskId, subtaskId) => {
    await StepwiseBridge.deleteSubtask(subtaskId);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              updatedAt: now,
              subtasks: t.subtasks.filter((sub) => sub.id !== subtaskId),
            }
          : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  toggleSubtask: async (taskId, subtaskId) => {
    await StepwiseBridge.toggleSubtask(subtaskId);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              updatedAt: now,
              subtasks: t.subtasks.map((sub) =>
                sub.id === subtaskId ? { ...sub, completed: !sub.completed } : sub,
              ),
            }
          : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  postponeTask: async (taskId) => {
    await StepwiseBridge.postponeTask(taskId);
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              postponementCount: t.postponementCount + 1,
              updatedAt: now,
            }
          : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return { tasks: updated };
    });
  },

  acceptSuggestion: async (suggestion) => {
    await StepwiseBridge.acceptPrioritySuggestion(
      suggestion.taskId,
      suggestion.suggestedPriority,
      suggestion.explanation,
    );
    const now = new Date().toISOString();
    set((s) => {
      const updated = s.tasks.map((t) =>
        t.id === suggestion.taskId
          ? { ...t, priority: suggestion.suggestedPriority as Priority, updatedAt: now }
          : t,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.tasks = updated;
        saveLocalData(local);
      }
      return {
        tasks: updated,
        dismissedSuggestionIds: [...s.dismissedSuggestionIds, suggestion.id],
      };
    });
  },

  rejectSuggestion: async (suggestion) => {
    await StepwiseBridge.rejectPrioritySuggestion(
      suggestion.taskId,
      suggestion.currentPriority,
      suggestion.suggestedPriority,
      suggestion.explanation,
    );
    set((s) => ({
      dismissedSuggestionIds: [...s.dismissedSuggestionIds, suggestion.id],
    }));
  },

  addGoal: async (input) => {
    if (!input.title.trim()) return;
    const goal = await StepwiseBridge.createGoal(input);
    set((s) => {
      const goals = [goal, ...s.goals];
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.goals = goals;
        saveLocalData(local);
      }
      return { goals };
    });
  },

  toggleGoalCompleted: async (goalId) => {
    await StepwiseBridge.toggleGoalCompleted(goalId);
    set((s) => {
      const goals = s.goals.map((g) => (g.id === goalId ? { ...g, completed: !g.completed } : g));
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.goals = goals;
        saveLocalData(local);
      }
      return { goals };
    });
  },

  deleteGoal: async (goalId) => {
    await StepwiseBridge.deleteGoal(goalId);
    set((s) => {
      const goals = s.goals.filter((g) => g.id !== goalId);
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.goals = goals;
        saveLocalData(local);
      }
      return { goals };
    });
  },

  linkTaskToGoal: async (goalId, taskId) => {
    await StepwiseBridge.linkTaskToGoal(goalId, taskId);
    set((s) => {
      const goals = s.goals.map((g) =>
        g.id === goalId && !g.taskIds.includes(taskId)
          ? { ...g, taskIds: [...g.taskIds, taskId] }
          : g,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.goals = goals;
        saveLocalData(local);
      }
      return { goals };
    });
  },

  addReward: async (input) => {
    if (!input.title.trim()) return;
    const reward = await StepwiseBridge.createReward(input);
    set((s) => {
      const rewards = [reward, ...s.rewards];
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.rewards = rewards;
        saveLocalData(local);
      }
      return { rewards };
    });
  },

  toggleRewardClaimed: async (rewardId) => {
    await StepwiseBridge.toggleRewardClaimed(rewardId);
    const now = new Date().toISOString();
    set((s) => {
      const rewards = s.rewards.map((r) =>
        r.id === rewardId ? { ...r, claimed: !r.claimed, claimedAt: !r.claimed ? now : null } : r,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.rewards = rewards;
        saveLocalData(local);
      }
      return { rewards };
    });
  },

  deleteReward: async (rewardId) => {
    await StepwiseBridge.deleteReward(rewardId);
    set((s) => {
      const rewards = s.rewards.filter((r) => r.id !== rewardId);
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.rewards = rewards;
        saveLocalData(local);
      }
      return { rewards };
    });
  },

  saveReflection: async (input) => {
    const item = await StepwiseBridge.saveReflection(input);
    set((s) => {
      const reflections = [item, ...s.reflections];
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.reflections = reflections;
        saveLocalData(local);
      }
      return { reflections };
    });
  },

  createReminder: async (input) => {
    const created = await StepwiseBridge.createReminder(input);
    set((s) => ({ reminders: [...s.reminders, created] }));
  },

  updateReminder: async (reminderId, input) => {
    await StepwiseBridge.updateReminder(reminderId, input);
    set((s) => {
      const reminders = s.reminders.map((r) =>
        r.id === reminderId
          ? {
              ...r,
              taskId: input.taskId,
              title: input.title.trim(),
              kind: input.kind,
              triggerAt: input.triggerAt,
              recurrenceRule: input.recurrenceRule,
              snoozedUntil: null,
              status: 'Scheduled' as const,
              deliveryState: 'Pending' as const,
              lastDeliveryError: null,
            }
          : r,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.reminders = reminders;
        saveLocalData(local);
      }
      return { reminders };
    });
  },

  snoozeReminder: async (reminderId, minutes) => {
    const snoozedUntil = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    await StepwiseBridge.snoozeReminder(reminderId, snoozedUntil);
    set((s) => {
      const reminders = s.reminders.map((r) =>
        r.id === reminderId
          ? { ...r, status: 'Snoozed' as const, triggerAt: snoozedUntil, snoozedUntil }
          : r,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.reminders = reminders;
        saveLocalData(local);
      }
      return { reminders };
    });
  },

  cancelReminder: async (reminderId) => {
    await StepwiseBridge.cancelReminder(reminderId);
    set((s) => {
      const reminders = s.reminders.map((r) =>
        r.id === reminderId ? { ...r, status: 'Cancelled' as const } : r,
      );
      if (!isTauriRuntime()) {
        const local = loadLocalData();
        local.reminders = reminders;
        saveLocalData(local);
      }
      return { reminders };
    });
  },

  reconcileReminders: async () => {
    const report = await StepwiseBridge.reconcileReminders();
    const reminders = await StepwiseBridge.listReminders();
    set({ reminders });
    return report;
  },

  refreshBackups: async () => {
    const backups = await StepwiseBridge.listBackups();
    set({ backups });
  },

  restoreBackup: async (backupPath) => {
    const preRestorePath = await StepwiseBridge.restoreBackup(backupPath);
    await get().initialize();
    return preRestorePath;
  },

  updateGuardianSettings: async (settings) => {
    await StepwiseBridge.updateGuardianSettings(settings);
    set({ guardianSettings: settings });
  },

  toggleGamingMode: async () => {
    const next = !get().telemetry.gamingModeActive;
    await StepwiseBridge.setGamingMode(next);
    set((s) => ({
      telemetry: { ...s.telemetry, gamingModeActive: next },
    }));
  },

  refreshTelemetry: async () => {
    const telemetry = await StepwiseBridge.getSystemTelemetry();
    set({ telemetry });
  },

  getPendingSuggestions: () => {
    const { tasks, dismissedSuggestionIds } = get();
    return evaluateBacklogSuggestions(tasks).filter((s) => !dismissedSuggestionIds.includes(s.id));
  },

  getRecommendedTask: () => {
    const { tasks, availableMinutes, currentEnergy } = get();
    return recommendNextTask(tasks, availableMinutes, currentEnergy);
  },
}));
