import { addMonthsISO, monthKey, today } from './dates';
import { sum } from './money';
import type { Account, Transaction } from '@/types';

/** Signed amount: income positive, expense negative. */
export function signed(t: Pick<Transaction, 'type' | 'amount'>): number {
  return t.type === 'income' ? t.amount : -t.amount;
}

export interface MonthSummary {
  income: number;
  expense: number;
  balance: number;
  pendingIncome: number;
  pendingExpense: number;
}

/** Totals for a month (yyyy-MM). Includes both paid and scheduled items; pending values are reported separately. */
export function monthSummary(transactions: Transaction[], key: string): MonthSummary {
  const inMonth = transactions.filter((t) => monthKey(t.date) === key);
  const income = sum(inMonth.filter((t) => t.type === 'income').map((t) => t.amount));
  const expense = sum(inMonth.filter((t) => t.type === 'expense').map((t) => t.amount));
  const pendingIncome = sum(inMonth.filter((t) => t.type === 'income' && !t.paid).map((t) => t.amount));
  const pendingExpense = sum(inMonth.filter((t) => t.type === 'expense' && !t.paid).map((t) => t.amount));
  return { income, expense, balance: income - expense, pendingIncome, pendingExpense };
}

/**
 * Available balance = sum of account initial balances + all PAID transactions dated up to `asOf`.
 */
export function availableBalance(accounts: Account[], transactions: Transaction[], asOf = today()): number {
  const initial = sum(accounts.filter((a) => !a.archived).map((a) => a.initialBalance));
  const archivedIds = new Set(accounts.filter((a) => a.archived).map((a) => a.id));
  const moves = sum(
    transactions
      .filter((t) => t.paid && t.date <= asOf && !(t.accountId && archivedIds.has(t.accountId)))
      .map(signed),
  );
  return initial + moves;
}

export function accountBalance(account: Account, transactions: Transaction[], asOf = today()): number {
  return (
    account.initialBalance +
    sum(transactions.filter((t) => t.accountId === account.id && t.paid && t.date <= asOf).map(signed))
  );
}

export interface ForecastPoint {
  month: string; // yyyy-MM
  income: number;
  expense: number;
  endBalance: number;
}

/**
 * Projected end-of-month balances for the next `months` months, starting with the current one.
 * Starts from the available balance today and adds every not-yet-counted transaction:
 * - paid transactions dated in the future
 * - unpaid (scheduled) transactions, including overdue ones (assumed to settle this month)
 */
export function forecast(accounts: Account[], transactions: Transaction[], months = 6, asOf = today()): ForecastPoint[] {
  let running = availableBalance(accounts, transactions, asOf);
  const currentKey = monthKey(asOf);
  const pending = transactions.filter((t) => !t.paid || t.date > asOf);
  const points: ForecastPoint[] = [];
  for (let i = 0; i < months; i++) {
    const key = monthKey(addMonthsISO(currentKey + '-01', i));
    const items = pending.filter((t) => {
      const k = monthKey(t.date);
      return i === 0 ? k <= key : k === key;
    });
    const income = sum(items.filter((t) => t.type === 'income').map((t) => t.amount));
    const expense = sum(items.filter((t) => t.type === 'expense').map((t) => t.amount));
    running += income - expense;
    points.push({ month: key, income, expense, endBalance: running });
  }
  return points;
}
