import { addMonthsISO, monthKey, today } from './dates';
import { sum } from './money';
import type {
  Account,
  Budget,
  CreditCard,
  CreditCardInvoice,
  FinancialGoal,
  FinancialTransfer,
  InvoiceStatus,
  Transaction,
} from '@/types';

/** Valor com sinal: receita positiva, despesa negativa. */
export function signed(t: Pick<Transaction, 'type' | 'amount'>): number {
  return t.type === 'income' ? t.amount : -t.amount;
}

/**
 * Transacao que entra nos relatorios de receita/despesa:
 * ignora pagamentos de fatura de cartao (isInvoicePayment) e transferencias internas (transferId)
 * para evitar dupla contagem.
 */
export function isReportableTransaction(t: Pick<Transaction, 'isInvoicePayment' | 'transferId'>): boolean {
  return !t.isInvoicePayment && !t.transferId;
}

/**
 * Transacao que movimenta saldo de conta bancaria/carteira:
 * compras no cartao (creditCardId sem ser pagamento de fatura) nao saem do saldo bancario;
 * apenas o pagamento da fatura (isInvoicePayment) debita a conta.
 */
export function affectsAccountBalance(t: Pick<Transaction, 'creditCardId' | 'isInvoicePayment'>): boolean {
  if (t.creditCardId && !t.isInvoicePayment) return false;
  return true;
}

export interface MonthSummary {
  income: number;
  expense: number;
  balance: number;
  pendingIncome: number;
  pendingExpense: number;
}

/** Totais de um mes (yyyy-MM), sem dupla contagem de faturas/transferencias. */
export function monthSummary(transactions: Transaction[], key: string): MonthSummary {
  const inMonth = transactions.filter((t) => monthKey(t.date) === key && isReportableTransaction(t));
  const income = sum(inMonth.filter((t) => t.type === 'income').map((t) => t.amount));
  const expense = sum(inMonth.filter((t) => t.type === 'expense').map((t) => t.amount));
  const pendingIncome = sum(inMonth.filter((t) => t.type === 'income' && !t.paid).map((t) => t.amount));
  const pendingExpense = sum(inMonth.filter((t) => t.type === 'expense' && !t.paid).map((t) => t.amount));
  return { income, expense, balance: income - expense, pendingIncome, pendingExpense };
}

/**
 * Saldo disponivel = soma dos saldos iniciais das contas ativas + todas as movimentacoes PAGAS
 * que afetam conta bancaria ate `asOf`. Transferencias entre contas ativas tem soma liquida 0.
 */
export function availableBalance(
  accounts: Account[],
  transactions: Transaction[],
  asOf = today(),
  transfers: FinancialTransfer[] = [],
): number {
  const activeAccounts = accounts.filter((a) => !a.archived);
  const initial = sum(activeAccounts.map((a) => a.initialBalance));
  const activeIds = new Set(activeAccounts.map((a) => a.id));
  const archivedIds = new Set(accounts.filter((a) => a.archived).map((a) => a.id));

  const moves = sum(
    transactions
      .filter(
        (t) =>
          t.paid &&
          t.date <= asOf &&
          affectsAccountBalance(t) &&
          !(t.accountId && archivedIds.has(t.accountId)),
      )
      .map(signed),
  );

  let transferDelta = 0;
  for (const tr of transfers) {
    if (tr.date > asOf) continue;
    if (activeIds.has(tr.toAccountId)) transferDelta += tr.amount;
    if (activeIds.has(tr.fromAccountId)) transferDelta -= tr.amount;
  }

  return initial + moves + transferDelta;
}

export function accountBalance(
  account: Account,
  transactions: Transaction[],
  asOf = today(),
  transfers: FinancialTransfer[] = [],
): number {
  const txSum = sum(
    transactions
      .filter((t) => t.accountId === account.id && t.paid && t.date <= asOf && affectsAccountBalance(t))
      .map(signed),
  );
  let transferDelta = 0;
  for (const tr of transfers) {
    if (tr.date > asOf) continue;
    if (tr.toAccountId === account.id) transferDelta += tr.amount;
    if (tr.fromAccountId === account.id) transferDelta -= tr.amount;
  }
  return account.initialBalance + txSum + transferDelta;
}

export interface ForecastPoint {
  month: string; // yyyy-MM
  income: number;
  expense: number;
  endBalance: number;
}

/**
 * Projecao de saldo final dos proximos `months` meses.
 */
export function forecast(
  accounts: Account[],
  transactions: Transaction[],
  months = 6,
  asOf = today(),
  transfers: FinancialTransfer[] = [],
): ForecastPoint[] {
  let running = availableBalance(accounts, transactions, asOf, transfers);
  const currentKey = monthKey(asOf);
  const pending = transactions.filter((t) => (!t.paid || t.date > asOf) && isReportableTransaction(t));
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

// ---------- Cartoes de Credito ----------

/** Calcula em qual fatura (yyyy-MM) uma compra cai dado o dia de fechamento do cartao. */
export function invoiceMonthForPurchase(dateIso: string, closingDay: number): string {
  const day = Number(dateIso.slice(8, 10));
  const baseMonth = dateIso.slice(0, 7);
  if (day >= closingDay) {
    return monthKey(addMonthsISO(`${baseMonth}-01`, 1));
  }
  return baseMonth;
}

export interface CardSummary {
  usedLimit: number; // compras em aberto (nao pagas) no cartao
  availableLimit: number;
  utilizationPct: number;
  invoiceTotal: number;
  invoicePaidAmount: number;
  invoiceRemaining: number;
  invoiceStatus: InvoiceStatus;
  invoiceTransactions: Transaction[];
  invoiceRecord?: CreditCardInvoice;
}

export function computeCardSummary(
  card: CreditCard,
  transactions: Transaction[],
  invoices: CreditCardInvoice[],
  month: string,
  asOf = today(),
): CardSummary {
  const cardPurchases = transactions.filter(
    (t) => t.type === 'expense' && t.creditCardId === card.id && !t.isInvoicePayment,
  );

  const invoiceRecord = invoices.find((inv) => inv.cardId === card.id && inv.month === month);
  const paidInvoiceMonths = new Set(
    invoices.filter((inv) => inv.cardId === card.id && inv.status === 'paid').map((inv) => inv.month),
  );

  const invoiceTransactions = cardPurchases.filter((t) => {
    const invM = t.invoiceMonth || invoiceMonthForPurchase(t.date, card.closingDay);
    return invM === month;
  });

  const invoiceTotal = sum(invoiceTransactions.map((t) => t.amount));
  const invoicePaidAmount = invoiceRecord?.status === 'paid' ? invoiceRecord.paidAmount || invoiceTotal : invoiceRecord?.paidAmount ?? 0;
  const invoiceRemaining = Math.max(0, invoiceTotal - invoicePaidAmount);

  // Limite utilizado = todas as compras em faturas ainda nao pagas
  const usedLimit = sum(
    cardPurchases
      .filter((t) => {
        const invM = t.invoiceMonth || invoiceMonthForPurchase(t.date, card.closingDay);
        return !paidInvoiceMonths.has(invM) && !t.paid;
      })
      .map((t) => t.amount),
  );

  const availableLimit = Math.max(0, card.creditLimit - usedLimit);
  const utilizationPct = card.creditLimit > 0 ? Math.min(100, Math.round((usedLimit / card.creditLimit) * 100)) : 0;

  let invoiceStatus: InvoiceStatus = 'open';
  if (invoiceRecord?.status === 'paid' || (invoiceTotal > 0 && invoiceRemaining === 0)) {
    invoiceStatus = 'paid';
  } else {
    const closingIso = `${month}-${String(Math.min(28, card.closingDay)).padStart(2, '0')}`;
    invoiceStatus = asOf >= closingIso ? 'closed' : 'open';
  }

  return {
    usedLimit,
    availableLimit,
    utilizationPct,
    invoiceTotal,
    invoicePaidAmount,
    invoiceRemaining,
    invoiceStatus,
    invoiceTransactions,
    invoiceRecord,
  };
}

// ---------- Orcamentos ----------

export interface BudgetUsage {
  budget: Budget;
  spent: number;
  remaining: number;
  pct: number;
  status: 'ok' | 'warning' | 'exceeded';
}

export function computeBudgetUsage(
  budgets: Budget[],
  transactions: Transaction[],
  month: string,
): BudgetUsage[] {
  const monthExpenses = transactions.filter(
    (t) => t.type === 'expense' && monthKey(t.date) === month && isReportableTransaction(t),
  );

  return budgets
    .filter((b) => b.month === month)
    .map((budget) => {
      const spent = sum(
        monthExpenses
          .filter((t) => t.categoryId === budget.categoryId || t.subcategoryId === budget.categoryId)
          .map((t) => t.amount),
      );
      const remaining = budget.limitAmount - spent;
      const pct = budget.limitAmount > 0 ? Math.round((spent / budget.limitAmount) * 100) : 0;
      const status: BudgetUsage['status'] =
        pct >= 100 ? 'exceeded' : pct >= budget.alertPercent ? 'warning' : 'ok';
      return { budget, spent, remaining, pct, status };
    });
}

// ---------- Metas Financeiras ----------

export interface FinancialGoalMetrics {
  remaining: number;
  progressPct: number;
  estimatedMonths: number | null;
  estimatedDate: string | null;
}

export function computeFinancialGoalMetrics(goal: FinancialGoal, asOf = today()): FinancialGoalMetrics {
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  const progressPct =
    goal.completed || goal.targetAmount <= 0
      ? 100
      : Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));

  if (remaining === 0) {
    return { remaining: 0, progressPct: 100, estimatedMonths: 0, estimatedDate: asOf };
  }
  if (goal.monthlyContribution <= 0) {
    return { remaining, progressPct, estimatedMonths: null, estimatedDate: null };
  }
  const estimatedMonths = Math.ceil(remaining / goal.monthlyContribution);
  const estimatedDate = addMonthsISO(asOf, estimatedMonths);
  return { remaining, progressPct, estimatedMonths, estimatedDate };
}
