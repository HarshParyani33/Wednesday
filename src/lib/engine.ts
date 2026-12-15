import type { EnergyLevel, Priority, PrioritySuggestion, Task } from '../types/stepwise';

const PRIORITY_WEIGHT: Record<Priority, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Urgent: 4,
};

/**
 * Evaluates tasks and produces user-reviewable priority suggestions.
 * Never mutates task priority directly.
 * Old tasks without deadlines never become Urgent solely because of age.
 */
export function evaluateBacklogSuggestions(
  tasks: Task[],
  now: Date = new Date(),
): PrioritySuggestion[] {
  const suggestions: PrioritySuggestion[] = [];

  for (const task of tasks) {
    if (task.status === 'Completed' || task.status === 'Archived' || task.status === 'Blocked') {
      continue;
    }

    const conditions: string[] = [];
    let suggested: Priority | null = null;

    if (task.deadline) {
      const deadlineMs = Date.parse(task.deadline);
      if (!Number.isNaN(deadlineMs)) {
        const hoursLeft = Math.round((deadlineMs - now.getTime()) / (1000 * 60 * 60));
        if (hoursLeft <= 24 && task.priority !== 'Urgent') {
          conditions.push(`Deadline is within ${Math.max(hoursLeft, 0)}h`);
          suggested = 'Urgent';
        } else if (hoursLeft <= 72 && PRIORITY_WEIGHT[task.priority] < PRIORITY_WEIGHT.High) {
          conditions.push('Deadline is within 3 days');
          suggested = 'High';
        }
      }
    }

    if (task.postponementCount >= 3 && task.priority === 'Low') {
      conditions.push(`Postponed ${task.postponementCount} times`);
      if (!suggested) {
        suggested = 'Medium';
      }
    }

    if (!task.deadline && task.priority === 'Low') {
      const updatedMs = Date.parse(task.updatedAt);
      if (!Number.isNaN(updatedMs)) {
        const inactiveDays = Math.floor((now.getTime() - updatedMs) / (1000 * 60 * 60 * 24));
        if (inactiveDays >= 14) {
          conditions.push(`Inactive for ${inactiveDays} days`);
          if (!suggested) {
            suggested = 'Medium';
          }
        }
      }
    }

    if (suggested && suggested !== task.priority) {
      suggestions.push({
        id: `sug-${task.id}`,
        taskId: task.id,
        taskTitle: task.title,
        currentPriority: task.priority,
        suggestedPriority: suggested,
        explanation: `Suggested raising priority from ${task.priority} to ${suggested} (${conditions.join('; ')}).`,
        supportingConditions: conditions,
        status: 'Pending',
        createdAt: now.toISOString(),
      });
    }
  }

  return suggestions;
}

/**
 * Recommends the best next actionable task for the user's current available time and energy.
 */
export function recommendNextTask(
  tasks: Task[],
  availableMinutes: number,
  energy: EnergyLevel,
  now: Date = new Date(),
): Task | null {
  const completedIds = new Set(tasks.filter((t) => t.status === 'Completed').map((t) => t.id));

  const candidates = tasks.filter((t) => {
    if (t.status === 'Completed' || t.status === 'Archived' || t.status === 'Blocked') {
      return false;
    }
    if (t.dependsOnTaskId && !completedIds.has(t.dependsOnTaskId)) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) {
    return null;
  }

  let best: Task | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const task of candidates) {
    let score = PRIORITY_WEIGHT[task.priority] * 10;

    if (task.scheduleBucket === 'MustDo') score += 25;
    else if (task.scheduleBucket === 'WouldLikeToDo') score += 10;

    if (task.estimatedMinutes !== null) {
      score += task.estimatedMinutes <= availableMinutes ? 15 : -15;
    }

    if (task.energyRequirement === energy) {
      score += 12;
    } else if (energy === 'Low' && task.energyRequirement === 'High') {
      score -= 20;
    }

    if (task.deadline) {
      const deadlineMs = Date.parse(task.deadline);
      if (!Number.isNaN(deadlineMs)) {
        const hoursLeft = (deadlineMs - now.getTime()) / (1000 * 60 * 60);
        if (hoursLeft <= 24) score += 35;
        else if (hoursLeft <= 72) score += 15;
      }
    }

    if (task.postponementCount > 0) {
      score += Math.min(task.postponementCount * 3, 15);
    }

    if (score > bestScore) {
      bestScore = score;
      best = task;
    }
  }

  return best;
}
