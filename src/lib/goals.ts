import { daysBetween } from './dates';
import type { Goal, GoalTerm } from '@/types';

export function goalProgress(goal: Pick<Goal, 'completed' | 'progressMode' | 'progress' | 'subtasks'>): number {
  if (goal.completed) return 100;
  if (goal.progressMode === 'subtasks') {
    if (goal.subtasks.length === 0) return 0;
    const done = goal.subtasks.filter((s) => s.done).length;
    return Math.round((done / goal.subtasks.length) * 100);
  }
  return Math.max(0, Math.min(100, Math.round(goal.progress)));
}

export function suggestTerm(startDate: string, deadline?: string | null): GoalTerm {
  if (!deadline) return 'medium';
  const days = daysBetween(startDate, deadline);
  if (days <= 90) return 'short';
  if (days <= 365) return 'medium';
  return 'long';
}
