import { addMonthsISO, today } from './dates';
import { computeDebt } from './debts';
import type { Debt, DebtPayment } from '@/types';

export type PayoffStrategy = 'avalanche' | 'snowball' | 'custom';

export interface SimulatedDebtItem {
  debtId: string;
  creditor: string;
  startingBalance: number;
  interestRate: number;
  monthsToPayoff: number;
  payoffDate: string;
  totalInterestPaid: number;
  payoffOrder: number;
}

export interface DebtSimulationResult {
  strategy: PayoffStrategy;
  totalMonths: number;
  payoffDate: string | null;
  totalInterestPaid: number;
  totalPaid: number;
  monthsSavedVsBaseline: number;
  interestSavedVsBaseline: number;
  items: SimulatedDebtItem[];
  capped: boolean;
}

interface ActiveDebtState {
  id: string;
  creditor: string;
  balance: number;
  minPayment: number;
  monthlyRate: number; // decimal ex. 0.02 = 2%
  interestRatePct: number;
  startingBalance: number;
  interestPaid: number;
  paidMonth: number | null;
  orderIdx: number;
}

const MAX_MONTHS = 360;

function runPass(
  debts: ActiveDebtState[],
  strategy: PayoffStrategy,
  extraMonthlyCents: number,
  asOf: string,
): { totalMonths: number; totalInterest: number; totalPaid: number; items: SimulatedDebtItem[]; capped: boolean } {
  const states = debts.map((d) => ({ ...d }));
  let month = 0;
  let totalInterest = 0;
  let totalPaid = 0;
  let nextOrder = 1;

  while (states.some((s) => s.balance > 0) && month < MAX_MONTHS) {
    month += 1;

    // 1. Aplica juros mensais
    for (const s of states) {
      if (s.balance <= 0) continue;
      if (s.monthlyRate > 0) {
        const interest = Math.round(s.balance * s.monthlyRate);
        s.balance += interest;
        s.interestPaid += interest;
        totalInterest += interest;
      }
    }

    // 2. Paga parcelas minimas das dividas ativas; parcelas de dividas ja quitadas viram bola de neve
    let snowballPool = Math.max(0, extraMonthlyCents);
    for (const s of states) {
      if (s.balance <= 0) {
        snowballPool += s.minPayment;
        continue;
      }
      const pay = Math.min(s.balance, s.minPayment);
      s.balance -= pay;
      totalPaid += pay;
      if (pay < s.minPayment) {
        snowballPool += s.minPayment - pay;
      }
      if (s.balance === 0 && s.paidMonth === null) {
        s.paidMonth = month;
      }
    }

    // 3. Direciona o excedente (aporte extra + parcelas liberadas) conforme estrategia
    while (snowballPool > 0) {
      const candidates = states.filter((s) => s.balance > 0);
      if (candidates.length === 0) break;

      candidates.sort((a, b) => {
        if (strategy === 'avalanche') {
          return b.monthlyRate - a.monthlyRate || a.balance - b.balance;
        }
        if (strategy === 'snowball') {
          return a.balance - b.balance || b.monthlyRate - a.monthlyRate;
        }
        return a.orderIdx - b.orderIdx;
      });

      const target = candidates[0];
      const extraPay = Math.min(target.balance, snowballPool);
      target.balance -= extraPay;
      snowballPool -= extraPay;
      totalPaid += extraPay;
      if (target.balance === 0 && target.paidMonth === null) {
        target.paidMonth = month;
      }
    }
  }

  const capped = states.some((s) => s.balance > 0);
  const items: SimulatedDebtItem[] = states
    .sort((a, b) => (a.paidMonth ?? MAX_MONTHS) - (b.paidMonth ?? MAX_MONTHS))
    .map((s) => ({
      debtId: s.id,
      creditor: s.creditor,
      startingBalance: s.startingBalance,
      interestRate: s.interestRatePct,
      monthsToPayoff: s.paidMonth ?? MAX_MONTHS,
      payoffDate: addMonthsISO(asOf, s.paidMonth ?? MAX_MONTHS),
      totalInterestPaid: s.interestPaid,
      payoffOrder: nextOrder++,
    }));

  return { totalMonths: month, totalInterest, totalPaid, items, capped };
}

/**
 * Simula a quitacao antecipada de dividas usando Avalanche (maior juros),
 * Bola de Neve (menor saldo) ou prioridade definida pelo usuario.
 */
export function simulateDebtPayoff(
  debts: Debt[],
  payments: DebtPayment[],
  strategy: PayoffStrategy,
  extraMonthlyCents = 0,
  customOrderIds: string[] = [],
  asOf = today(),
): DebtSimulationResult {
  const orderMap = new Map(customOrderIds.map((id, i) => [id, i]));
  const active: ActiveDebtState[] = [];

  debts.forEach((d, idx) => {
    const c = computeDebt(d, payments, asOf);
    if (c.outstanding <= 0) return;
    active.push({
      id: d.id,
      creditor: d.creditor,
      balance: c.outstanding,
      minPayment: Math.max(100, d.installmentAmount),
      monthlyRate: (d.interestRate ?? 0) / 100,
      interestRatePct: d.interestRate ?? 0,
      startingBalance: c.outstanding,
      interestPaid: 0,
      paidMonth: null,
      orderIdx: orderMap.has(d.id) ? orderMap.get(d.id)! : idx + 1000,
    });
  });

  if (active.length === 0) {
    return {
      strategy,
      totalMonths: 0,
      payoffDate: null,
      totalInterestPaid: 0,
      totalPaid: 0,
      monthsSavedVsBaseline: 0,
      interestSavedVsBaseline: 0,
      items: [],
      capped: false,
    };
  }

  // Baseline sem aporte extra (mantendo apenas o fluxo minimo)
  const baseline = runPass(active, strategy, 0, asOf);
  const sim = runPass(active, strategy, extraMonthlyCents, asOf);

  return {
    strategy,
    totalMonths: sim.totalMonths,
    payoffDate: addMonthsISO(asOf, sim.totalMonths),
    totalInterestPaid: sim.totalInterest,
    totalPaid: sim.totalPaid,
    monthsSavedVsBaseline: Math.max(0, baseline.totalMonths - sim.totalMonths),
    interestSavedVsBaseline: Math.max(0, baseline.totalInterest - sim.totalInterest),
    items: sim.items,
    capped: sim.capped,
  };
}
