import { describe, expect, it } from 'vitest';
import { evaluateBacklogSuggestions, recommendNextTask } from '../lib/engine';
import type { Task } from '../types/stepwise';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't-1',
    title: 'Sample task',
    description: '',
    instructions: 'Do step 1',
    categoryId: null,
    priority: 'Low',
    status: 'Planned',
    scheduleBucket: 'MustDo',
    deadline: null,
    plannedDate: null,
    estimatedMinutes: 20,
    energyRequirement: 'Low',
    notes: '',
    postponementCount: 0,
    dependsOnTaskId: null,
    timeSpentMinutes: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    subtasks: [],
    ...overrides,
  };
}

describe('Smart Backlog & Next-Step Engine', () => {
  it('never promotes old tasks without deadlines to Urgent', () => {
    const oldTask = makeTask({
      priority: 'Low',
      deadline: null,
      updatedAt: '2025-01-01T00:00:00Z',
    });
    const suggestions = evaluateBacklogSuggestions([oldTask], new Date('2026-12-15T12:00:00Z'));
    expect(suggestions.every((s) => s.suggestedPriority !== 'Urgent')).toBe(true);
  });

  it('suggests Urgent when deadline is within 24 hours', () => {
    const now = new Date('2026-12-15T12:00:00Z');
    const dueSoon = makeTask({
      priority: 'Medium',
      deadline: '2026-12-15T20:00:00Z',
    });
    const suggestions = evaluateBacklogSuggestions([dueSoon], now);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.suggestedPriority).toBe('Urgent');
  });

  it('respects task dependencies in recommendNextTask', () => {
    const blocker = makeTask({ id: 'blocker', title: 'Blocker', status: 'Planned' });
    const blocked = makeTask({
      id: 'blocked',
      title: 'Blocked',
      priority: 'Urgent',
      dependsOnTaskId: 'blocker',
    });
    const next = recommendNextTask([blocker, blocked], 60, 'Medium');
    expect(next?.id).toBe('blocker');
  });
});
