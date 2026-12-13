import { useState, type FormEvent } from 'react';
import { Edit2, PiggyBank, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ColorDot,
  ColorPicker,
  EmptyState,
  IconButton,
  Input,
  Modal,
  MoneyInput,
  ProgressBar,
  Select,
  StatCard,
  Textarea,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, update } from '@/data/api';
import { useFormat } from '@/context/settings';
import { PALETTE } from '@/lib/constants';
import { isValidISODate } from '@/lib/dates';
import { computeFinancialGoalMetrics } from '@/lib/finance';
import { sum } from '@/lib/money';
import type { FinancialGoal, FinancialGoalKind } from '@/types';

const KIND_OPTIONS: { value: FinancialGoalKind; label: string }[] = [
  { value: 'emergency', label: 'Reserva de emergência' },
  { value: 'savings', label: 'Poupança / Investimento' },
  { value: 'purchase', label: 'Compra planejada' },
  { value: 'travel', label: 'Viagem' },
  { value: 'asset', label: 'Aquisição de bem' },
  { value: 'custom', label: 'Personalizada' },
];

export function FinancialGoalsTab({ goals }: { goals: FinancialGoal[] }) {
  const { money, date: fmtDate } = useFormat();
  const run = useAction();
  const confirm = useConfirm();

  const [editing, setEditing] = useState<FinancialGoal | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [depositing, setDepositing] = useState<FinancialGoal | null>(null);

  const totalTarget = sum(goals.map((g) => g.targetAmount));
  const totalSaved = sum(goals.map((g) => g.currentAmount));
  const overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;

  const openNew = () => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      title: '',
      kind: 'emergency',
      targetAmount: 0,
      currentAmount: 0,
      monthlyContribution: 0,
      deadline: null,
      color: PALETTE[4],
      notes: '',
      completed: false,
    });
    setModalOpen(true);
  };

  const handleDelete = async (g: FinancialGoal) => {
    const ok = await confirm({ title: `Excluir meta "${g.title}"?` });
    if (!ok) return;
    await run(() => remove('financialGoals', g.id), 'Meta financeira excluída');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Planeje sua reserva de emergência, viagens e conquistas com aporte mensal.</p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
          Nova meta financeira
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Total acumulado" value={money(totalSaved)} tone="positive" />
        <StatCard label="Objetivo total" value={money(totalTarget)} />
        <StatCard label="Progresso geral" value={`${overallPct}%`} tone={overallPct >= 100 ? 'positive' : 'neutral'} />
      </div>

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={PiggyBank}
            title="Nenhuma meta financeira ainda"
            message="Crie sua reserva de emergência ou planeje uma compra importante."
            action={<Button onClick={openNew}>Criar meta financeira</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {goals.map((g) => {
            const m = computeFinancialGoalMetrics(g);
            const kindLabel = KIND_OPTIONS.find((k) => k.value === g.kind)?.label ?? g.kind;
            return (
              <Card key={g.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <ColorDot color={g.color} />
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{g.title}</h3>
                      <p className="text-xs text-slate-400">{kindLabel}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {g.completed && <Badge tone="positive">Concluída</Badge>}
                    <IconButton
                      label="Editar"
                      size="sm"
                      onClick={() => {
                        setEditing(g);
                        setModalOpen(true);
                      }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(g)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-lg font-semibold tabular text-positive">{money(g.currentAmount)}</span>
                  <span className="text-xs tabular text-slate-400">meta {money(g.targetAmount)}</span>
                </div>

                <ProgressBar value={m.progressPct} tone={g.completed ? 'positive' : 'brand'} />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {m.remaining > 0 ? `Faltam ${money(m.remaining)}` : 'Objetivo atingido'}
                    {m.estimatedDate && m.remaining > 0 ? ` · Est. ${fmtDate(m.estimatedDate)}` : ''}
                  </span>
                  {!g.completed && (
                    <Button size="sm" variant="secondary" onClick={() => setDepositing(g)}>
                      + Aportar
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {modalOpen && editing && (
        <FinancialGoalModal
          initial={editing}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}

      {depositing && <DepositModal goal={depositing} onClose={() => setDepositing(null)} />}
    </div>
  );
}

function FinancialGoalModal({ initial, onClose }: { initial: FinancialGoal; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();

  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState<FinancialGoalKind>(initial.kind);
  const [targetAmount, setTargetAmount] = useState<number | null>(initial.targetAmount || null);
  const [currentAmount, setCurrentAmount] = useState<number | null>(initial.currentAmount);
  const [monthlyContribution, setMonthlyContribution] = useState<number | null>(initial.monthlyContribution);
  const [deadline, setDeadline] = useState(initial.deadline ?? '');
  const [color, setColor] = useState(initial.color);
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite o título da meta.');
    if (!targetAmount || targetAmount <= 0) return setError('Informe o valor alvo maior que zero.');
    if (deadline && !isValidISODate(deadline)) return setError('Data alvo inválida.');

    const current = Math.max(0, currentAmount ?? 0);
    const payload = {
      title: title.trim(),
      kind,
      targetAmount,
      currentAmount: current,
      monthlyContribution: Math.max(0, monthlyContribution ?? 0),
      deadline: deadline || null,
      color,
      notes: notes.trim() || undefined,
      completed: current >= targetAmount,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('financialGoals', payload);
        else await update('financialGoals', initial.id, payload);
        return true;
      },
      isNew ? 'Meta financeira criada' : 'Meta financeira atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova meta financeira' : 'Editar meta financeira'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Título" placeholder="Ex.: Reserva de emergência (6 meses)" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <Select label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as FinancialGoalKind)} options={KIND_OPTIONS} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MoneyInput label="Valor alvo" value={targetAmount} onChange={setTargetAmount} />
          <MoneyInput label="Valor atual" value={currentAmount} onChange={setCurrentAmount} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MoneyInput label="Aporte mensal previsto" value={monthlyContribution} onChange={setMonthlyContribution} />
          <Input label="Prazo (opcional)" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </div>
        <ColorPicker label="Cor" value={color} onChange={setColor} />
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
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

function DepositModal({ goal, onClose }: { goal: FinancialGoal; onClose: () => void }) {
  const run = useAction();
  const [amount, setAmount] = useState<number | null>(goal.monthlyContribution || null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!amount || amount <= 0) return setError('Digite um valor de aporte maior que zero.');
    const next = goal.currentAmount + amount;
    const ok = await run(async () => {
      await update('financialGoals', goal.id, {
        currentAmount: next,
        completed: next >= goal.targetAmount,
      });
      return true;
    }, 'Aporte registrado');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={`Aportar em "${goal.title}"`} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <MoneyInput label="Valor do aporte" value={amount} onChange={setAmount} autoFocus />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Confirmar aporte</Button>
        </div>
      </form>
    </Modal>
  );
}
