import { addDays, addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns';

/** Local date as yyyy-MM-dd */
export function toISODate(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

export function today(): string {
  return toISODate(new Date());
}

/** Parse yyyy-MM-dd as a LOCAL date (not UTC). */
export function parseDate(s: string): Date {
  return parseISO(s);
}

export function monthKey(s: string): string {
  return s.slice(0, 7); // yyyy-MM
}

export function currentMonthKey(): string {
  return today().slice(0, 7);
}

export function monthRange(key: string): { start: string; end: string } {
  const d = parseISO(key + '-01');
  return { start: toISODate(startOfMonth(d)), end: toISODate(endOfMonth(d)) };
}

export function shiftMonthKey(key: string, delta: number): string {
  return format(addMonths(parseISO(key + '-01'), delta), 'yyyy-MM');
}

/**
 * Add months keeping the day-of-month when possible (Jan 31 + 1 month = Feb 28/29).
 */
export function addMonthsISO(s: string, n: number): string {
  return toISODate(addMonths(parseISO(s), n));
}

export function addDaysISO(s: string, n: number): string {
  return toISODate(addDays(parseISO(s), n));
}

export function isValidISODate(s: string | undefined | null): boolean {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseISO(s);
  return !isNaN(d.getTime()) && toISODate(d) === s;
}

export function daysBetween(a: string, b: string): number {
  const ms = parseISO(b).getTime() - parseISO(a).getTime();
  return Math.round(ms / 86400000);
}

export function minutesToLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}
