import { describe, expect, it } from 'vitest';
import { minutesInRange, topicProgress, weekRange, weeklyHistory } from './study';

describe('study helpers', () => {
  it('computes week range for Sunday and Monday starts', () => {
    expect(weekRange('2026-03-04', 0)).toEqual({ start: '2026-03-01', end: '2026-03-07' });
    expect(weekRange('2026-03-04', 1)).toEqual({ start: '2026-03-02', end: '2026-03-08' });
  });

  it('sums minutes in range and builds weekly history', () => {
    const sessions = [
      { date: '2026-03-02', minutes: 60 },
      { date: '2026-03-04', minutes: 30 },
      { date: '2026-02-25', minutes: 120 },
    ];
    expect(minutesInRange(sessions, '2026-03-01', '2026-03-07')).toBe(90);
    const hist = weeklyHistory(sessions, 2, 0, '2026-03-04');
    expect(hist.map((h) => h.minutes)).toEqual([120, 90]);
    expect(hist.map((h) => h.hours)).toEqual([2, 1.5]);
  });

  it('computes topic progress', () => {
    expect(topicProgress([{ done: true }, { done: false }, { done: true }])).toEqual({ done: 2, total: 3, pct: 67 });
    expect(topicProgress([])).toEqual({ done: 0, total: 0, pct: 0 });
  });
});
