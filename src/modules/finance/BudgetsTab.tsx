import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Copy, Edit2, PieChart, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ColorDot,
  EmptyState,
  IconButton,
  Input,
  Modal,
  MoneyInput,
  ProgressBar,
  Select,
  StatCard,
  useAction,
  useConfirm,
  useToast,
} from '@/components/ui';
import { bulkCreate, create, remove, update } from '@/data/api';
import { useFormat } from '@/context/settings';
import { currentMonthKey, shiftMonthKey } from '@/lib/dates';
import { computeBudgetUsage } from '@/lib/finance';
import { sum } from '@/lib/money';
import type { Budget, Category, Transaction } from '@/types';

export function BudgetsTab({
  budgets,
  transactions,
  categories,
}: {
  budgets: Budget[];
  transactions: Transaction[];
  categories: Category[];
}) {
  const { money, month } = useFormat();
  const run = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());
  const [editing, setEditing] = useState<Budget | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === 'expense' && !c.parentId).sort((a, b) => a.name.localeCompare(b.name)),
    [categories],
  );
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const usage = useMemo(() => computeBudgetUsage(budgets, transactions, selectedMonth), [budgets, transactions, selectedMonth]);

  const totalPlanned = sum(usage.map((u) => u.budget.limitAmount));
  const totalSpent = sum(usage.map((u) => u.spent));
  const totalRemaining = totalPlanned - totalSpent;
  const alertsCount = usage.filter((u) => u.status !== 'ok').length;

  const openNew = () => {
    const usedCats = new Set(usage.map((u) => u.budget.categoryId));
    const firstAvailable = expenseCategories.find((c) => !usedCats.has(c.id))?.id ?? expenseCategories[0]?.id ?? '';
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      month: selectedMonth,
      categoryId: firstAvailable,
      limitAmount: 0,
      alertPercent: 80,
      notes: '',
    });
    setModalOpen(true);
  };

  const duplicatePreviousMonth = async () => {
    const prevMonth = shiftMonthKey(selectedMonth, -1);
    const prevBudgets = budgets.filter((b) => b.month === prevMonth);
    if (prevBudgets.length === 0) {
      toast.info(`Nenhum orçamento encontrado em ${month(prevMonth)}.`);
      return;
    }
    const existingCats = new Set(usage.map((u) => u.budget.categoryId));
    const toCreate = prevBudgets
      .filter((b) => !existingCats.has(b.categoryId))
      .map((b) => ({
        month: selectedMonth,
        categoryId: b.categoryId,
        limitAmount: b.limitAmount,
        alertPercent: b.alertPercent,
        notes: b.notes,
      }));
    if (toCreate.length === 0) {
      toast.info('Todas as categorias do mês anterior já possuem orçamento neste mês.');
      return;
    }
    await run(() => bulkCreate('budgets', toCreate), `${toCreate.length} orçamento(s) copiado(s)`);
  };

  const handleDelete = async (b: Budget) => {
    const catName = catMap.get(b.categoryId)?.name ?? 'categoria';
    const ok = await confirm({ title: `Excluir orçamento de "${catName}"?` });
    if (!ok) return;
    await run(() => remove('budgets', b.id), 'Orçamento excluído');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconButton label="Mês anterior" onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}>
            <ChevronLeft className="h-5 w-5" />
          </IconButton>
          <span className="min-w-[140px] text-center text-sm font-semibold capitalize text-slate-800 dark:text-slate-100">
            {month(selectedMonth)}
          </span>
          <IconButton label="Próximo mês" onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}>
            <ChevronRight className="h-5 w-5" />
          </IconButton>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={<Copy className="h-4 w-4" />} onClick={() => void duplicatePreviousMonth()}>
            Copiar mês anterior
          </Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
            Novo orçamento
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Planejado" value={money(totalPlanned)} />
        <StatCard label="Realizado" value={money(totalSpent)} tone={totalSpent > totalPlanned && totalPlanned > 0 ? 'negative' : 'neutral'} />
        <StatCard label="Disponível" value={money(totalRemaining)} tone={totalRemaining >= 0 ? 'positive' : 'negative'} />
        <StatCard
          label="Em alerta"
          value={alertsCount}
          tone={alertsCount > 0 ? 'negative' : 'positive'}
          icon={alertsCount > 0 ? <AlertTriangle className="h-4 w-4 text-negative" /> : undefined}
        />
      </div>

      {usage.length === 0 ? (
        <Card>
          <EmptyState
            icon={PieChart}
            title="Nenhum orçamento definido neste mês"
            message="Defina limites por categoria de despesa para receber alertas antes de estourar o planejado."
            action={<Button onClick={openNew}>Criar primeiro orçamento</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {usage.map((u) => {
            const cat = catMap.get(u.budget.categoryId);
            const tone = u.status === 'exceeded' ? 'negative' : u.status === 'warning' ? 'warn' : 'positive';
            return (
              <Card key={u.budget.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ColorDot color={cat?.color} />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{cat?.name ?? 'Categoria'}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <Badge tone={tone}>
                      {u.status === 'exceeded' ? 'Estourado' : u.status === 'warning' ? 'Atenção' : 'No limite'} ({u.pct}%)
                    </Badge>
                    <IconButton
                      label="Editar"
                      size="sm"
                      onClick={() => {
                        setEditing(u.budget);
                        setModalOpen(true);
                      }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(u.budget)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>

                <ProgressBar value={Math.min(100, u.pct)} tone={tone === 'positive' ? 'brand' : tone} />

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Gasto: <strong className="tabular text-slate-800 dark:text-slate-100">{money(u.spent)}</strong> de{' '}
                    <span className="tabular">{money(u.budget.limitAmount)}</span>
                  </span>
                  <span className={u.remaining < 0 ? 'font-semibold text-negative tabular' : 'text-positive tabular'}>
                    {u.remaining >= 0 ? `Restam ${money(u.remaining)}` : `Excedeu ${money(Math.abs(u.remaining))}`}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {modalOpen && editing && (
        <BudgetModal
          initial={editing}
          categories={expenseCategories}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function BudgetModal({
  initial,
  categories,
  onClose,
}: {
  initial: Budget;
  categories: Category[];
  onClose: () => void;
}) {
  const isNew = !initial.id;
  const run = useAction();

  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [limitAmount, setLimitAmount] = useState<number | null>(initial.limitAmount || null);
  const [alertPercent, setAlertPercent] = useState(String(initial.alertPercent || 80));
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!categoryId) return setError('Selecione uma categoria.');
    if (!limitAmount || limitAmount <= 0) return setError('Informe um limite maior que zero.');
    const alertPct = Number(alertPercent);
    if (!Number.isInteger(alertPct) || alertPct < 10 || alertPct > 100) return setError('Alerta deve estar entre 10% e 100%.');

    const payload = {
      month: initial.month,
      categoryId,
      limitAmount,
      alertPercent: alertPct,
      notes: notes.trim() || undefined,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('budgets', payload);
        else await update('budgets', initial.id, payload);
        return true;
      },
      isNew ? 'Orçamento criado' : 'Orçamento atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo orçamento mensal' : 'Editar orçamento'} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Select
          label="Categoria de despesa"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
        />
        <MoneyInput label="Limite mensal" value={limitAmount} onChange={setLimitAmount} autoFocus />
        <Input
          label="Alertar ao atingir (%)"
          type="number"
          min={10}
          max={100}
          value={alertPercent}
          onChange={(e) => setAlertPercent(e.target.value)}
        />
        <Input label="Observação (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Criar' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
