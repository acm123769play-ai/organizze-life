import { addMonthsISO, monthKey } from './dates';
import { isReportableTransaction, signed } from './finance';
import { sum } from './money';
import type { Account, Category, Transaction } from '@/types';

export interface MatrixRow {
  label: string;
  categoryId: string | null;
  byMonth: Record<string, number>; // cents
  total: number; // cents
}

export interface MatrixMonthTotals {
  month: string;
  income: number;
  expense: number;
  net: number;
  accumulated: number;
}

export interface CategorySlice {
  id: string;
  name: string;
  color: string;
  amount: number;
  pct: number;
}

export interface FinancialMatrix {
  months: string[];
  expenseRows: MatrixRow[];
  incomeRows: MatrixRow[];
  monthTotals: MatrixMonthTotals[];
  totalIncome: number;
  totalExpense: number;
  netPeriod: number;
  savingsRatePct: number;
  avgMonthlyExpense: number;
  expenseByCategory: CategorySlice[];
}

export function buildFinancialMatrix(
  accounts: Account[],
  transactions: Transaction[],
  categories: Category[],
  startMonth: string,
  monthCount = 12,
  categoryFilter = '',
): FinancialMatrix {
  const months: string[] = [];
  for (let i = 0; i < monthCount; i++) {
    months.push(monthKey(addMonthsISO(`${startMonth}-01`, i)));
  }
  const monthSet = new Set(months);
  const firstMonth = months[0];

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const archivedAccIds = new Set(accounts.filter((a) => a.archived).map((a) => a.id));

  const visibleTxs = transactions.filter((t) => {
    if (!isReportableTransaction(t)) return false;
    if (t.accountId && archivedAccIds.has(t.accountId)) return false;
    if (categoryFilter && t.categoryId !== categoryFilter && t.subcategoryId !== categoryFilter) return false;
    return true;
  });

  // Saldo acumulado antes do primeiro mês da matriz (apenas se sem filtro de categoria)
  let running = categoryFilter
    ? 0
    : sum(accounts.filter((a) => !a.archived).map((a) => a.initialBalance)) +
      sum(visibleTxs.filter((t) => t.paid && monthKey(t.date) < firstMonth).map(signed));

  const expMap = new Map<string, MatrixRow>();
  const incMap = new Map<string, MatrixRow>();
  const catTotals = new Map<string, number>();

  for (const t of visibleTxs) {
    const mk = monthKey(t.date);
    if (!monthSet.has(mk)) continue;
    const targetMap = t.type === 'expense' ? expMap : incMap;
    const key = t.description.trim() || 'Sem descrição';
    let row = targetMap.get(key);
    if (!row) {
      row = { label: key, categoryId: t.categoryId ?? null, byMonth: {}, total: 0 };
      targetMap.set(key, row);
    }
    row.byMonth[mk] = (row.byMonth[mk] ?? 0) + t.amount;
    row.total += t.amount;

    if (t.type === 'expense') {
      const cid = t.categoryId ?? 'uncat';
      catTotals.set(cid, (catTotals.get(cid) ?? 0) + t.amount);
    }
  }

  const sortRows = (m: Map<string, MatrixRow>) =>
    Array.from(m.values()).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));

  const expenseRows = sortRows(expMap);
  const incomeRows = sortRows(incMap);

  const monthTotals: MatrixMonthTotals[] = months.map((m) => {
    const income = sum(incomeRows.map((r) => r.byMonth[m] ?? 0));
    const expense = sum(expenseRows.map((r) => r.byMonth[m] ?? 0));
    const net = income - expense;
    running += net;
    return { month: m, income, expense, net, accumulated: running };
  });

  const totalIncome = sum(monthTotals.map((m) => m.income));
  const totalExpense = sum(monthTotals.map((m) => m.expense));
  const netPeriod = totalIncome - totalExpense;
  const savingsRatePct = totalIncome > 0 ? Math.round((netPeriod / totalIncome) * 100) : 0;
  const activeExpenseMonths = monthTotals.filter((m) => m.expense > 0).length || monthCount;
  const avgMonthlyExpense = Math.round(totalExpense / activeExpenseMonths);

  const expenseByCategory: CategorySlice[] = Array.from(catTotals.entries())
    .map(([id, amount]) => {
      const cat = id !== 'uncat' ? catMap.get(id) : undefined;
      return {
        id,
        name: cat?.name ?? 'Sem categoria',
        color: cat?.color ?? '#94a3b8',
        amount,
        pct: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return {
    months,
    expenseRows,
    incomeRows,
    monthTotals,
    totalIncome,
    totalExpense,
    netPeriod,
    savingsRatePct,
    avgMonthlyExpense,
    expenseByCategory,
  };
}
