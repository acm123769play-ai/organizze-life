import { describe, expect, it } from 'vitest';
import { availableBalance, forecast, monthSummary } from './finance';
import { parseMoney, splitAmount } from './money';
import type { Account, Transaction } from '@/types';

const base = { userId: 'u1', createdAt: '2026-01-01', updatedAt: '2026-01-01' };

const acc: Account = { ...base, id: 'a1', name: 'Main', type: 'checking', initialBalance: 100000, color: '#000' };

const txs: Transaction[] = [
  { ...base, id: 't1', type: 'income', description: 'Salary', amount: 500000, date: '2026-03-05', paymentMethod: 'transfer', paid: true, accountId: 'a1' },
  { ...base, id: 't2', type: 'expense', description: 'Rent', amount: 150000, date: '2026-03-10', paymentMethod: 'pix', paid: true, accountId: 'a1' },
  { ...base, id: 't3', type: 'expense', description: 'Internet', amount: 10000, date: '2026-03-20', paymentMethod: 'boleto', paid: false, accountId: 'a1' },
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
});
