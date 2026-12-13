import { describe, expect, it } from 'vitest';
import {
  accountBalance,
  availableBalance,
  computeBudgetUsage,
  computeCardSummary,
  computeFinancialGoalMetrics,
  forecast,
  invoiceMonthForPurchase,
  monthSummary,
} from './finance';
import { parseMoney, splitAmount } from './money';
import type { Account, Budget, CreditCard, CreditCardInvoice, FinancialGoal, FinancialTransfer, Transaction } from '@/types';

const base = { userId: 'u1', createdAt: '2026-01-01', updatedAt: '2026-01-01' };

const acc: Account = { ...base, id: 'a1', name: 'Main', type: 'checking', initialBalance: 100000, color: '#000' };
const acc2: Account = { ...base, id: 'a2', name: 'Poupanca', type: 'savings', initialBalance: 50000, color: '#16a34a' };

const txs: Transaction[] = [
  { ...base, id: 't1', type: 'income', description: 'Salary', amount: 500000, date: '2026-03-05', paymentMethod: 'transfer', paid: true, accountId: 'a1' },
  { ...base, id: 't2', type: 'expense', description: 'Rent', amount: 150000, date: '2026-03-10', paymentMethod: 'pix', paid: true, accountId: 'a1', categoryId: 'cat-moradia' },
  { ...base, id: 't3', type: 'expense', description: 'Internet', amount: 10000, date: '2026-03-20', paymentMethod: 'boleto', paid: false, accountId: 'a1', categoryId: 'cat-moradia' },
  { ...base, id: 't4', type: 'income', description: 'Bonus', amount: 50000, date: '2026-04-05', paymentMethod: 'transfer', paid: false, accountId: 'a1' },
];

describe('money helpers', () => {
  it('parses pt-BR and US inputs into integer cents', () => {
    expect(parseMoney('1.234,56')).toBe(123456);
    expect(parseMoney('1,234.56')).toBe(123456);
    expect(parseMoney('10,5')).toBe(1050);
    expect(parseMoney('R$ 50')).toBe(5000);
    expect(parseMoney('')).toBeNull();
  });

  it('splits total into exact cents without losing remainder', () => {
    expect(splitAmount(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitAmount(10000, 3).reduce((a, b) => a + b, 0)).toBe(10000);
  });
});

describe('finance calculations', () => {
  it('computes month summary including pending counts', () => {
    const s = monthSummary(txs, '2026-03');
    expect(s).toEqual({
      income: 500000,
      expense: 160000,
      balance: 340000,
      pendingIncome: 0,
      pendingExpense: 10000,
    });
  });

  it('computes available balance from paid transactions up to asOf', () => {
    expect(availableBalance([acc], txs, '2026-03-15')).toBe(100000 + 500000 - 150000);
  });

  it('forecasts future balances considering unpaid and future transactions', () => {
    const pts = forecast([acc], txs, 2, '2026-03-15');
    expect(pts).toHaveLength(2);
    expect(pts[0]).toEqual({ month: '2026-03', income: 0, expense: 10000, endBalance: 440000 });
    expect(pts[1]).toEqual({ month: '2026-04', income: 50000, expense: 0, endBalance: 490000 });
  });

  it('handles transfers without changing global net available balance', () => {
    const tr: FinancialTransfer = {
      ...base,
      id: 'tr1',
      fromAccountId: 'a1',
      toAccountId: 'a2',
      amount: 30000,
      date: '2026-03-12',
    };
    expect(accountBalance(acc, txs, '2026-03-15', [tr])).toBe(450000 - 30000);
    expect(accountBalance(acc2, txs, '2026-03-15', [tr])).toBe(50000 + 30000);
    expect(availableBalance([acc, acc2], txs, '2026-03-15', [tr])).toBe(500000);
  });

  it('avoids double counting credit card purchases and invoice payments', () => {
    const card: CreditCard = {
      ...base,
      id: 'cc1',
      name: 'Nubank',
      creditLimit: 500000,
      closingDay: 10,
      dueDay: 17,
      color: '#9333ea',
    };
    expect(invoiceMonthForPurchase('2026-03-05', 10)).toBe('2026-03');
    expect(invoiceMonthForPurchase('2026-03-12', 10)).toBe('2026-04');

    const cardPurchase: Transaction = {
      ...base,
      id: 'cc-tx1',
      type: 'expense',
      description: 'Notebook',
      amount: 200000,
      date: '2026-03-04',
      paymentMethod: 'credit',
      creditCardId: 'cc1',
      invoiceMonth: '2026-03',
      paid: false,
    };
    const invoicePay: Transaction = {
      ...base,
      id: 'cc-pay1',
      type: 'expense',
      description: 'Pagamento fatura Nubank',
      amount: 200000,
      date: '2026-03-17',
      accountId: 'a1',
      creditCardId: 'cc1',
      invoiceMonth: '2026-03',
      isInvoicePayment: true,
      paymentMethod: 'pix',
      paid: true,
    };
    const inv: CreditCardInvoice = {
      ...base,
      id: 'inv1',
      cardId: 'cc1',
      month: '2026-03',
      status: 'paid',
      paidAmount: 200000,
      paidAt: '2026-03-17',
      paymentTransactionId: 'cc-pay1',
    };

    // Relatorio mensal conta a compra (200000) UMA vez, ignorando o pagamento da fatura
    const summary = monthSummary([cardPurchase, invoicePay], '2026-03');
    expect(summary.expense).toBe(200000);

    // Saldo da conta debita o pagamento da fatura (200000), nao a compra no cartao
    expect(accountBalance(acc, [cardPurchase, invoicePay], '2026-03-20')).toBe(100000 - 200000);

    // Cartao com fatura paga libera o limite
    const cardSum = computeCardSummary(card, [cardPurchase, invoicePay], [inv], '2026-03', '2026-03-20');
    expect(cardSum.invoiceStatus).toBe('paid');
    expect(cardSum.usedLimit).toBe(0);
    expect(cardSum.availableLimit).toBe(500000);
  });

  it('computes category budgets and financial goal estimates accurately', () => {
    const budget: Budget = {
      ...base,
      id: 'b1',
      month: '2026-03',
      categoryId: 'cat-moradia',
      limitAmount: 180000,
      alertPercent: 80,
    };
    const usage = computeBudgetUsage([budget], txs, '2026-03');
    expect(usage[0].spent).toBe(160000);
    expect(usage[0].remaining).toBe(20000);
    expect(usage[0].status).toBe('warning');

    const goal: FinancialGoal = {
      ...base,
      id: 'fg1',
      title: 'Reserva de emergencia',
      kind: 'emergency',
      targetAmount: 1000000,
      currentAmount: 400000,
      monthlyContribution: 100000,
      color: '#16a34a',
      completed: false,
    };
    const m = computeFinancialGoalMetrics(goal, '2026-03-01');
    expect(m.progressPct).toBe(40);
    expect(m.remaining).toBe(600000);
    expect(m.estimatedMonths).toBe(6);
    expect(m.estimatedDate).toBe('2026-09-01');
  });
});
