import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, Segmented, StatCard } from '@/components/ui';
import { useFormat } from '@/context/settings';
import { availableBalance, forecast } from '@/lib/finance';
import type { Account, FinancialTransfer, Transaction } from '@/types';

export function ForecastTab({
  accounts,
  transactions,
  transfers = [],
}: {
  accounts: Account[];
  transactions: Transaction[];
  transfers?: FinancialTransfer[];
}) {
  const { money, month, monthShort } = useFormat();
  const [horizon, setHorizon] = useState<'3' | '6' | '12'>('6');

  const current = useMemo(
    () => availableBalance(accounts, transactions, undefined, transfers),
    [accounts, transactions, transfers],
  );
  const points = useMemo(
    () => forecast(accounts, transactions, Number(horizon), undefined, transfers),
    [accounts, transactions, horizon, transfers],
  );

  const chartData = useMemo(
    () =>
      points.map((p) => ({
        label: monthShort(p.month),
        balance: p.endBalance / 100,
      })),
    [points, monthShort],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Projeção do saldo futuro considerando lançamentos pendentes e datas futuras.</p>
        <Segmented
          value={horizon}
          onChange={setHorizon}
          options={[
            { value: '3', label: '3 meses' },
            { value: '6', label: '6 meses' },
            { value: '12', label: '12 meses' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <StatCard label="Saldo disponível atual" value={money(current)} tone={current >= 0 ? 'neutral' : 'negative'} />
        <StatCard
          label={`Saldo projetado (${horizon}m)`}
          value={money(points.at(-1)?.endBalance ?? current)}
          tone={(points.at(-1)?.endBalance ?? current) >= 0 ? 'positive' : 'negative'}
        />
      </div>

      <Card>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={56} />
              <Tooltip formatter={(v: number) => money(Math.round(v * 100))} />
              <Area type="monotone" dataKey="balance" name="Saldo projetado" stroke="#2550eb" fill="#dbe6fe" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <th className="py-2 pr-3">Mês</th>
                <th className="py-2 px-3 text-right">Receitas previstas</th>
                <th className="py-2 px-3 text-right">Despesas previstas</th>
                <th className="py-2 pl-3 text-right">Saldo final projetado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {points.map((p) => (
                <tr key={p.month}>
                  <td className="py-2 pr-3 font-medium capitalize text-slate-700">{month(p.month)}</td>
                  <td className="py-2 px-3 text-right tabular text-positive">{money(p.income)}</td>
                  <td className="py-2 px-3 text-right tabular text-negative">{money(p.expense)}</td>
                  <td className={`py-2 pl-3 text-right tabular font-semibold ${p.endBalance >= 0 ? 'text-slate-900' : 'text-negative'}`}>
                    {money(p.endBalance)}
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
