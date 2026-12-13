import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Plus,
  Search,
  Table2,
  TrendingDown,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  PageHeader,
  ProgressBar,
  Segmented,
  Select,
  Spinner,
  StatCard,
  useAction,
} from '@/components/ui';
import { update, useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { downloadTextFile, toCSV } from '@/lib/csv';
import { currentMonthKey, shiftMonthKey, today } from '@/lib/dates';
import { buildDebtMatrix, computeDebt, DEBT_STATUS_LABEL, type DebtMatrixRow } from '@/lib/debts';
import { sum } from '@/lib/money';
import type { DebtStatus, Transaction } from '@/types';
import { DebtModal } from './DebtModal';
import { DebtSimulatorPanel } from './DebtSimulatorPanel';

type ViewTab = 'matrix' | 'cards' | 'simulator';
type SortBy = 'due' | 'balance' | 'interest';
type MatrixFilter = 'all' | 'open' | 'paid';

export const STATUS_TONE: Record<DebtStatus, 'neutral' | 'brand' | 'negative' | 'positive'> = {
  pending: 'neutral',
  in_progress: 'brand',
  overdue: 'negative',
  paid: 'positive',
};

function formatMonthCol(ym: string): string {
  const [y, m] = ym.split('-');
  return `${m}/${y}`;
}

function formatMonthShort(ym: string): string {
  const [y, m] = ym.split('-');
  return `${m}/${y.slice(2)}`;
}

export default function DebtsPage() {
  const { money, date: fmtDate } = useFormat();
  const run = useAction();

  const debts = useList('debts');
  const payments = useList('debtPayments');
  const transactions = useList('transactions');
  const categories = useList('categories');

  const [view, setView] = useState<ViewTab>('matrix');
  const [startMonth, setStartMonth] = useState(currentMonthKey());
  const [monthCount, setMonthCount] = useState<'6' | '12'>('12');
  const [matrixFilter, setMatrixFilter] = useState<MatrixFilter>('all');
  const [search, setSearch] = useState('');

  const [sortBy, setSortBy] = useState<SortBy>('due');
  const [statusFilter, setStatusFilter] = useState<'all' | DebtStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const matrix = useMemo(() => {
    if (!debts || !payments || !transactions || !categories) return null;
    return buildDebtMatrix(debts, payments, transactions, categories, startMonth, Number(monthCount));
  }, [debts, payments, transactions, categories, startMonth, monthCount]);

  const txById = useMemo(() => new Map((transactions ?? []).map((t) => [t.id, t])), [transactions]);

  const filteredMatrixRows = useMemo(() => {
    if (!matrix) return [];
    const q = search.trim().toLowerCase();
    return matrix.rows.filter((r) => {
      if (matrixFilter === 'open' && r.outstanding <= 0) return false;
      if (matrixFilter === 'paid' && r.outstanding > 0) return false;
      if (q && !r.label.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [matrix, matrixFilter, search]);

  const enriched = useMemo(() => {
    if (!debts || !payments) return [];
    return debts.map((d) => ({ debt: d, computed: computeDebt(d, payments) }));
  }, [debts, payments]);

  const contractTotals = useMemo(() => {
    const active = enriched.filter((e) => e.computed.status !== 'paid');
    const overdue = enriched.filter((e) => e.computed.status === 'overdue');
    return {
      overdueCount: overdue.length,
      overdueAmount: sum(overdue.map((e) => e.computed.overdueInstallments * e.debt.installmentAmount)),
      monthlyInstallments: sum(active.map((e) => Math.min(e.debt.installmentAmount, e.computed.outstanding))),
    };
  }, [enriched]);

  const filteredContracts = useMemo(() => {
    const list = enriched.filter((e) => statusFilter === 'all' || e.computed.status === statusFilter);
    return [...list].sort((a, b) => {
      if (sortBy === 'balance') return b.computed.outstanding - a.computed.outstanding;
      if (sortBy === 'interest') return (b.debt.interestRate ?? 0) - (a.debt.interestRate ?? 0);
      const da = a.computed.nextDueDate ?? '9999-12-31';
      const db = b.computed.nextDueDate ?? '9999-12-31';
      return da.localeCompare(db);
    });
  }, [enriched, statusFilter, sortBy]);

  if (!debts || !payments || !transactions || !categories || !matrix) return <Spinner />;

  const toggleCellPaid = async (txIds: string[], currentlyAllPaid: boolean) => {
    if (txIds.length === 0) return;
    const nextPaid = !currentlyAllPaid;
    await run(async () => {
      for (const id of txIds) {
        const tx: Transaction | undefined = txById.get(id);
        if (tx && tx.paid !== nextPaid) {
          await update('transactions', id, { paid: nextPaid });
        }
      }
      return true;
    }, nextPaid ? 'Parcela marcada como paga' : 'Parcela marcada como pendente');
  };

  const exportCsv = () => {
    const headers = ['Credor / Cartão', ...matrix.months.map(formatMonthCol), 'Em aberto', 'Quitação'];
    const fmt = (cents: number) => (cents / 100).toFixed(2);
    const csvRows: (string | number)[][] = [headers];
    for (const r of filteredMatrixRows) {
      csvRows.push([
        r.label,
        ...matrix.months.map((m) => fmt(r.byMonth[m]?.amount ?? 0)),
        fmt(r.outstanding),
        r.payoffMonth ? formatMonthCol(r.payoffMonth) : 'Quitada',
      ]);
    }
    csvRows.push(['Total Mensal', ...matrix.monthTotals.map((t) => fmt(t.total)), fmt(matrix.totalOutstanding), '']);
    csvRows.push(['Saldo Restante', ...matrix.monthTotals.map((t) => fmt(t.remainingAfter)), '', '']);
    downloadTextFile(`dividas-planilha-${startMonth}-${today()}.csv`, toCSV(csvRows));
  };

  const endMonth = matrix.months[matrix.months.length - 1] ?? startMonth;
  const paidPct = matrix.totalAll > 0 ? Math.round((matrix.totalPaid / matrix.totalAll) * 100) : 100;

  const chartData = matrix.monthTotals.map((m) => ({
    label: formatMonthShort(m.month),
    pago: m.paid / 100,
    pendente: m.pending / 100,
    restante: m.remainingAfter / 100,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Minhas Dívidas"
        subtitle="Visão automatizada de cartões, faturas e contratos até a quitação"
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
            Nova dívida
          </Button>
        }
      />

      {/* KPIs responsivos */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total em aberto"
          value={money(matrix.totalOutstanding)}
          tone={matrix.totalOutstanding > 0 ? 'negative' : 'positive'}
          icon={<TrendingDown className="h-4 w-4 text-negative" />}
        />
        <StatCard
          label="Vencimento no mês"
          value={money(matrix.currentMonthTotal)}
          hint={matrix.currentMonthPending > 0 ? `${money(matrix.currentMonthPending)} pendente` : 'Tudo pago no mês'}
          tone={matrix.currentMonthPending > 0 ? 'neutral' : 'positive'}
        />
        <StatCard
          label="Já quitado"
          value={money(matrix.totalPaid)}
          hint={`${paidPct}% do total`}
          tone="positive"
          icon={<CheckCircle2 className="h-4 w-4 text-positive" />}
        />
        <StatCard
          label="Previsão de quitação"
          value={matrix.payoffMonth ? formatMonthCol(matrix.payoffMonth) : 'Quitado!'}
          tone={matrix.payoffMonth ? 'neutral' : 'positive'}
          icon={<CalendarCheck2 className="h-4 w-4 text-brand-700" />}
        />
      </div>

      {/* Alternador de visualização */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'matrix', label: 'Planilha Mensal' },
            { value: 'cards', label: `Contratos (${debts.length})` },
            { value: 'simulator', label: 'Simulador' },
          ]}
        />
        {contractTotals.overdueCount > 0 && (
          <Badge tone="negative">
            <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
            {contractTotals.overdueCount} contrato(s) em atraso ({money(contractTotals.overdueAmount)})
          </Badge>
        )}
      </div>

      {view === 'matrix' && (
        <div className="space-y-4">
          {/* Barra de controles */}
          <Card className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <IconButton label="Período anterior" onClick={() => setStartMonth((m) => shiftMonthKey(m, -1))}>
                <ChevronLeft className="h-5 w-5" />
              </IconButton>
              <span className="min-w-[132px] text-center text-sm font-semibold tabular text-slate-800">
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
                  { value: '6', label: '6m' },
                  { value: '12', label: '12m' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-44">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  aria-label="Buscar credor ou cartão"
                  placeholder="Buscar cartão..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select
                aria-label="Filtrar dívidas"
                value={matrixFilter}
                onChange={(e) => setMatrixFilter(e.target.value as MatrixFilter)}
                options={[
                  { value: 'all', label: 'Todas' },
                  { value: 'open', label: 'Em aberto' },
                  { value: 'paid', label: 'Quitadas' },
                ]}
                wrapperClassName="w-32"
              />
              <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportCsv}>
                CSV
              </Button>
            </div>
          </Card>

          {filteredMatrixRows.length === 0 ? (
            <Card>
              <EmptyState
                icon={Table2}
                title="Nenhuma dívida ou fatura encontrada"
                message="Cadastre uma dívida ou lance despesas no cartão de crédito em Finanças para visualizar automaticamente aqui."
                action={<Button onClick={() => setModalOpen(true)}>Adicionar dívida</Button>}
              />
            </Card>
          ) : (
            <>
              {/* Tabela estilo planilha (Desktop) */}
              <Card padded={false} className="hidden overflow-hidden md:block">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500">
                  <span>Clique em qualquer valor de cartão para alternar entre Pago e Pendente.</span>
                  <span className="font-medium text-slate-700">{filteredMatrixRows.length} item(ns)</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="sticky left-0 z-10 min-w-[200px] bg-slate-50 px-3 py-2.5 font-semibold">Credor / Cartão</th>
                        {matrix.months.map((m) => (
                          <th key={m} className="min-w-[88px] px-2.5 py-2.5 text-right font-semibold tabular">
                            {formatMonthShort(m)}
                          </th>
                        ))}
                        <th className="min-w-[100px] bg-slate-100 px-3 py-2.5 text-right font-semibold">Em aberto</th>
                        <th className="min-w-[80px] bg-slate-100 px-3 py-2.5 text-right font-semibold">Quitação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMatrixRows.map((row) => (
                        <DebtSpreadsheetRow
                          key={row.id}
                          row={row}
                          months={matrix.months}
                          money={money}
                          onToggle={(txIds, allPaid) => void toggleCellPaid(txIds, allPaid)}
                        />
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                        <td className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5">Total mensal</td>
                        {matrix.monthTotals.map((t) => (
                          <td key={t.month} className="px-2.5 py-2.5 text-right tabular">
                            {t.total > 0 ? money(t.total) : '-'}
                          </td>
                        ))}
                        <td className="bg-slate-100 px-3 py-2.5 text-right tabular text-negative">
                          {money(matrix.totalOutstanding)}
                        </td>
                        <td className="bg-slate-100 px-3 py-2.5 text-right tabular text-brand-700">
                          {matrix.payoffMonth ? formatMonthShort(matrix.payoffMonth) : 'Quitado'}
                        </td>
                      </tr>
                      <tr className="bg-slate-900 font-semibold text-white">
                        <td className="sticky left-0 z-10 bg-slate-900 px-3 py-2.5">Saldo restante após o mês</td>
                        {matrix.monthTotals.map((t) => (
                          <td key={t.month} className="px-2.5 py-2.5 text-right tabular">
                            {money(t.remainingAfter)}
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-right tabular text-emerald-300">R$ 0,00</td>
                        <td className="px-3 py-2.5 text-right text-slate-300">Meta</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>

              {/* Cards responsivos (Mobile) */}
              <div className="space-y-3 md:hidden">
                {filteredMatrixRows.map((row) => (
                  <Card key={row.id} className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {row.debtId ? (
                          <Link to={`/debts/${row.debtId}`} className="block truncate text-sm font-semibold text-brand-700 hover:underline">
                            {row.label}
                          </Link>
                        ) : (
                          <h3 className="truncate text-sm font-semibold text-slate-900">{row.label}</h3>
                        )}
                        <p className="text-xs text-slate-500">
                          {row.payoffMonth ? `Quita em ${formatMonthCol(row.payoffMonth)}` : 'Quitada'}
                        </p>
                      </div>
                      <Badge tone={row.outstanding === 0 ? 'positive' : 'brand'}>
                        {row.outstanding === 0 ? 'Quitada' : money(row.outstanding)}
                      </Badge>
                    </div>

                    <ProgressBar value={row.progress} tone={row.outstanding === 0 ? 'positive' : 'brand'} />

                    <div className="grid grid-cols-3 gap-1.5">
                      {matrix.months
                        .filter((m) => (row.byMonth[m]?.amount ?? 0) > 0)
                        .map((m) => {
                          const cell = row.byMonth[m]!;
                          const clickable = cell.txIds.length > 0;
                          return (
                            <button
                              key={m}
                              type="button"
                              disabled={!clickable}
                              onClick={() => clickable && void toggleCellPaid(cell.txIds, cell.allPaid)}
                              className={clsx(
                                'rounded-lg border px-2 py-1.5 text-left transition-colors',
                                cell.allPaid
                                  ? 'border-positive/30 bg-positive-soft text-positive'
                                  : cell.overdue
                                    ? 'border-negative/30 bg-negative-soft text-negative'
                                    : 'border-slate-200 bg-slate-50 text-slate-800',
                              )}
                            >
                              <div className="flex items-center justify-between text-[10px] font-medium opacity-80">
                                <span>{formatMonthShort(m)}</span>
                                {cell.allPaid && <CheckCircle2 className="h-3 w-3" />}
                              </div>
                              <div className="text-xs font-semibold tabular">{money(cell.amount)}</div>
                            </button>
                          );
                        })}
                    </div>
                  </Card>
                ))}
              </div>

              {/* Gráfico de redução das dívidas */}
              <Card>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Evolução e quitação mensal</h3>
                    <p className="text-xs text-slate-500">Parcelas pagas, pendentes e queda do saldo devedor</p>
                  </div>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={54} />
                      <Tooltip formatter={(v: number) => money(Math.round(v * 100))} />
                      <Bar dataKey="pago" name="Pago" stackId="a" fill="#16a34a" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="pendente" name="Pendente" stackId="a" fill="#2550eb" radius={[4, 4, 0, 0]} />
                      <Line type="monotone" dataKey="restante" name="Saldo restante" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      {view === 'cards' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filtrar por status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | DebtStatus)}
              options={[
                { value: 'all', label: 'Todos os status' },
                { value: 'overdue', label: 'Atrasada' },
                { value: 'in_progress', label: 'Em andamento' },
                { value: 'pending', label: 'Pendente' },
                { value: 'paid', label: 'Paga' },
              ]}
              wrapperClassName="w-44"
            />
            <Select
              aria-label="Ordenar por"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              options={[
                { value: 'due', label: 'Ordenar: Vencimento' },
                { value: 'balance', label: 'Ordenar: Saldo devedor' },
                { value: 'interest', label: 'Ordenar: Taxa de juros' },
              ]}
              wrapperClassName="w-48"
            />
          </div>

          {filteredContracts.length === 0 ? (
            <Card>
              <EmptyState
                icon={CreditCard}
                title="Nenhum contrato cadastrado"
                message={
                  debts.length > 0
                    ? 'Tente alterar o filtro de status.'
                    : 'Seus cartões de crédito já aparecem automaticamente na aba Planilha Mensal. Use esta aba para financiamentos ou empréstimos com juros.'
                }
                action={<Button onClick={() => setModalOpen(true)}>Adicionar contrato</Button>}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredContracts.map(({ debt, computed }) => (
                <Link key={debt.id} to={`/debts/${debt.id}`} className="block focus-ring rounded-2xl">
                  <Card className="h-full space-y-3 transition-shadow hover:shadow-pop">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-slate-900">{debt.creditor}</h3>
                        {debt.description && <p className="truncate text-xs text-slate-500">{debt.description}</p>}
                      </div>
                      <Badge tone={STATUS_TONE[computed.status]}>{DEBT_STATUS_LABEL[computed.status]}</Badge>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <span className="text-lg font-semibold tabular text-slate-900">{money(computed.outstanding)}</span>
                      <span className="text-xs text-slate-400 tabular">de {money(debt.originalAmount)}</span>
                    </div>

                    <ProgressBar
                      value={computed.progress}
                      tone={computed.status === 'paid' ? 'positive' : computed.status === 'overdue' ? 'negative' : 'brand'}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {computed.paidInstallments} de {debt.totalInstallments} parcelas
                      </span>
                      {computed.nextDueDate ? (
                        <span className={computed.status === 'overdue' ? 'font-medium text-negative' : ''}>
                          Próxima: {fmtDate(computed.nextDueDate)} · {money(Math.min(debt.installmentAmount, computed.outstanding))}
                        </span>
                      ) : (
                        <span className="font-medium text-positive">Quitada</span>
                      )}
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'simulator' && <DebtSimulatorPanel debts={debts} payments={payments} />}

      {modalOpen && <DebtModal onClose={() => setModalOpen(false)} />}
    </div>
  );
}

function DebtSpreadsheetRow({
  row,
  months,
  money,
  onToggle,
}: {
  row: DebtMatrixRow;
  months: string[];
  money: (cents: number) => string;
  onToggle: (txIds: string[], allPaid: boolean) => void;
}) {
  return (
    <tr className="hover:bg-slate-50/70">
      <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-medium text-slate-800">
        {row.debtId ? (
          <Link to={`/debts/${row.debtId}`} className="text-brand-700 hover:underline">
            {row.label}
          </Link>
        ) : (
          row.label
        )}
      </td>
      {months.map((m) => {
        const cell = row.byMonth[m];
        if (!cell || cell.amount === 0) {
          return (
            <td key={m} className="px-2.5 py-2.5 text-right tabular text-slate-300">
              -
            </td>
          );
        }
        const clickable = cell.txIds.length > 0;
        return (
          <td key={m} className="px-1.5 py-1.5 text-right">
            <button
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onToggle(cell.txIds, cell.allPaid)}
              title={clickable ? (cell.allPaid ? 'Pago (clique para reabrir)' : 'Pendente (clique para marcar como pago)') : undefined}
              className={clsx(
                'inline-flex w-full items-center justify-end gap-1 rounded-md px-1.5 py-1 text-right font-medium tabular transition-colors',
                cell.allPaid
                  ? 'bg-positive-soft text-positive hover:bg-emerald-100'
                  : cell.overdue
                    ? 'bg-negative-soft text-negative hover:bg-rose-100'
                    : clickable
                      ? 'bg-slate-100 text-slate-800 hover:bg-brand-50 hover:text-brand-800'
                      : 'text-slate-700',
              )}
            >
              {cell.allPaid && <CheckCircle2 className="h-3 w-3 shrink-0" />}
              <span>{money(cell.amount)}</span>
            </button>
          </td>
        );
      })}
      <td className="bg-slate-50/80 px-3 py-2.5 text-right font-semibold tabular text-slate-900">
        {row.outstanding > 0 ? money(row.outstanding) : <span className="text-positive">R$ 0,00</span>}
      </td>
      <td className="bg-slate-50/80 px-3 py-2.5 text-right tabular text-slate-600">
        {row.payoffMonth ? formatMonthShort(row.payoffMonth) : <span className="font-medium text-positive">Quitada</span>}
      </td>
    </tr>
  );
}
