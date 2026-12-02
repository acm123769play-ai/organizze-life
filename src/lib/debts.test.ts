import { describe, expect, it } from 'vitest';
import { buildDebtMatrix, computeDebt, monthsToPayoff } from './debts';
import type { Category, Debt, DebtPayment, Transaction } from '@/types';

const base = { userId: 'u1', createdAt: '2026-01-01', updatedAt: '2026-01-01' };

const debt: Debt = {
  ...base,
  id: 'd1',
  creditor: 'Bank A',
  originalAmount: 100000,
  startingBalance: 100000,
  totalInstallments: 4,
  installmentAmount: 25000,
  firstDueDate: '2026-03-10',
  interestRate: null,
};

const pay = (id: string, amount: number, date: string): DebtPayment => ({
  ...base,
  id,
  debtId: 'd1',
  amount,
  date,
});

describe('debt calculations', () => {
  it('marks pending when unpaid and due date is in the future', () => {
    const c = computeDebt(debt, [], '2026-03-01');
    expect(c.status).toBe('pending');
    expect(c.outstanding).toBe(100000);
    expect(c.nextDueDate).toBe('2026-03-10');
    expect(c.overdueInstallments).toBe(0);
  });

  it('marks overdue when due date has passed without payment', () => {
    const c = computeDebt(debt, [], '2026-03-15');
    expect(c.status).toBe('overdue');
    expect(c.overdueInstallments).toBe(1);
  });

  it('updates balance and status after partial payment', () => {
    const c = computeDebt(debt, [pay('p1', 25000, '2026-03-09')], '2026-03-15');
    expect(c.status).toBe('in_progress');
    expect(c.outstanding).toBe(75000);
    expect(c.paidInstallments).toBe(1);
    expect(c.nextDueDate).toBe('2026-04-10');
    expect(c.progress).toBe(25);
  });

  it('marks paid when full balance is settled', () => {
    const c = computeDebt(debt, [pay('p1', 100000, '2026-03-09')], '2026-03-15');
    expect(c.status).toBe('paid');
    expect(c.outstanding).toBe(0);
    expect(c.paidInstallments).toBe(4);
    expect(c.remainingInstallments).toBe(0);
    expect(c.payoffDate).toBe('2026-03-09');
  });

  it('accounts for installments already paid before registration', () => {
    const partialStart: Debt = { ...debt, startingBalance: 50000 };
    const c = computeDebt(partialStart, [], '2026-03-01');
    expect(c.paidInstallments).toBe(2);
    expect(c.remainingInstallments).toBe(2);
    expect(c.status).toBe('in_progress');
  });

  it('estimates months to payoff with interest and detects non-amortizing payment', () => {
    expect(monthsToPayoff(100000, 25000, 0)).toBe(4);
    expect(monthsToPayoff(100000, 25000, 2)).toBe(5);
    expect(monthsToPayoff(100000, 1000, 5)).toBe(Infinity);
  });

  it('builds automated debt matrix combining credit card transactions and formal debts', () => {
    const cats: Category[] = [{ ...base, id: 'c1', name: 'Dívidas', kind: 'expense', color: '#1e3a8a' }];
    const txs: Transaction[] = [
      {
        ...base,
        id: 't1',
        type: 'expense',
        description: 'Nubank (cartão de crédito)',
        amount: 10000,
        date: '2026-12-05',
        categoryId: 'c1',
        paymentMethod: 'credit',
        paid: true,
      },
      {
        ...base,
        id: 't2',
        type: 'expense',
        description: 'Nubank (cartão de crédito)',
        amount: 20000,
        date: '2027-01-05',
        categoryId: 'c1',
        paymentMethod: 'credit',
        paid: false,
      },
    ];
    const m = buildDebtMatrix([debt], [], txs, cats, '2026-12', 6, '2026-12-02');
    expect(m.rows).toHaveLength(2);
    expect(m.totalPaid).toBe(10000);
    expect(m.totalOutstanding).toBe(120000);
    expect(m.payoffMonth).toBe('2027-01');
  });
});
