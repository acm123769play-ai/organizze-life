import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Calculator, CalendarCheck2, Sparkles, TrendingDown } from 'lucide-react';
import {
  Badge,
  Card,
  EmptyState,
  IconButton,
  MoneyInput,
  Segmented,
  StatCard,
} from '@/components/ui';
import { useFormat } from '@/context/settings';
import { computeDebt } from '@/lib/debts';
import { simulateDebtPayoff, type PayoffStrategy } from '@/lib/debtSimulator';
import type { Debt, DebtPayment } from '@/types';

const STRATEGY_DESC: Record<PayoffStrategy, string> = {
  avalanche: 'Prioriza as dívidas com maior taxa de juros mensal para reduzir o custo total.',
  snowball: 'Prioriza os menores saldos primeiro para acelerar vitórias e liberar parcelas.',
  custom: 'Segue a ordem de prioridade definida manualmente por você abaixo.',
};

export function DebtSimulatorPanel({ debts, payments }: { debts: Debt[]; payments: DebtPayment[] }) {
  const { money, date: fmtDate } = useFormat();
  const [strategy, setStrategy] = useState<PayoffStrategy>('avalanche');
  const [extraMonthly, setExtraMonthly] = useState<number | null>(0);
  const [customOrder, setCustomOrder] = useState<string[]>([]);

  const openDebts = useMemo(
    () =>
      debts
        .map((d) => ({ debt: d, computed: computeDebt(d, payments) }))
        .filter((x) => x.computed.outstanding > 0),
    [debts, payments],
  );

  useEffect(() => {
    setCustomOrder((prev) => {
      const openIds = openDebts.map((x) => x.debt.id);
      const kept = prev.filter((id) => openIds.includes(id));
      const added = openIds.filter((id) => !kept.includes(id));
      return [...kept, ...added];
    });
  }, [openDebts]);

  const moveOrder = (id: string, dir: -1 | 1) => {
    setCustomOrder((prev) => {
      const idx = prev.indexOf(id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[next]] = [copy[next], copy[idx]];
      return copy;
    });
  };

  const result = useMemo(
    () => simulateDebtPayoff(debts, payments, strategy, extraMonthly ?? 0, customOrder),
    [debts, payments, strategy, extraMonthly, customOrder],
  );

  if (openDebts.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Calculator}
          title="Nenhuma dívida em aberto para simular"
          message="Quando houver contratos com saldo pendente, você poderá simular estratégias de quitação antecipada aqui."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Estratégia de quitação</p>
            <Segmented
              value={strategy}
              onChange={setStrategy}
              options={[
                { value: 'avalanche', label: 'Maior juros (Avalanche)' },
                { value: 'snowball', label: 'Menor saldo (Bola de Neve)' },
                { value: 'custom', label: 'Prioridade manual' },
              ]}
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">{STRATEGY_DESC[strategy]}</p>
          </div>
          <div className="w-full sm:w-56">
            <MoneyInput
              label="Aporte extra mensal"
              value={extraMonthly}
              onChange={setExtraMonthly}
            />
          </div>
        </div>

        {strategy === 'custom' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
            <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Ordem de prioridade manual (use as setas para reordenar)
            </p>
            <div className="space-y-1.5">
              {customOrder.map((id, idx) => {
                const item = openDebts.find((x) => x.debt.id === id);
                if (!item) return null;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm shadow-sm dark:bg-slate-900"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge tone="brand">{idx + 1}</Badge>
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">{item.debt.creditor}</span>
                      <span className="text-xs text-slate-400 tabular">({money(item.computed.outstanding)})</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <IconButton label="Subir prioridade" size="sm" disabled={idx === 0} onClick={() => moveOrder(id, -1)}>
                        <ArrowUp className="h-3.5 w-3.5" />
                      </IconButton>
                      <IconButton
                        label="Descer prioridade"
                        size="sm"
                        disabled={idx === customOrder.length - 1}
                        onClick={() => moveOrder(id, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Prazo total estimado"
          value={`${result.totalMonths} ${result.totalMonths === 1 ? 'mês' : 'meses'}`}
          hint={result.payoffDate ? `Quitação em ${fmtDate(result.payoffDate)}` : undefined}
          icon={<CalendarCheck2 className="h-4 w-4 text-brand-700" />}
        />
        <StatCard
          label="Juros totais na simulação"
          value={money(result.totalInterestPaid)}
          tone={result.totalInterestPaid > 0 ? 'negative' : 'positive'}
          icon={<TrendingDown className="h-4 w-4 text-negative" />}
        />
        <StatCard
          label="Meses economizados"
          value={`${result.monthsSavedVsBaseline} ${result.monthsSavedVsBaseline === 1 ? 'mês' : 'meses'}`}
          hint="vs. fluxo mínimo atual"
          tone={result.monthsSavedVsBaseline > 0 ? 'positive' : 'neutral'}
          icon={<Sparkles className="h-4 w-4 text-positive" />}
        />
        <StatCard
          label="Economia de juros"
          value={money(result.interestSavedVsBaseline)}
          tone={result.interestSavedVsBaseline > 0 ? 'positive' : 'neutral'}
        />
      </div>

      {result.capped && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Algumas dívidas ultrapassaram o horizonte máximo de 360 meses com os valores atuais. Considere aumentar o aporte extra.
        </p>
      )}

      <Card padded={false} className="overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Ordem simulada de quitação</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <th className="py-2.5 pl-4 pr-3">Ordem</th>
                <th className="py-2.5 px-3">Credor</th>
                <th className="py-2.5 px-3 text-right">Saldo atual</th>
                <th className="py-2.5 px-3 text-right">Juros/mês</th>
                <th className="py-2.5 px-3 text-right">Prazo</th>
                <th className="py-2.5 px-3 text-right">Juros pagos</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Quitação prevista</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {result.items.map((item) => (
                <tr key={item.debtId}>
                  <td className="py-2.5 pl-4 pr-3">
                    <Badge tone="brand">#{item.payoffOrder}</Badge>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{item.creditor}</td>
                  <td className="py-2.5 px-3 text-right tabular text-slate-700 dark:text-slate-300">{money(item.startingBalance)}</td>
                  <td className="py-2.5 px-3 text-right tabular text-slate-500">{item.interestRate.toFixed(2)}%</td>
                  <td className="py-2.5 px-3 text-right tabular text-slate-700 dark:text-slate-300">
                    {item.monthsToPayoff}m
                  </td>
                  <td className="py-2.5 px-3 text-right tabular text-negative">{money(item.totalInterestPaid)}</td>
                  <td className="py-2.5 pl-3 pr-4 text-right tabular font-medium text-slate-800 dark:text-slate-200">
                    {fmtDate(item.payoffDate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
