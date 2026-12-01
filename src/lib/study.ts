import { addDays, endOfWeek, format, parseISO, startOfWeek, subWeeks } from 'date-fns';
import { toISODate, today } from './dates';
import type { StudySession, Topic } from '@/types';

export function weekRange(dateISO: string, weekStartsOn: 0 | 1): { start: string; end: string } {
  const d = parseISO(dateISO);
  return {
    start: toISODate(startOfWeek(d, { weekStartsOn })),
    end: toISODate(endOfWeek(d, { weekStartsOn })),
  };
}

export function minutesInRange(sessions: Pick<StudySession, 'date' | 'minutes'>[], from: string, to: string): number {
  return sessions.reduce((acc, s) => (s.date >= from && s.date <= to ? acc + s.minutes : acc), 0);
}

export function topicProgress(topics: Pick<Topic, 'done'>[]): { done: number; total: number; pct: number } {
  const total = topics.length;
  const done = topics.filter((t) => t.done).length;
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) };
}

export interface StudyHistoryPoint {
  weekStart: string;
  label: string;
  minutes: number;
  hours: number;
}

export function weeklyHistory(
  sessions: Pick<StudySession, 'date' | 'minutes'>[],
  weeks: number,
  weekStartsOn: 0 | 1,
  asOf = today(),
): StudyHistoryPoint[] {
  const currentStart = startOfWeek(parseISO(asOf), { weekStartsOn });
  const out: StudyHistoryPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = subWeeks(currentStart, i);
    const we = addDays(ws, 6);
    const from = toISODate(ws);
    const to = toISODate(we);
    const minutes = minutesInRange(sessions, from, to);
    out.push({
      weekStart: from,
      label: format(ws, 'dd/MM'),
      minutes,
      hours: Math.round((minutes / 60) * 10) / 10,
    });
  }
  return out;
}
