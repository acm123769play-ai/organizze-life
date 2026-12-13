import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Button, Card, ColorDot, IconButton, ProgressBar, SectionTitle } from '@/components/ui';
import { useFormat } from '@/context/settings';
import { currentMonthKey, monthKey, shiftMonthKey, today } from '@/lib/dates';
import { isReportableTransaction, monthSummary } from '@/lib/finance';
import { downloadTextFile, toCSV } from '@/lib/csv';
import { sum } from '@/lib/money';
import type { Account, Category, Transaction } from '@/types';

export function ReportsTab({
  transactions,
  categories,
  accounts,
}: {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
}) {
  const { money, month, monthShort } = useFormat();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const monthTxs = useMemo(
    () => transactions.filter((t) => monthKey(t.date) === selectedMonth && isReportableTransaction(t)),
    [transactions, selectedMonth],
  );

  const breakdown = (type: 'expense' | 'income') => {
    const filtered = monthTxs.filter((t) => t.type === type);
    const total = sum(filtered.map((t) => t.amount));
    const grouped = new Map<string, { name: string; color: string; amount: number }>();
    for (const t of filtered) {
      const cat = t.categoryId ? catMap.get(t.categoryId) : undefined;
      const key = cat?.id ?? 'uncat';
      const prev = grouped.get(key) ?? {
        name: cat?.name ?? 'Sem categoria',
        color: cat?.color ?? '#94a3b8',
        amount: 0,
      };
      prev.amount += t.amount;
      grouped.set(key, prev);
    }
    const items = Array.from(grouped.values()).sort((a, b) => b.amount - a.amount);
    return { total, items };
  };

  const expenses = useMemo(() => breakdown('expense'), [monthTxs, catMap]);
  const incomes = useMemo(() => breakdown('income'), [monthTxs, catMap]);

  const comparison = useMemo(() => {
    const rows: {
      key: string;
      label: string;
      income: number;
      expense: number;
      incomeCents: number;
      expenseCents: number;
      balanceCents: number;
    }[] = [];
    for (let i = 5; i >= 0; i--) {
      const k = shiftMonthKey(selectedMonth, -i);
      const s = monthSummary(transactions, k);
      rows.push({
        key: k,
        label: monthShort(k),
        income: s.income / 100,
        expense: s.expense / 100,
        incomeCents: s.income,
        expenseCents: s.expense,
        balanceCents: s.balance,
      });
    }
    return rows.map((r, idx) => {
      const prev = idx > 0 ? rows[idx - 1].expenseCents : 0;
      const changePct = prev > 0 ? Math.round(((r.expenseCents - prev) / prev) * 100) : null;
      return { ...r, changePct };
    });
  }, [transactions, selectedMonth, monthShort]);

  const exportCsv = () => {
    const rows = [
      ['Data', 'Tipo', 'Descrição', 'Categoria', 'Subcategoria', 'Conta', 'Pagamento', 'Status', 'Valor', 'Observações', 'Grupo'],
      ...monthTxs.map((t) => [
        t.date,
        t.type === 'income' ? 'Receita' : 'Despesa',
        t.description,
        t.categoryId ? catMap.get(t.categoryId)?.name ?? '' : '',
        t.subcategoryId ? catMap.get(t.subcategoryId)?.name ?? '' : '',
        t.accountId ? accMap.get(t.accountId) ?? '' : '',
        t.paymentMethod,
        t.paid ? 'Pago' : 'Pendente',
        (t.amount / 100).toFixed(2),
        t.notes ?? '',
        t.groupKind ? `${t.groupKind} ${t.groupIndex}/${t.groupTotal}` : '',
      ]),
    ];
    downloadTextFile(`financas-${selectedMonth}-${today()}.csv`, toCSV(rows));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconButton label="Mês anterior" onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}>
            <ChevronLeft className="h-5 w-5" />
          </IconButton>
          <span className="min-w-[140px] text-center text-sm font-semibold capitalize text-slate-800">{month(selectedMonth)}</span>
          <IconButton label="Próximo mês" onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}>
            <ChevronRight className="h-5 w-5" />
          </IconButton>
        </div>

        <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportCsv}>
          Exportar CSV do mês
        </Button>
      </div>

      {/* Por categoria */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Despesas por categoria</h3>
            <span className="text-sm font-semibold text-negative tabular">{money(expenses.total)}</span>
          </div>
          {expenses.items.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Nenhuma despesa neste mês.</p>
          ) : (
            <div className="space-y-3">
              {expenses.items.map((item) => {
                const pct = expenses.total > 0 ? Math.round((item.amount / expenses.total) * 100) : 0;
                return (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-700">
                        <ColorDot color={item.color} />
                        {item.name}
                      </span>
                      <span className="tabular font-medium text-slate-800">
                        {money(item.amount)} <span className="text-xs text-slate-400">({pct}%)</span>
                      </span>
                    </div>
                    <ProgressBar value={pct} tone="negative" size="sm" />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Receitas por categoria</h3>
            <span className="text-sm font-semibold text-positive tabular">{money(incomes.total)}</span>
          </div>
          {incomes.items.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Nenhuma receita neste mês.</p>
          ) : (
            <div className="space-y-3">
              {incomes.items.map((item) => {
                const pct = incomes.total > 0 ? Math.round((item.amount / incomes.total) * 100) : 0;
                return (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-700">
                        <ColorDot color={item.color} />
                        {item.name}
                      </span>
                      <span className="tabular font-medium text-slate-800">
                        {money(item.amount)} <span className="text-xs text-slate-400">({pct}%)</span>
                      </span>
                    </div>
                    <ProgressBar value={pct} tone="positive" size="sm" />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Comparativo de 6 meses */}
      <SectionTitle>Comparativo dos últimos 6 meses</SectionTitle>
      <Card>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparison} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} />
              <Tooltip formatter={(v: number) => money(Math.round(v * 100))} />
              <Bar dataKey="income" name="Receitas" fill="#16a34a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expense" name="Despesas" fill="#dc4b4b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <th className="py-2 pr-3">Mês</th>
                <th className="py-2 px-3 text-right">Receitas</th>
                <th className="py-2 px-3 text-right">Despesas</th>
                <th className="py-2 px-3 text-right">Saldo</th>
                <th className="py-2 pl-3 text-right">Desp. vs ant.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparison.map((r) => (
                <tr key={r.key}>
                  <td className="py-2 pr-3 font-medium capitalize text-slate-700">{month(r.key)}</td>
                  <td className="py-2 px-3 text-right tabular text-positive">{money(r.incomeCents)}</td>
                  <td className="py-2 px-3 text-right tabular text-negative">{money(r.expenseCents)}</td>
                  <td className={`py-2 px-3 text-right tabular font-medium ${r.balanceCents >= 0 ? 'text-slate-900' : 'text-negative'}`}>
                    {money(r.balanceCents)}
                  </td>
                  <td className="py-2 pl-3 text-right tabular text-xs text-slate-500">
                    {r.changePct === null ? '-' : `${r.changePct > 0 ? '+' : ''}${r.changePct}%`}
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
