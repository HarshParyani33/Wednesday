import { create } from 'zustand';
import { isTauriRuntime, loadLocalData, saveLocalData, StepwiseBridge } from '../lib/bridge';
import { evaluateBacklogSuggestions, recommendNextTask } from '../lib/engine';
import type {
  AppSection,
  CreateTaskInput,
  EnergyLevel,
  Goal,
  Priority,
  PrioritySuggestion,
  Reflection,
  Reminder,
  ScheduleBucket,
  SystemTelemetry,
  Task,
  TaskStatus,
} from '../types/stepwise';

interface StepwiseState {
  tasks: Task[];
  goals: Goal[];
  reminders: Reminder[];
  reflections: Reflection[];
  dismissedSuggestionIds: string[];
  activeSection: AppSection;
  widgetCompact: boolean;
  theme: 'dark' | 'light';
  availableMinutes: number;
  currentEnergy: EnergyLevel;
  telemetry: SystemTelemetry;
  initialized: boolean;

  initialize: () => Promise<void>;
  setActiveSection: (section: AppSection) => void;
  toggleWidgetCompact: () => void;
  toggleTheme: () => void;
  setAvailableMinutes: (minutes: number) => void;
  setCurrentEnergy: (energy: EnergyLevel) => void;
  addTask: (input: CreateTaskInput) => Promise<void>;
  updateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  updateTaskBucket: (taskId: string, bucket: ScheduleBucket | null) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  postponeTask: (taskId: string) => void;
  acceptSuggestion: (suggestion: PrioritySuggestion) => Promise<void>;
  rejectSuggestion: (suggestionId: string) => void;
  addGoal: (title: string, description: string) => void;
  saveReflection: (reflection: Omit<Reflection, 'id' | 'createdAt' | 'updatedAt'>) => void;
  toggleGamingMode: () => Promise<void>;
  refreshTelemetry: () => Promise<void>;
  getPendingSuggestions: () => PrioritySuggestion[];
  getRecommendedTask: () => Task | null;
}

export const useStepwiseStore = create<StepwiseState>((set, get) => ({
  tasks: [],
  goals: [],
  reminders: [],
  reflections: [],
  dismissedSuggestionIds: [],
  activeSection: 'home',
  widgetCompact: false,
  theme: 'dark',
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
  initialized: false,

  initialize: async () => {
    const [tasks, goals, reminders, reflections, telemetry] = await Promise.all([
      StepwiseBridge.listTasks(),
      StepwiseBridge.listGoals(),
      StepwiseBridge.listReminders(),
      StepwiseBridge.listReflections(),
      StepwiseBridge.getSystemTelemetry(),
    ]);
    set({ tasks, goals, reminders, reflections, telemetry, initialized: true });
  },

  setActiveSection: (section) => set({ activeSection: section }),
  toggleWidgetCompact: () => set((s) => ({ widgetCompact: !s.widgetCompact })),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
  setAvailableMinutes: (minutes) => set({ availableMinutes: minutes }),
  setCurrentEnergy: (energy) => set({ currentEnergy: energy }),

  addTask: async (input) => {
    const created = await StepwiseBridge.createTask(input);
    set((s) => ({ tasks: [created, ...s.tasks] }));
  },

  updateTaskStatus: async (taskId, status) => {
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

  updateTaskBucket: (taskId, bucket) => {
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

  toggleSubtask: (taskId, subtaskId) => {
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

  postponeTask: (taskId) => {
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

  rejectSuggestion: (suggestionId) => {
    set((s) => ({
      dismissedSuggestionIds: [...s.dismissedSuggestionIds, suggestionId],
    }));
  },

  addGoal: (title, description) => {
    const now = new Date().toISOString();
    const goal: Goal = {
      id: crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      targetDate: null,
      archived: false,
      taskIds: [],
      createdAt: now,
      updatedAt: now,
    };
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

  saveReflection: (input) => {
    const now = new Date().toISOString();
    const item: Reflection = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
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
