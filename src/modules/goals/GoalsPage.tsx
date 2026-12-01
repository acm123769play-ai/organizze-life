import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, Flag, Plus, Target, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  IconButton,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  Segmented,
  Select,
  Spinner,
  Textarea,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, update, useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { useCategories } from '@/hooks/useCategories';
import { GOAL_TERMS, PRIORITIES } from '@/lib/constants';
import { daysBetween, isValidISODate, today } from '@/lib/dates';
import { goalProgress, suggestTerm } from '@/lib/goals';
import { uid } from '@/lib/id';
import type { Goal, GoalSubtask, GoalTerm, Priority } from '@/types';

type StatusTab = 'active' | 'completed' | 'all';
type SortBy = 'deadline' | 'priority' | 'progress';

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const PRIORITY_TONE: Record<Priority, 'negative' | 'warn' | 'neutral'> = {
  high: 'negative',
  medium: 'warn',
  low: 'neutral',
};

export default function GoalsPage() {
  const { date: fmtDate } = useFormat();
  const goals = useList('goals');
  const { parents: categories, byId: catById } = useCategories('goal');
  const run = useAction();

  const [statusTab, setStatusTab] = useState<StatusTab>('active');
  const [termFilter, setTermFilter] = useState<'all' | GoalTerm>('all');
  const [catFilter, setCatFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('deadline');
  const [selected, setSelected] = useState<Goal | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const todayISO = today();

  const filtered = useMemo(() => {
    if (!goals) return [];
    return goals
      .filter((g) => {
        if (statusTab === 'active' && g.completed) return false;
        if (statusTab === 'completed' && !g.completed) return false;
        if (termFilter !== 'all' && g.term !== termFilter) return false;
        if (catFilter && g.categoryId !== catFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (sortBy === 'progress') return goalProgress(b) - goalProgress(a);
        return (a.deadline ?? '9999-12-31').localeCompare(b.deadline ?? '9999-12-31');
      });
  }, [goals, statusTab, termFilter, catFilter, sortBy]);

  if (goals === undefined) return <Spinner />;

  const toggleComplete = async (g: Goal) => {
    const next = !g.completed;
    await run(
      () =>
        update('goals', g.id, {
          completed: next,
          completedAt: next ? new Date().toISOString() : null,
          progress: next ? 100 : g.progress,
        }),
      next ? 'Meta concluída' : 'Meta reaberta',
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Minhas Metas"
        subtitle="Defina objetivos pessoais, financeiros, de estudo e projetos"
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            Nova meta
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={statusTab}
          onChange={setStatusTab}
          options={[
            { value: 'active', label: 'Ativas' },
            { value: 'completed', label: 'Concluídas' },
            { value: 'all', label: 'Todas' },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Select
            aria-label="Prazo"
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value as 'all' | GoalTerm)}
            options={[{ value: 'all', label: 'Todos os prazos' }, ...GOAL_TERMS]}
            wrapperClassName="w-40"
          />
          <Select
            aria-label="Categoria"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            placeholder="Todas categorias"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            wrapperClassName="w-44"
          />
          <Select
            aria-label="Ordenar por"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            options={[
              { value: 'deadline', label: 'Ordenar: Prazo' },
              { value: 'priority', label: 'Ordenar: Prioridade' },
              { value: 'progress', label: 'Ordenar: Progresso' },
            ]}
            wrapperClassName="w-44"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Target}
            title="Nenhuma meta encontrada"
            message={goals.length === 0 ? 'Crie sua primeira meta e divida em marcos e etapas.' : 'Tente alterar os filtros.'}
            action={goals.length === 0 ? <Button onClick={() => setCreateOpen(true)}>Criar meta</Button> : undefined}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((g) => {
            const cat = g.categoryId ? catById.get(g.categoryId) : undefined;
            const pct = goalProgress(g);
            const daysLeft = g.deadline ? daysBetween(todayISO, g.deadline) : null;
            const overdue = !g.completed && daysLeft !== null && daysLeft < 0;
            const doneSubs = g.subtasks.filter((s) => s.done).length;
            return (
              <Card key={g.id} onClick={() => setSelected(g)} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className={clsx('truncate text-base font-semibold', g.completed ? 'line-through text-slate-400' : 'text-slate-900')}>
                      {g.title}
                    </h3>
                    {g.description && <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{g.description}</p>}
                  </div>
                  <IconButton
                    label={g.completed ? 'Reabrir meta' : 'Marcar como concluída'}
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleComplete(g);
                    }}
                  >
                    <CheckCircle2 className={clsx('h-5 w-5', g.completed ? 'text-positive' : 'text-slate-300 hover:text-positive')} />
                  </IconButton>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {cat && <Badge color={cat.color}>{cat.name}</Badge>}
                  <Badge tone={PRIORITY_TONE[g.priority]}>{PRIORITIES.find((p) => p.value === g.priority)?.label}</Badge>
                  <Badge>{GOAL_TERMS.find((t) => t.value === g.term)?.label}</Badge>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      {g.subtasks.length > 0 ? `${doneSubs}/${g.subtasks.length} etapas` : 'Progresso'}
                    </span>
                    <span className="font-semibold text-slate-800">{pct}%</span>
                  </div>
                  <ProgressBar value={pct} tone={g.completed ? 'positive' : overdue ? 'negative' : 'brand'} />
                </div>

                {g.deadline && (
                  <p className={clsx('text-xs', overdue ? 'font-medium text-negative' : 'text-slate-400')}>
                    Prazo: {fmtDate(g.deadline)}
                    {!g.completed && daysLeft !== null && (
                      <span> ({daysLeft < 0 ? `${Math.abs(daysLeft)}d em atraso` : daysLeft === 0 ? 'Hoje' : `${daysLeft}d restantes`})</span>
                    )}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {createOpen && <GoalModal categories={categories} onClose={() => setCreateOpen(false)} />}
      {selected && (
        <GoalModal
          initial={goals.find((g) => g.id === selected.id) ?? selected}
          categories={categories}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function GoalModal({
  initial,
  categories,
  onClose,
}: {
  initial?: Goal;
  categories: { id: string; name: string }[];
  onClose: () => void;
}) {
  const isNew = !initial;
  const run = useAction();
  const confirm = useConfirm();

  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? categories[0]?.id ?? '');
  const [startDate, setStartDate] = useState(initial?.startDate ?? today());
  const [deadline, setDeadline] = useState(initial?.deadline ?? '');
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? 'medium');
  const [term, setTerm] = useState<GoalTerm>(initial?.term ?? 'medium');
  const [termTouched, setTermTouched] = useState(!isNew);
  const [progressMode, setProgressMode] = useState<'manual' | 'subtasks'>(initial?.progressMode ?? 'subtasks');
  const [progress, setProgress] = useState(initial?.progress ?? 0);
  const [subtasks, setSubtasks] = useState<GoalSubtask[]>(initial?.subtasks ?? []);
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubMilestone, setNewSubMilestone] = useState(false);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const onDeadlineChange = (val: string) => {
    setDeadline(val);
    if (!termTouched && isValidISODate(val) && isValidISODate(startDate)) {
      setTerm(suggestTerm(startDate, val));
    }
  };

  const addSubtask = () => {
    if (!newSubTitle.trim()) return;
    setSubtasks((xs) => [...xs, { id: uid(), title: newSubTitle.trim(), done: false, milestone: newSubMilestone }]);
    setNewSubTitle('');
    setNewSubMilestone(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError('Digite o título da meta.');
    if (!isValidISODate(startDate)) return setError('Digite uma data inicial válida.');
    if (deadline) {
      if (!isValidISODate(deadline)) return setError('Digite um prazo válido.');
      if (deadline < startDate) return setError('O prazo deve ser igual ou posterior à data inicial.');
    }

    const payload = {
      title: title.trim(),
      description: description.trim() || undefined,
      categoryId: categoryId || null,
      startDate,
      deadline: deadline || null,
      priority,
      term,
      progressMode,
      progress: Math.max(0, Math.min(100, progress)),
      subtasks,
      notes: notes.trim() || undefined,
      completed: initial?.completed ?? false,
      completedAt: initial?.completedAt ?? null,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('goals', payload);
        else await update('goals', initial!.id, payload);
        return true;
      },
      isNew ? 'Meta criada' : 'Meta atualizada',
    );
    if (ok) onClose();
  };

  const handleDelete = async () => {
    if (!initial) return;
    const ok = await confirm({ title: `Excluir "${initial.title}"?` });
    if (!ok) return;
    await run(() => remove('goals', initial.id), 'Meta excluída');
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova meta' : 'Detalhes da meta'} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <Input label="Descrição (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <Select
              label="Categoria"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              placeholder="Nenhuma"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Link to="/settings?tab=categories" className="mt-1 inline-block text-xs text-brand-700 hover:underline">
              Gerenciar categorias
            </Link>
          </div>
          <Select label="Prioridade" value={priority} onChange={(e) => setPriority(e.target.value as Priority)} options={PRIORITIES} />
          <Select
            label="Horizonte"
            value={term}
            onChange={(e) => {
              setTermTouched(true);
              setTerm(e.target.value as GoalTerm);
            }}
            options={GOAL_TERMS}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input label="Data de início" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="Prazo (opcional)" type="date" value={deadline} onChange={(e) => onDeadlineChange(e.target.value)} />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Acompanhamento de progresso</span>
            <Segmented
              size="sm"
              value={progressMode}
              onChange={setProgressMode}
              options={[
                { value: 'subtasks', label: 'Por etapas' },
                { value: 'manual', label: 'Manual %' },
              ]}
            />
          </div>
          {progressMode === 'manual' && (
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="flex-1 accent-brand-900"
              />
              <span className="w-12 text-right text-sm font-semibold tabular">{progress}%</span>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-600">Etapas e marcos</span>
          <div className="flex flex-wrap gap-2">
            <input
              value={newSubTitle}
              onChange={(e) => setNewSubTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSubtask();
                }
              }}
              placeholder="Adicionar etapa ou marco..."
              className="h-9 flex-1 min-w-[180px] rounded-xl border border-slate-200 px-3 text-sm focus:border-brand-500 focus:outline-none"
            />
            <Checkbox checked={newSubMilestone} onChange={setNewSubMilestone} label="Marco" size="sm" />
            <Button size="sm" variant="secondary" onClick={addSubtask}>
              Adicionar
            </Button>
          </div>
          {subtasks.length > 0 && (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-3">
              {subtasks.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Checkbox
                      checked={s.done}
                      tone="positive"
                      size="sm"
                      onChange={(done) => setSubtasks((xs) => xs.map((x) => (x.id === s.id ? { ...x, done } : x)))}
                    />
                    <span className={clsx('truncate text-sm', s.done && 'line-through text-slate-400')}>{s.title}</span>
                    {s.milestone && <Flag className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                  </div>
                  <IconButton label="Remover etapa" size="sm" tone="danger" onClick={() => setSubtasks((xs) => xs.filter((x) => x.id !== s.id))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </div>

        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        {error && <p className="text-xs text-negative">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div>
            {!isNew && (
              <Button variant="danger" onClick={() => void handleDelete()}>
                Excluir
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">{isNew ? 'Criar meta' : 'Salvar alterações'}</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
