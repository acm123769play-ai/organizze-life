import { addMonthsISO, monthKey, today } from './dates';
import { sum } from './money';
import type { Category, Debt, DebtPayment, DebtStatus, Transaction } from '@/types';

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

export interface DebtMatrixCell {
  amount: number;
  paidAmount: number;
  pendingAmount: number;
  txIds: string[];
  allPaid: boolean;
  overdue: boolean;
}

export interface DebtMatrixRow {
  id: string;
  label: string;
  source: 'card' | 'contract';
  debtId?: string;
  byMonth: Record<string, DebtMatrixCell>;
  totalWindow: number;
  totalAll: number;
  totalPaid: number;
  outstanding: number;
  payoffMonth: string | null;
  progress: number;
}

export interface DebtMatrixMonthTotal {
  month: string;
  total: number;
  paid: number;
  pending: number;
  remainingAfter: number;
}

export interface DebtMatrix {
  months: string[];
  rows: DebtMatrixRow[];
  monthTotals: DebtMatrixMonthTotal[];
  totalOutstanding: number;
  totalPaid: number;
  totalAll: number;
  currentMonthTotal: number;
  currentMonthPending: number;
  payoffMonth: string | null;
}

export function isDebtTransaction(t: Transaction, debtCatIds: Set<string>): boolean {
  if (t.type !== 'expense') return false;
  if (t.debtPaymentId) return false;
  if (t.categoryId && debtCatIds.has(t.categoryId)) return true;
  if (t.paymentMethod === 'credit') return true;
  const d = t.description.toLowerCase();
  return d.includes('cartão') || d.includes('empréstimo') || d.includes('financiamento');
}

export function buildDebtMatrix(
  debts: Debt[],
  payments: DebtPayment[],
  transactions: Transaction[],
  categories: Category[],
  startMonth: string,
  monthCount = 12,
  asOf = today(),
): DebtMatrix {
  const months: string[] = [];
  for (let i = 0; i < monthCount; i++) {
    months.push(monthKey(addMonthsISO(`${startMonth}-01`, i)));
  }
  const monthSet = new Set(months);
  const currentMk = monthKey(asOf);

  const debtCatIds = new Set(
    categories
      .filter((c) => c.kind === 'expense' && c.name.toLowerCase().includes('dívida'))
      .map((c) => c.id),
  );

  const rows: DebtMatrixRow[] = [];

  // 1. Automatic rows from credit card / debt transactions
  const cardGroups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (!isDebtTransaction(t, debtCatIds)) continue;
    const label = t.description.trim() || 'Cartão / Dívida';
    const arr = cardGroups.get(label) ?? [];
    arr.push(t);
    cardGroups.set(label, arr);
  }

  for (const [label, txs] of cardGroups.entries()) {
    const byMonth: Record<string, DebtMatrixCell> = {};
    let totalAll = 0;
    let totalPaid = 0;
    let outstanding = 0;
    let lastUnpaidMonth: string | null = null;

    for (const t of txs) {
      const mk = monthKey(t.date);
      totalAll += t.amount;
      if (t.paid) totalPaid += t.amount;
      else {
        outstanding += t.amount;
        if (!lastUnpaidMonth || mk > lastUnpaidMonth) lastUnpaidMonth = mk;
      }
      if (!monthSet.has(mk)) continue;
      const cell = byMonth[mk] ?? {
        amount: 0,
        paidAmount: 0,
        pendingAmount: 0,
        txIds: [],
        allPaid: true,
        overdue: false,
      };
      cell.amount += t.amount;
      if (t.paid) cell.paidAmount += t.amount;
      else {
        cell.pendingAmount += t.amount;
        cell.allPaid = false;
        if (t.date < asOf) cell.overdue = true;
      }
      cell.txIds.push(t.id);
      byMonth[mk] = cell;
    }

    const totalWindow = sum(Object.values(byMonth).map((c) => c.amount));
    const progress = totalAll > 0 ? Math.round((totalPaid / totalAll) * 100) : 100;
    rows.push({
      id: `card:${label}`,
      label,
      source: 'card',
      byMonth,
      totalWindow,
      totalAll,
      totalPaid,
      outstanding,
      payoffMonth: outstanding === 0 ? null : lastUnpaidMonth,
      progress,
    });
  }

  // 2. Formal debt contracts
  for (const debt of debts) {
    const computed = computeDebt(debt, payments, asOf);
    const byMonth: Record<string, DebtMatrixCell> = {};

    const ownPayments = payments.filter((p) => p.debtId === debt.id);
    for (const p of ownPayments) {
      const mk = monthKey(p.date);
      if (!monthSet.has(mk)) continue;
      const cell = byMonth[mk] ?? {
        amount: 0,
        paidAmount: 0,
        pendingAmount: 0,
        txIds: [],
        allPaid: true,
        overdue: false,
      };
      cell.amount += p.amount;
      cell.paidAmount += p.amount;
      byMonth[mk] = cell;
    }

    const upcoming = upcomingInstallments(debt, computed, `${months[0]}-01`, `${months[months.length - 1]}-31`);
    for (const inst of upcoming) {
      const mk = monthKey(inst.date);
      if (!monthSet.has(mk)) continue;
      const cell = byMonth[mk] ?? {
        amount: 0,
        paidAmount: 0,
        pendingAmount: 0,
        txIds: [],
        allPaid: true,
        overdue: false,
      };
      cell.amount += inst.amount;
      cell.pendingAmount += inst.amount;
      cell.allPaid = false;
      if (inst.date < asOf) cell.overdue = true;
      byMonth[mk] = cell;
    }

    const totalWindow = sum(Object.values(byMonth).map((c) => c.amount));
    rows.push({
      id: `debt:${debt.id}`,
      label: debt.creditor,
      source: 'contract',
      debtId: debt.id,
      byMonth,
      totalWindow,
      totalAll: debt.startingBalance,
      totalPaid: computed.totalPaid,
      outstanding: computed.outstanding,
      payoffMonth: computed.payoffDate ? monthKey(computed.payoffDate) : null,
      progress: computed.progress,
    });
  }

  rows.sort((a, b) => b.outstanding - a.outstanding || b.totalWindow - a.totalWindow || a.label.localeCompare(b.label));

  const totalOutstanding = sum(rows.map((r) => r.outstanding));
  const totalPaid = sum(rows.map((r) => r.totalPaid));
  const totalAll = sum(rows.map((r) => r.totalAll));

  let runningRemaining = totalOutstanding;
  const monthTotals: DebtMatrixMonthTotal[] = months.map((m) => {
    const total = sum(rows.map((r) => r.byMonth[m]?.amount ?? 0));
    const paid = sum(rows.map((r) => r.byMonth[m]?.paidAmount ?? 0));
    const pending = sum(rows.map((r) => r.byMonth[m]?.pendingAmount ?? 0));
    runningRemaining = Math.max(0, runningRemaining - pending);
    return { month: m, total, paid, pending, remainingAfter: runningRemaining };
  });

  const currentCell = monthTotals.find((m) => m.month === currentMk);
  const currentMonthTotal = currentCell?.total ?? 0;
  const currentMonthPending = currentCell?.pending ?? 0;

  const payoffCandidates = rows.map((r) => r.payoffMonth).filter((m): m is string => !!m);
  const payoffMonth = payoffCandidates.length > 0 ? payoffCandidates.sort().at(-1)! : null;

  return {
    months,
    rows,
    monthTotals,
    totalOutstanding,
    totalPaid,
    totalAll,
    currentMonthTotal,
    currentMonthPending,
    payoffMonth,
  };
}
