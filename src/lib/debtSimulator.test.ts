import { describe, expect, it } from 'vitest';
import { simulateDebtPayoff } from './debtSimulator';
import type { Debt } from '@/types';

const base = { userId: 'u1', createdAt: '2026-01-01', updatedAt: '2026-01-01' };

const debts: Debt[] = [
  {
    ...base,
    id: 'd-small',
    creditor: 'Loja Menor',
    originalAmount: 100000,
    startingBalance: 100000,
    interestRate: 1.5,
    totalInstallments: 5,
    installmentAmount: 25000,
    firstDueDate: '2026-12-10',
  },
  {
    ...base,
    id: 'd-high-rate',
    creditor: 'Cartao Juros Altos',
    originalAmount: 300000,
    startingBalance: 300000,
    interestRate: 8,
    totalInstallments: 12,
    installmentAmount: 40000,
    firstDueDate: '2026-12-10',
  },
];

describe('debt payoff simulator', () => {
  it('saves interest and months when extra monthly contribution is applied', () => {
    const avalancheNoExtra = simulateDebtPayoff(debts, [], 'avalanche', 0, [], '2026-12-01');
    const avalancheWithExtra = simulateDebtPayoff(debts, [], 'avalanche', 50000, [], '2026-12-01');

    expect(avalancheWithExtra.totalMonths).toBeLessThan(avalancheNoExtra.totalMonths);
    expect(avalancheWithExtra.totalInterestPaid).toBeLessThan(avalancheNoExtra.totalInterestPaid);
    expect(avalancheWithExtra.monthsSavedVsBaseline).toBeGreaterThan(0);
    expect(avalancheWithExtra.interestSavedVsBaseline).toBeGreaterThan(0);
  });

  it('avalanche pays less or equal total interest than snowball on high-rate debt', () => {
    const avalanche = simulateDebtPayoff(debts, [], 'avalanche', 30000, [], '2026-12-01');
    const snowball = simulateDebtPayoff(debts, [], 'snowball', 30000, [], '2026-12-01');

    expect(avalanche.totalInterestPaid).toBeLessThanOrEqual(snowball.totalInterestPaid);
    expect(snowball.items[0].debtId).toBe('d-small');
  });
});
