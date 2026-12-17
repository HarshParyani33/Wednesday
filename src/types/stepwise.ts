import { z } from 'zod';

export const PrioritySchema = z.enum(['Low', 'Medium', 'High', 'Urgent']);
export type Priority = z.infer<typeof PrioritySchema>;

export const TaskStatusSchema = z.enum([
  'Inbox',
  'Planned',
  'InProgress',
  'Completed',
  'Archived',
  'Blocked',
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const ScheduleBucketSchema = z.enum(['MustDo', 'WouldLikeToDo', 'IfIHaveEnergy']);
export type ScheduleBucket = z.infer<typeof ScheduleBucketSchema>;

export const EnergyLevelSchema = z.enum(['Low', 'Medium', 'High']);
export type EnergyLevel = z.infer<typeof EnergyLevelSchema>;

export const SubtaskSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  title: z.string(),
  completed: z.boolean(),
  sortOrder: z.number(),
  createdAt: z.string(),
});
export type Subtask = z.infer<typeof SubtaskSchema>;

export const TaskSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string(),
  instructions: z.string(),
  categoryId: z.string().nullable(),
  priority: PrioritySchema,
  status: TaskStatusSchema,
  scheduleBucket: ScheduleBucketSchema.nullable(),
  deadline: z.string().nullable(),
  plannedDate: z.string().nullable(),
  estimatedMinutes: z.number().int().positive().nullable(),
  energyRequirement: EnergyLevelSchema,
  notes: z.string(),
  postponementCount: z.number().int().nonnegative(),
  dependsOnTaskId: z.string().nullable(),
  timeSpentMinutes: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
  subtasks: z.array(SubtaskSchema),
});
export type Task = z.infer<typeof TaskSchema>;

export interface CreateTaskInput {
  title: string;
  description?: string;
  instructions?: string;
  priority?: Priority;
  status?: TaskStatus;
  scheduleBucket?: ScheduleBucket | null;
  deadline?: string | null;
  plannedDate?: string | null;
  estimatedMinutes?: number | null;
  energyRequirement?: EnergyLevel;
  notes?: string;
}

export interface UpdateTaskInput {
  title: string;
  instructions: string;
  notes: string;
  priority: Priority;
  energyRequirement: EnergyLevel;
  estimatedMinutes: number | null;
  plannedDate: string | null;
}

export interface PrioritySuggestion {
  id: string;
  taskId: string;
  taskTitle: string;
  currentPriority: Priority;
  suggestedPriority: Priority;
  explanation: string;
  supportingConditions: string[];
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Rescheduled';
  createdAt: string;
}

export type GoalDurationType = 'Daily' | 'Weekly' | 'Monthly' | 'Custom';

export interface Goal {
  id: string;
  title: string;
  description: string;
  durationType: GoalDurationType;
  targetValue: number;
  unit: string;
  startDate: string | null;
  targetDate: string | null;
  completed: boolean;
  archived: boolean;
  taskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateGoalInput {
  title: string;
  description: string;
  durationType: GoalDurationType;
  targetValue: number;
  unit: string;
  startDate: string | null;
  targetDate: string | null;
}

export interface Reward {
  id: string;
  goalId: string | null;
  title: string;
  description: string;
  budget: string;
  criteria: string;
  claimed: boolean;
  claimedAt: string | null;
  createdAt: string;
}

export interface CreateRewardInput {
  goalId: string | null;
  title: string;
  description: string;
  budget: string;
  criteria: string;
}

export interface AppPreferences {
  theme: 'dark' | 'light';
  onboardingCompleted: boolean;
  widgetAlwaysOnTop: boolean;
  widgetX: number | null;
  widgetY: number | null;
  launchOnStartup: boolean;
}

export interface Reminder {
  id: string;
  taskId: string | null;
  title: string;
  kind: 'OneTime' | 'Recurring' | 'Deadline' | 'FollowUp';
  triggerAt: string;
  recurrenceRule: string | null;
  snoozedUntil: string | null;
  status: 'Scheduled' | 'Fired' | 'Snoozed' | 'Cancelled';
  lastFiredAt: string | null;
  createdAt: string;
  syncState?: 'Synced' | 'PendingRegister' | 'PendingCancel' | 'SyncFailed';
  lastSyncError?: string | null;
  deliveryState?: 'Pending' | 'DeliveryAttempted' | 'Delivered' | 'Failed';
  lastDeliveryError?: string | null;
}

export interface ReconcileReport {
  synced: number;
  cancelled: number;
  failures: string[];
}

export interface Reflection {
  id: string;
  weekStart: string;
  accomplished: string;
  difficult: string;
  postponed: string;
  worked: string;
  improve: string;
  createdAt: string;
  updatedAt: string;
}

export const RecurrenceRuleSchema = z.enum(['hourly', 'daily', 'weekly']);
export type RecurrenceRule = z.infer<typeof RecurrenceRuleSchema>;

export const CreateReminderInputSchema = z
  .object({
    taskId: z.string().nullable(),
    title: z.string().trim().min(1, 'Reminder title is required'),
    kind: z.enum(['OneTime', 'Recurring', 'Deadline', 'FollowUp']),
    triggerAt: z.string().min(1),
    recurrenceRule: RecurrenceRuleSchema.nullable(),
  })
  .refine((data) => data.kind !== 'Recurring' || data.recurrenceRule !== null, {
    message: 'Recurring reminders require hourly, daily, or weekly rule',
  });

export interface CreateReminderInput {
  taskId: string | null;
  title: string;
  kind: 'OneTime' | 'Recurring' | 'Deadline' | 'FollowUp';
  triggerAt: string;
  recurrenceRule: RecurrenceRule | null;
}

export type UpdateReminderInput = CreateReminderInput;

export interface GuardianSettings {
  lowMemoryEnterMb: number;
  lowMemoryExitMb: number;
  criticalEnterMb: number;
  criticalSustainedSamples: number;
  sampleIntervalSecs: number;
}

export type GuardianState = 'Normal' | 'LowMemory' | 'Critical';

export interface SystemTelemetry {
  availableRamMb: number;
  totalRamMb: number;
  memoryLoadPercent: number;
  processWorkingSetMb: number;
  processPrivateMb: number;
  guardianState: GuardianState;
  gamingModeActive: boolean;
  detectedGameProcess: string | null;
}

export type AppSection =
  'home' | 'tasks' | 'backlog' | 'scheduler' | 'goals' | 'progress' | 'settings';
