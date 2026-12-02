import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { Badge, Button, Card, ColorDot, IconButton, Segmented, Select, StatCard } from '@/components/ui';
import { useFormat } from '@/context/settings';
import { downloadTextFile, toCSV } from '@/lib/csv';
import { currentMonthKey, shiftMonthKey, today } from '@/lib/dates';
import { buildFinancialMatrix } from '@/lib/matrix';
import type { Account, Category, Transaction } from '@/types';

function formatMonthCol(ym: string): string {
  const [y, m] = ym.split('-');
  return `${m}/${y}`;
}

export function MatrixBITab({
  accounts,
  transactions,
  categories,
}: {
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
}) {
  const { money } = useFormat();
  const [startMonth, setStartMonth] = useState(currentMonthKey());
  const [monthCount, setMonthCount] = useState<'6' | '12'>('12');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [rowSearch, setRowSearch] = useState('');

  const matrix = useMemo(
    () => buildFinancialMatrix(accounts, transactions, categories, startMonth, Number(monthCount), categoryFilter),
    [accounts, transactions, categories, startMonth, monthCount, categoryFilter],
  );

  const q = rowSearch.trim().toLowerCase();
  const filteredExpenseRows = useMemo(
    () => (q ? matrix.expenseRows.filter((r) => r.label.toLowerCase().includes(q)) : matrix.expenseRows),
    [matrix.expenseRows, q],
  );
  const filteredIncomeRows = useMemo(
    () => (q ? matrix.incomeRows.filter((r) => r.label.toLowerCase().includes(q)) : matrix.incomeRows),
    [matrix.incomeRows, q],
  );

  const chartData = useMemo(
    () =>
      matrix.monthTotals.map((m) => ({
        label: formatMonthCol(m.month),
        income: m.income / 100,
        expense: m.expense / 100,
        accumulated: m.accumulated / 100,
      })),
    [matrix.monthTotals],
  );

  const topCat = matrix.expenseByCategory[0];
  const endMonth = matrix.months[matrix.months.length - 1] ?? startMonth;

  const exportMatrixCsv = () => {
    const headers = ['Item', ...matrix.months.map(formatMonthCol), 'Total'];
    const fmt = (cents: number) => (cents / 100).toFixed(2);
    const rows: (string | number)[][] = [headers];

    for (const r of filteredExpenseRows) {
      rows.push([r.label, ...matrix.months.map((m) => fmt(r.byMonth[m] ?? 0)), fmt(r.total)]);
    }
    rows.push(['Total Despesas', ...matrix.monthTotals.map((t) => fmt(t.expense)), fmt(matrix.totalExpense)]);
    for (const r of filteredIncomeRows) {
      rows.push([r.label, ...matrix.months.map((m) => fmt(r.byMonth[m] ?? 0)), fmt(r.total)]);
    }
    rows.push(['Total Ganhos', ...matrix.monthTotals.map((t) => fmt(t.income)), fmt(matrix.totalIncome)]);
    rows.push(['Resumo Mensal', ...matrix.monthTotals.map((t) => fmt(t.net)), fmt(matrix.netPeriod)]);
    rows.push(['Saldo Acumulado', ...matrix.monthTotals.map((t) => fmt(t.accumulated)), '']);

    downloadTextFile(`matriz-bi-${startMonth}-${today()}.csv`, toCSV(rows));
  };

  return (
    <div className="space-y-5">
      {/* Barra de controles estilo Power BI */}
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <IconButton label="Período anterior" onClick={() => setStartMonth((m) => shiftMonthKey(m, -1))}>
            <ChevronLeft className="h-5 w-5" />
          </IconButton>
          <span className="min-w-[140px] text-center text-sm font-semibold tabular text-slate-800">
            {formatMonthCol(startMonth)} a {formatMonthCol(endMonth)}
          </span>
          <IconButton label="Próximo período" onClick={() => setStartMonth((m) => shiftMonthKey(m, 1))}>
            <ChevronRight className="h-5 w-5" />
          </IconButton>
          <Segmented
            size="sm"
            value={monthCount}
            onChange={setMonthCount}
            options={[
              { value: '6', label: '6 meses' },
              { value: '12', label: '12 meses' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filtrar categoria"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            placeholder="Todas categorias"
            options={categories
              .filter((c) => !c.parentId && (c.kind === 'income' || c.kind === 'expense'))
              .map((c) => ({ value: c.id, label: c.name }))}
            wrapperClassName="w-44"
          />
          <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportMatrixCsv}>
            Exportar Matriz
          </Button>
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Receitas no período" value={money(matrix.totalIncome)} tone="positive" />
        <StatCard label="Despesas no período" value={money(matrix.totalExpense)} tone="negative" />
        <StatCard
          label="Resultado líquido"
          value={money(matrix.netPeriod)}
          tone={matrix.netPeriod >= 0 ? 'positive' : 'negative'}
          hint={<Badge tone={matrix.savingsRatePct >= 0 ? 'positive' : 'negative'}>Poupança: {matrix.savingsRatePct}%</Badge>}
        />
        <StatCard
          label="Média mensal (desp.)"
          value={money(matrix.avgMonthlyExpense)}
          hint={topCat ? `Maior: ${topCat.name} (${topCat.pct}%)` : undefined}
        />
      </div>

      {/* Gráficos Power BI */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Fluxo mensal e saldo acumulado</h3>
            <span className="text-xs text-slate-400">Receitas, despesas e linha acumulada</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip formatter={(v: number) => money(Math.round(v * 100))} />
                <Bar dataKey="income" name="Receitas" fill="#16a34a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Despesas" fill="#dc4b4b" radius={[4, 4, 0, 0]} />
                <Line type="monotone" dataKey="accumulated" name="Saldo acumulado" stroke="#1e3a8a" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Despesas por categoria</h3>
            {categoryFilter && (
              <button type="button" onClick={() => setCategoryFilter('')} className="text-xs text-brand-700 hover:underline">
                Limpar
              </button>
            )}
          </div>
          {matrix.expenseByCategory.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">Sem despesas no período.</p>
          ) : (
            <div className="space-y-3">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={matrix.expenseByCategory}
                      dataKey="amount"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={2}
                      onClick={(entry) => {
                        if (entry?.id && entry.id !== 'uncat') {
                          setCategoryFilter((cur) => (cur === entry.id ? '' : entry.id));
                        }
                      }}
                    >
                      {matrix.expenseByCategory.map((c) => (
                        <Cell key={c.id} fill={c.color} className="cursor-pointer" />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => money(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                {matrix.expenseByCategory.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => c.id !== 'uncat' && setCategoryFilter((cur) => (cur === c.id ? '' : c.id))}
                    className="flex w-full items-center justify-between rounded px-1 py-0.5 text-xs hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-1.5 truncate text-slate-700">
                      <ColorDot color={c.color} />
                      {c.name}
                    </span>
                    <span className="tabular font-medium text-slate-800">{c.pct}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Matriz Mensal estilo planilha */}
      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Visão mensal detalhada</h3>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={rowSearch}
              onChange={(e) => setRowSearch(e.target.value)}
              placeholder="Filtrar linha..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-slate-700">
                <th className="sticky left-0 z-10 min-w-[180px] bg-slate-100 px-3 py-2.5 text-left font-semibold">Mês</th>
                {matrix.months.map((m) => (
                  <th key={m} className="min-w-[96px] px-2.5 py-2.5 text-right font-semibold tabular">
                    {formatMonthCol(m)}
                  </th>
                ))}
                <th className="min-w-[104px] bg-slate-200/60 px-3 py-2.5 text-right font-semibold tabular">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExpenseRows.map((r) => (
                <tr key={`exp-${r.label}`} className="hover:bg-slate-50/70">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2 font-medium text-slate-700">{r.label}</td>
                  {matrix.months.map((m) => {
                    const val = r.byMonth[m] ?? 0;
                    return (
                      <td key={m} className={clsx('px-2.5 py-2 text-right tabular', val > 0 ? 'text-slate-800' : 'text-slate-300')}>
                        {money(val)}
                      </td>
                    );
                  })}
                  <td className="bg-slate-50 px-3 py-2 text-right font-semibold tabular text-slate-900">{money(r.total)}</td>
                </tr>
              ))}

              {/* Total Despesas */}
              <tr className="border-y border-slate-300 bg-slate-100 font-semibold text-slate-900">
                <td className="sticky left-0 z-10 bg-slate-100 px-3 py-2.5">Total Despesas</td>
                {matrix.monthTotals.map((t) => (
                  <td key={t.month} className="px-2.5 py-2.5 text-right tabular">
                    {money(t.expense)}
                  </td>
                ))}
                <td className="bg-slate-200/70 px-3 py-2.5 text-right tabular">{money(matrix.totalExpense)}</td>
              </tr>

              {filteredIncomeRows.map((r) => (
                <tr key={`inc-${r.label}`} className="hover:bg-slate-50/70">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2 font-medium text-slate-700">{r.label}</td>
                  {matrix.months.map((m) => {
                    const val = r.byMonth[m] ?? 0;
                    return (
                      <td key={m} className={clsx('px-2.5 py-2 text-right tabular', val > 0 ? 'text-slate-800' : 'text-slate-300')}>
                        {money(val)}
                      </td>
                    );
                  })}
                  <td className="bg-slate-50 px-3 py-2 text-right font-semibold tabular text-positive">{money(r.total)}</td>
                </tr>
              ))}

              {/* Total Ganhos */}
              <tr className="border-y border-slate-300 bg-slate-100 font-semibold text-slate-900">
                <td className="sticky left-0 z-10 bg-slate-100 px-3 py-2.5">Total Ganhos</td>
                {matrix.monthTotals.map((t) => (
                  <td key={t.month} className="px-2.5 py-2.5 text-right tabular">
                    {money(t.income)}
                  </td>
                ))}
                <td className="bg-slate-200/70 px-3 py-2.5 text-right tabular text-positive">{money(matrix.totalIncome)}</td>
              </tr>

              {/* Resumo Mensal */}
              <tr className="border-b border-slate-200 font-semibold">
                <td className="sticky left-0 z-10 bg-white px-3 py-2.5 text-slate-900">Resumo Mensal</td>
                {matrix.monthTotals.map((t) => (
                  <td
                    key={t.month}
                    className={clsx(
                      'px-2.5 py-2.5 text-right tabular',
                      t.net > 0 ? 'bg-green-50 text-positive' : t.net < 0 ? 'bg-red-50 text-negative' : 'text-slate-500',
                    )}
                  >
                    {money(t.net)}
                  </td>
                ))}
                <td
                  className={clsx(
                    'px-3 py-2.5 text-right tabular',
                    matrix.netPeriod >= 0 ? 'bg-green-100/70 text-positive' : 'bg-red-100/70 text-negative',
                  )}
                >
                  {money(matrix.netPeriod)}
                </td>
              </tr>

              {/* Saldo Acumulado */}
              <tr className="bg-slate-900 font-semibold text-white">
                <td className="sticky left-0 z-10 bg-slate-900 px-3 py-2.5">Saldo Acumulado</td>
                {matrix.monthTotals.map((t) => (
                  <td key={t.month} className={clsx('px-2.5 py-2.5 text-right tabular', t.accumulated < 0 && 'text-red-300')}>
                    {money(t.accumulated)}
                  </td>
                ))}
                <td className="bg-slate-950 px-3 py-2.5 text-right tabular">
                  {money(matrix.monthTotals.at(-1)?.accumulated ?? 0)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
