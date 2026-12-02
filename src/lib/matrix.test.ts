import { describe, expect, it } from 'vitest';
import { buildFinancialMatrix } from './matrix';
import type { Account, Category, Transaction } from '@/types';

const base = { userId: 'u1', createdAt: '2026-01-01', updatedAt: '2026-01-01' };

const accounts: Account[] = [{ ...base, id: 'a1', name: 'Conta', type: 'checking', initialBalance: 0, color: '#000' }];
const categories: Category[] = [
  { ...base, id: 'c1', name: 'Moradia', kind: 'expense', color: '#2550eb' },
  { ...base, id: 'c2', name: 'Salário', kind: 'income', color: '#16a34a' },
];

const txs: Transaction[] = [
  { ...base, id: 't1', type: 'income', description: 'Salário', amount: 500000, date: '2026-12-05', categoryId: 'c2', paymentMethod: 'transfer', paid: false, accountId: 'a1' },
  { ...base, id: 't2', type: 'expense', description: 'Aluguel', amount: 120000, date: '2026-12-05', categoryId: 'c1', paymentMethod: 'pix', paid: false, accountId: 'a1' },
  { ...base, id: 't3', type: 'income', description: 'Salário', amount: 500000, date: '2027-01-05', categoryId: 'c2', paymentMethod: 'transfer', paid: false, accountId: 'a1' },
  { ...base, id: 't4', type: 'expense', description: 'Aluguel', amount: 120000, date: '2027-01-05', categoryId: 'c1', paymentMethod: 'pix', paid: false, accountId: 'a1' },
];

describe('financial matrix BI', () => {
  it('computes monthly rows, totals, savings rate and accumulated balance', () => {
    const m = buildFinancialMatrix(accounts, txs, categories, '2026-12', 2);
    expect(m.months).toEqual(['2026-12', '2027-01']);
    expect(m.totalIncome).toBe(1000000);
    expect(m.totalExpense).toBe(240000);
    expect(m.netPeriod).toBe(760000);
    expect(m.savingsRatePct).toBe(76);
    expect(m.monthTotals[0]).toEqual({ month: '2026-12', income: 500000, expense: 120000, net: 380000, accumulated: 380000 });
    expect(m.monthTotals[1]).toEqual({ month: '2027-01', income: 500000, expense: 120000, net: 380000, accumulated: 760000 });
    expect(m.expenseByCategory[0].name).toBe('Moradia');
  });
});
