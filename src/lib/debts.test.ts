import { describe, expect, it } from 'vitest';
import { computeDebt, monthsToPayoff } from './debts';
import type { Debt, DebtPayment } from '@/types';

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
});
