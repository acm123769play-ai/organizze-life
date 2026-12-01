import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CreditCard, Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, Select, Spinner, StatCard } from '@/components/ui';
import { useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { computeDebt, DEBT_STATUS_LABEL } from '@/lib/debts';
import { sum } from '@/lib/money';
import type { DebtStatus } from '@/types';
import { DebtModal } from './DebtModal';

type SortBy = 'due' | 'balance' | 'interest';

export const STATUS_TONE: Record<DebtStatus, 'neutral' | 'brand' | 'negative' | 'positive'> = {
  pending: 'neutral',
  in_progress: 'brand',
  overdue: 'negative',
  paid: 'positive',
};

export default function DebtsPage() {
  const { money, date: fmtDate } = useFormat();
  const debts = useList('debts');
  const payments = useList('debtPayments');

  const [sortBy, setSortBy] = useState<SortBy>('due');
  const [statusFilter, setStatusFilter] = useState<'all' | DebtStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const enriched = useMemo(() => {
    if (!debts || !payments) return [];
    return debts.map((d) => ({ debt: d, computed: computeDebt(d, payments) }));
  }, [debts, payments]);

  const totals = useMemo(() => {
    const active = enriched.filter((e) => e.computed.status !== 'paid');
    const overdue = enriched.filter((e) => e.computed.status === 'overdue');
    return {
      outstanding: sum(active.map((e) => e.computed.outstanding)),
      overdueCount: overdue.length,
      overdueAmount: sum(overdue.map((e) => e.computed.overdueInstallments * e.debt.installmentAmount)),
      monthlyInstallments: sum(active.map((e) => Math.min(e.debt.installmentAmount, e.computed.outstanding))),
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const list = enriched.filter((e) => statusFilter === 'all' || e.computed.status === statusFilter);
    return [...list].sort((a, b) => {
      if (sortBy === 'balance') return b.computed.outstanding - a.computed.outstanding;
      if (sortBy === 'interest') return (b.debt.interestRate ?? 0) - (a.debt.interestRate ?? 0);
      const da = a.computed.nextDueDate ?? '9999-12-31';
      const db = b.computed.nextDueDate ?? '9999-12-31';
      return da.localeCompare(db);
    });
  }, [enriched, statusFilter, sortBy]);

  if (!debts || !payments) return <Spinner />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Minhas Dívidas"
        subtitle="Acompanhe saldos, parcelas e previsão de quitação"
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
            Nova dívida
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Total em aberto" value={money(totals.outstanding)} tone={totals.outstanding > 0 ? 'negative' : 'positive'} />
        <StatCard
          label="Em atraso"
          value={totals.overdueCount > 0 ? `${totals.overdueCount} (${money(totals.overdueAmount)})` : 'Nenhuma'}
          tone={totals.overdueCount > 0 ? 'negative' : 'positive'}
          icon={totals.overdueCount > 0 ? <AlertTriangle className="h-4 w-4 text-negative" /> : undefined}
        />
        <StatCard label="Parcelas mensais" value={money(totals.monthlyInstallments)} />
      </div>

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

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={CreditCard}
            title="Nenhuma dívida cadastrada"
            message={debts.length > 0 ? 'Tente alterar o filtro de status.' : 'Cadastre uma dívida ou financiamento para acompanhar parcelas e pagamentos.'}
            action={debts.length === 0 ? <Button onClick={() => setModalOpen(true)}>Adicionar dívida</Button> : undefined}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map(({ debt, computed }) => (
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

      {modalOpen && <DebtModal onClose={() => setModalOpen(false)} />}
    </div>
  );
}
