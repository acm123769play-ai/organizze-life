import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ColorDot,
  EmptyState,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Segmented,
  Select,
  Spinner,
  StatCard,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, removeMany, update, useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { useCategories } from '@/hooks/useCategories';
import { downloadTextFile, toCSV } from '@/lib/csv';
import { currentMonthKey, monthKey, shiftMonthKey, today } from '@/lib/dates';
import { monthSummary } from '@/lib/finance';
import type { Transaction, TransactionType } from '@/types';
import { AccountsTab } from './AccountsTab';
import { BudgetsTab } from './BudgetsTab';
import { CreditCardsTab } from './CreditCardsTab';
import { FinancialGoalsTab } from './FinancialGoalsTab';
import { ForecastTab } from './ForecastTab';
import { MatrixBITab } from './MatrixBITab';
import { ReportsTab } from './ReportsTab';
import { TransactionModal } from './TransactionModal';

type Tab = 'transactions' | 'matrix' | 'cards' | 'budgets' | 'fin-goals' | 'reports' | 'forecast' | 'accounts';

export default function FinancePage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'transactions';
  const setTab = (t: Tab) => setParams({ tab: t }, { replace: true });

  const transactions = useList('transactions');
  const accounts = useList('accounts');
  const creditCards = useList('creditCards');
  const creditCardInvoices = useList('creditCardInvoices');
  const budgets = useList('budgets');
  const financialTransfers = useList('financialTransfers');
  const financialGoals = useList('financialGoals');
  const { all: categories, byId: catById } = useCategories();
  const run = useAction();
  const confirm = useConfirm();

  const [modalInitial, setModalInitial] = useState<(Partial<Transaction> & { type: TransactionType }) | null>(null);
  const [groupDeleteTarget, setGroupDeleteTarget] = useState<Transaction | null>(null);

  if (
    !transactions ||
    !accounts ||
    !creditCards ||
    !creditCardInvoices ||
    !budgets ||
    !financialTransfers ||
    !financialGoals ||
    categories === undefined
  ) {
    return <Spinner />;
  }

  const duplicateTx = async (t: Transaction) => {
    const {
      id: _id,
      userId: _u,
      createdAt: _c,
      updatedAt: _up,
      groupId: _g,
      groupKind: _gk,
      groupIndex: _gi,
      groupTotal: _gt,
      debtPaymentId: _dp,
      ...rest
    } = t;
    await run(() => create('transactions', { ...rest, date: today(), paid: true }), 'Movimentação duplicada');
  };

  const deleteTx = async (t: Transaction) => {
    if (t.groupId) {
      setGroupDeleteTarget(t);
      return;
    }
    const ok = await confirm({ title: 'Excluir movimentação?', message: `Remover "${t.description}"?` });
    if (!ok) return;
    await run(() => remove('transactions', t.id), 'Movimentação excluída');
  };

  const deleteGroup = async (onlyThis: boolean) => {
    const t = groupDeleteTarget;
    if (!t) return;
    setGroupDeleteTarget(null);
    if (onlyThis || !t.groupId) {
      await run(() => remove('transactions', t.id), 'Movimentação excluída');
      return;
    }
    const following = transactions
      .filter((x) => x.groupId === t.groupId && (x.groupIndex ?? 0) >= (t.groupIndex ?? 0))
      .map((x) => x.id);
    await run(() => removeMany('transactions', following), `${following.length} movimentações excluídas`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gestão Financeira"
        subtitle="Controle receitas, despesas, contas e previsões"
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" icon={<Plus className="h-4 w-4 text-positive" />} onClick={() => setModalInitial({ type: 'income', date: today(), paid: true })}>
              Receita
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModalInitial({ type: 'expense', date: today(), paid: true })}>
              Despesa
            </Button>
          </div>
        }
      />

      <div className="overflow-x-auto pb-1">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'transactions', label: 'Lançamentos' },
            { value: 'matrix', label: 'Painel BI' },
            { value: 'cards', label: 'Cartões' },
            { value: 'budgets', label: 'Orçamentos' },
            { value: 'fin-goals', label: 'Metas Fin.' },
            { value: 'reports', label: 'Relatórios' },
            { value: 'forecast', label: 'Previsão' },
            { value: 'accounts', label: 'Contas' },
          ]}
        />
      </div>

      {tab === 'transactions' && (
        <TransactionsTab
          transactions={transactions}
          accounts={accounts}
          categories={categories}
          catById={catById}
          onEdit={(t) => setModalInitial(t)}
          onDuplicate={(t) => void duplicateTx(t)}
          onDelete={(t) => void deleteTx(t)}
          onAdd={() => setModalInitial({ type: 'expense', date: today(), paid: true })}
        />
      )}
      {tab === 'matrix' && <MatrixBITab accounts={accounts} transactions={transactions} categories={categories} />}
      {tab === 'cards' && (
        <CreditCardsTab
          cards={creditCards}
          invoices={creditCardInvoices}
          transactions={transactions}
          accounts={accounts}
        />
      )}
      {tab === 'budgets' && <BudgetsTab budgets={budgets} transactions={transactions} categories={categories} />}
      {tab === 'fin-goals' && <FinancialGoalsTab goals={financialGoals} />}
      {tab === 'reports' && <ReportsTab transactions={transactions} categories={categories} accounts={accounts} />}
      {tab === 'forecast' && <ForecastTab accounts={accounts} transactions={transactions} transfers={financialTransfers} />}
      {tab === 'accounts' && <AccountsTab accounts={accounts} transactions={transactions} transfers={financialTransfers} />}

      {modalInitial && (
        <TransactionModal
          initial={modalInitial}
          accounts={accounts}
          creditCards={creditCards}
          existingTransactions={transactions}
          onClose={() => setModalInitial(null)}
          onDuplicate={(t) => void duplicateTx(t)}
          onDelete={(t) => void deleteTx(t)}
        />
      )}

      <Modal open={!!groupDeleteTarget} onClose={() => setGroupDeleteTarget(null)} title="Excluir série?" size="sm">
        <p className="text-sm text-slate-600">
          Esta movimentação faz parte de uma série ({groupDeleteTarget?.groupIndex}/{groupDeleteTarget?.groupTotal}).
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Button variant="secondary" onClick={() => void deleteGroup(true)}>
            Excluir apenas esta
          </Button>
          <Button variant="danger" onClick={() => void deleteGroup(false)}>
            Excluir esta e todas as seguintes
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function TransactionsTab({
  transactions,
  accounts,
  categories,
  catById,
  onEdit,
  onDuplicate,
  onDelete,
  onAdd,
}: {
  transactions: Transaction[];
  accounts: { id: string; name: string }[];
  categories: { id: string; name: string; kind: string; parentId?: string | null }[];
  catById: Map<string, { id: string; name: string; color: string }>;
  onEdit: (t: Transaction) => void;
  onDuplicate: (t: Transaction) => void;
  onDelete: (t: Transaction) => void;
  onAdd: () => void;
}) {
  const { money, date: fmtDate, month } = useFormat();
  const run = useAction();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const summary = useMemo(() => monthSummary(transactions, selectedMonth), [transactions, selectedMonth]);

  const hasFilters = Boolean(search || typeFilter !== 'all' || categoryFilter || accountFilter || statusFilter !== 'all' || customFrom || customTo);

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('');
    setAccountFilter('');
    setStatusFilter('all');
    setCustomFrom('');
    setCustomTo('');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (customFrom || customTo) {
          if (customFrom && t.date < customFrom) return false;
          if (customTo && t.date > customTo) return false;
        } else {
          if (monthKey(t.date) !== selectedMonth) return false;
        }
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (categoryFilter && t.categoryId !== categoryFilter && t.subcategoryId !== categoryFilter) return false;
        if (accountFilter && t.accountId !== accountFilter) return false;
        if (statusFilter === 'paid' && !t.paid) return false;
        if (statusFilter === 'pending' && t.paid) return false;
        if (q) {
          const hay = `${t.description} ${t.notes ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
  }, [transactions, selectedMonth, customFrom, customTo, typeFilter, categoryFilter, accountFilter, statusFilter, search]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of filtered) {
      const arr = map.get(t.date) ?? [];
      arr.push(t);
      map.set(t.date, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const exportFiltered = () => {
    const rows = [
      ['Data', 'Tipo', 'Descrição', 'Categoria', 'Subcategoria', 'Conta', 'Pagamento', 'Status', 'Valor', 'Observações', 'Grupo'],
      ...filtered.map((t) => [
        t.date,
        t.type === 'income' ? 'Receita' : 'Despesa',
        t.description,
        t.categoryId ? catById.get(t.categoryId)?.name ?? '' : '',
        t.subcategoryId ? catById.get(t.subcategoryId)?.name ?? '' : '',
        t.accountId ? accMap.get(t.accountId) ?? '' : '',
        t.paymentMethod,
        t.paid ? 'Pago' : 'Pendente',
        (t.amount / 100).toFixed(2),
        t.notes ?? '',
        t.groupKind ? `${t.groupKind} ${t.groupIndex}/${t.groupTotal}` : '',
      ]),
    ];
    downloadTextFile(`lancamentos-${today()}.csv`, toCSV(rows));
  };

  return (
    <div className="space-y-4">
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
        <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportFiltered}>
          Exportar CSV
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <StatCard label="Receitas" value={money(summary.income)} tone="positive" />
        <StatCard label="Despesas" value={money(summary.expense)} tone="negative" />
        <StatCard label="Saldo" value={money(summary.balance)} tone={summary.balance >= 0 ? 'neutral' : 'negative'} />
      </div>

      <Card className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar descrição ou observação..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Select
            aria-label="Tipo"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'income' | 'expense')}
            options={[
              { value: 'all', label: 'Todos os tipos' },
              { value: 'income', label: 'Receitas' },
              { value: 'expense', label: 'Despesas' },
            ]}
          />
          <Select
            aria-label="Categoria"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            placeholder="Todas categorias"
            options={categories.filter((c) => !c.parentId && (c.kind === 'income' || c.kind === 'expense')).map((c) => ({ value: c.id, label: c.name }))}
          />
          <Select
            aria-label="Conta"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            placeholder="Todas contas"
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
          />
          <Select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'paid' | 'pending')}
            options={[
              { value: 'all', label: 'Todos status' },
              { value: 'paid', label: 'Pago' },
              { value: 'pending', label: 'Pendente' },
            ]}
          />
          <Input aria-label="Data inicial" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} title="Data inicial" />
          <Input aria-label="Data final" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} title="Data final" />
        </div>
        {hasFilters && (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Limpar filtros
            </Button>
          </div>
        )}
      </Card>

      {groupedByDate.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title="Nenhum lançamento encontrado"
            message={hasFilters ? 'Tente limpar ou ajustar os filtros.' : 'Registre sua primeira receita ou despesa neste mês.'}
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              ) : (
                <Button onClick={onAdd}>Nova movimentação</Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {groupedByDate.map(([d, list]) => (
            <Card key={d} padded={false} className="overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs font-semibold text-slate-500">
                {fmtDate(d)}
              </div>
              <div className="divide-y divide-slate-100">
                {list.map((t) => {
                  const cat = t.categoryId ? catById.get(t.categoryId) : undefined;
                  const sub = t.subcategoryId ? catById.get(t.subcategoryId) : undefined;
                  const accName = t.accountId ? accMap.get(t.accountId) : undefined;
                  return (
                    <div
                      key={t.id}
                      onClick={() => onEdit(t)}
                      className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50"
                    >
                      <ColorDot color={cat?.color} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-slate-900">{t.description}</p>
                          <Badge tone={t.paid ? 'positive' : 'warn'}>{t.paid ? 'Pago' : 'Pendente'}</Badge>
                        </div>
                        <p className="truncate text-xs text-slate-400">
                          {[cat?.name, sub?.name, accName].filter(Boolean).join(' · ') || 'Sem categoria'}
                        </p>
                      </div>
                      <span
                        className={clsx(
                          'shrink-0 text-sm font-semibold tabular',
                          t.type === 'income' ? 'text-positive' : 'text-negative',
                        )}
                      >
                        {t.type === 'income' ? '+' : '−'}
                        {money(t.amount)}
                      </span>
                      <div className="hidden sm:flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                        <IconButton
                          label={t.paid ? 'Marcar como pendente' : 'Marcar como pago'}
                          size="sm"
                          onClick={() => void run(() => update('transactions', t.id, { paid: !t.paid }))}
                        >
                          <CheckCircle2 className={clsx('h-4 w-4', t.paid ? 'text-positive' : 'text-slate-300')} />
                        </IconButton>
                        <IconButton label="Duplicar" size="sm" onClick={() => onDuplicate(t)}>
                          <Copy className="h-4 w-4" />
                        </IconButton>
                        <IconButton label="Editar" size="sm" onClick={() => onEdit(t)}>
                          <Edit2 className="h-4 w-4" />
                        </IconButton>
                        <IconButton label="Excluir" size="sm" tone="danger" onClick={() => onDelete(t)}>
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
