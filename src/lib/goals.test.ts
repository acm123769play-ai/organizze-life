import { describe, expect, it } from 'vitest';
import { goalProgress, suggestTerm } from './goals';

describe('goals helpers', () => {
  it('computes progress from subtasks or manual value', () => {
    expect(
      goalProgress({
        completed: false,
        progressMode: 'subtasks',
        progress: 0,
        subtasks: [
          { id: '1', title: 'A', done: true, milestone: false },
          { id: '2', title: 'B', done: false, milestone: true },
        ],
      }),
    ).toBe(50);

    expect(goalProgress({ completed: true, progressMode: 'manual', progress: 40, subtasks: [] })).toBe(100);
    expect(goalProgress({ completed: false, progressMode: 'manual', progress: 72, subtasks: [] })).toBe(72);
  });

  it('suggests term based on deadline distance', () => {
    expect(suggestTerm('2026-01-01', '2026-02-15')).toBe('short');
    expect(suggestTerm('2026-01-01', '2026-08-01')).toBe('medium');
    expect(suggestTerm('2026-01-01', '2028-01-01')).toBe('long');
  });
});
