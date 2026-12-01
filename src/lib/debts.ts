import { addMonthsISO, today } from './dates';
import { sum } from './money';
import type { Debt, DebtPayment, DebtStatus } from '@/types';

export interface DebtComputed {
  totalPaid: number;
  outstanding: number; // cents, never negative
  paidInstallments: number; // installments fully covered by payments
  remainingInstallments: number;
  nextDueDate: string | null;
  overdueInstallments: number;
  status: DebtStatus;
  progress: number; // 0-100 (% of starting balance paid)
  payoffDate: string | null;
  lastPaymentDate: string | null;
}

/** Due date of installment n (1-based). Installments are monthly from firstDueDate. */
export function installmentDueDate(debt: Pick<Debt, 'firstDueDate'>, n: number): string {
  return addMonthsISO(debt.firstDueDate, n - 1);
}

/**
 * Months needed to pay `balance` with monthly payment `payment` at monthly rate `ratePct` (%).
 * Returns Infinity when the payment does not cover the interest.
 */
export function monthsToPayoff(balance: number, payment: number, ratePct?: number | null): number {
  if (balance <= 0) return 0;
  if (payment <= 0) return Infinity;
  const r = (ratePct ?? 0) / 100;
  if (r <= 0) return Math.ceil(balance / payment);
  const interest = balance * r;
  if (payment <= interest) return Infinity;
  return Math.ceil(-Math.log(1 - (r * balance) / payment) / Math.log(1 + r));
}

export function computeDebt(debt: Debt, payments: DebtPayment[], asOf = today()): DebtComputed {
  const own = payments.filter((p) => p.debtId === debt.id);
  const totalPaid = sum(own.map((p) => p.amount));
  const outstanding = Math.max(0, debt.startingBalance - totalPaid);

  // Installments already settled before the debt was registered in the app
  const alreadyPaidBefore =
    debt.installmentAmount > 0
      ? Math.max(0, Math.min(debt.totalInstallments, debt.totalInstallments - Math.ceil(debt.startingBalance / debt.installmentAmount)))
      : 0;
  const coveredByPayments = debt.installmentAmount > 0 ? Math.floor(totalPaid / debt.installmentAmount) : 0;
  let paidInstallments = Math.min(debt.totalInstallments, alreadyPaidBefore + coveredByPayments);
  if (outstanding === 0) paidInstallments = debt.totalInstallments;
  const remainingInstallments = Math.max(0, debt.totalInstallments - paidInstallments);

  let nextDueDate: string | null = null;
  let overdueInstallments = 0;
  if (outstanding > 0) {
    // When installments are exhausted but balance remains (e.g. interest), the next due date is the month after the last one.
    const nextN = paidInstallments + 1;
    nextDueDate = installmentDueDate(debt, nextN);
    const lastN = Math.max(debt.totalInstallments, nextN);
    for (let n = nextN; n <= lastN && installmentDueDate(debt, n) < asOf; n++) overdueInstallments++;
  }

  let status: DebtStatus;
  if (outstanding === 0) status = 'paid';
  else if (overdueInstallments > 0) status = 'overdue';
  else if (totalPaid > 0 || alreadyPaidBefore > 0) status = 'in_progress';
  else status = 'pending';

  const progress = debt.startingBalance > 0 ? Math.min(100, Math.round((totalPaid / debt.startingBalance) * 100)) : 100;

  let payoffDate: string | null = null;
  if (outstanding === 0) {
    payoffDate = own.length ? own.map((p) => p.date).sort().at(-1)! : null;
  } else if (nextDueDate) {
    const m = monthsToPayoff(outstanding, debt.installmentAmount, debt.interestRate);
    payoffDate = Number.isFinite(m) ? addMonthsISO(nextDueDate, Math.max(0, m - 1)) : null;
  }

  const lastPaymentDate = own.length ? own.map((p) => p.date).sort().at(-1)! : null;

  return {
    totalPaid,
    outstanding,
    paidInstallments,
    remainingInstallments,
    nextDueDate,
    overdueInstallments,
    status,
    progress,
    payoffDate,
    lastPaymentDate,
  };
}

/** Upcoming (unpaid) installment due dates for the calendar, within [from, to]. */
export function upcomingInstallments(debt: Debt, computed: DebtComputed, from: string, to: string) {
  const out: { n: number; date: string; amount: number }[] = [];
  if (computed.outstanding <= 0) return out;
  let remaining = computed.outstanding;
  const last = Math.max(debt.totalInstallments, computed.paidInstallments + 1);
  for (let n = computed.paidInstallments + 1; n <= last && remaining > 0; n++) {
    const date = installmentDueDate(debt, n);
    const amount = Math.min(debt.installmentAmount, remaining);
    remaining -= amount;
    if (date > to) break;
    if (date >= from) out.push({ n, date, amount });
  }
  return out;
}

export const DEBT_STATUS_LABEL: Record<DebtStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em andamento',
  overdue: 'Atrasada',
  paid: 'Paga',
};
