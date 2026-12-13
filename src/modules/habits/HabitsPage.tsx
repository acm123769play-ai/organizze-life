import { useMemo, useState, type FormEvent } from 'react';
import { Archive, CheckCircle2, Edit2, Flame, Minus, Plus, Trash2, TrendingUp } from 'lucide-react';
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
  PageHeader,
  ProgressBar,
  Select,
  Spinner,
  StatCard,
  Textarea,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, update, useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { PALETTE } from '@/lib/constants';
import { addDaysISO, currentMonthKey, today } from '@/lib/dates';
import type { Habit, HabitFrequency, HabitLog, HabitMode, HabitPolarity } from '@/types';

const FREQ_LABEL: Record<HabitFrequency, string> = {
  daily: 'Diário',
  weekly: 'Semanal',
  monthly: 'Mensal',
};

function computeStreak(habitId: string, logs: HabitLog[], asOf: string): number {
  const completedDates = new Set(logs.filter((l) => l.habitId === habitId && l.completed).map((l) => l.date));
  let streak = 0;
  let cursor = completedDates.has(asOf) ? asOf : addDaysISO(asOf, -1);
  while (completedDates.has(cursor)) {
    streak += 1;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}

export default function HabitsPage() {
  const run = useAction();
  const confirm = useConfirm();
  const { month } = useFormat();

  const habits = useList('habits');
  const habitLogs = useList('habitLogs');

  const [editing, setEditing] = useState<Habit | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string>('');
  const [showArchived, setShowArchived] = useState(false);

  const todayIso = today();
  const monthKeyNow = currentMonthKey();

  const visibleHabits = useMemo(
    () => (habits ?? []).filter((h) => (showArchived ? true : !h.archived)),
    [habits, showArchived],
  );

  const stats = useMemo(() => {
    const active = (habits ?? []).filter((h) => !h.archived);
    const logs = habitLogs ?? [];
    const doneToday = active.filter((h) => logs.some((l) => l.habitId === h.id && l.date === todayIso && l.completed)).length;
    const bestStreak = active.reduce((max, h) => Math.max(max, computeStreak(h.id, logs, todayIso)), 0);

    // Consistência dos últimos 7 dias
    const last7: string[] = [];
    for (let i = 0; i < 7; i++) last7.push(addDaysISO(todayIso, -i));
    let possible = active.length * 7;
    let hits = 0;
    for (const h of active) {
      for (const d of last7) {
        if (logs.some((l) => l.habitId === h.id && l.date === d && l.completed)) hits += 1;
      }
    }
    const consistency = possible > 0 ? Math.round((hits / possible) * 100) : 0;
    return { activeCount: active.length, doneToday, bestStreak, consistency };
  }, [habits, habitLogs, todayIso]);

  if (!habits || !habitLogs) return <Spinner />;

  const selectedHabit = visibleHabits.find((h) => h.id === selectedHabitId) ?? visibleHabits[0] ?? null;
  const monthDays = new Date(Number(monthKeyNow.slice(0, 4)), Number(monthKeyNow.slice(5, 7)), 0).getDate();

  const setLogValue = async (habit: Habit, nextVal: number) => {
    const existing = habitLogs.find((l) => l.habitId === habit.id && l.date === todayIso);
    const clamped = Math.max(0, nextVal);
    const completed = habit.polarity === 'negative' ? clamped === 0 : clamped >= habit.targetValue;

    await run(async () => {
      if (existing) {
        await update('habitLogs', existing.id, { value: clamped, completed });
      } else {
        await create('habitLogs', {
          habitId: habit.id,
          date: todayIso,
          value: clamped,
          completed,
        });
      }
      return true;
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hábitos"
        subtitle="Construa consistência diária, acompanhe ofensivas e hábitos numéricos"
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowArchived((v) => !v)}>
              {showArchived ? 'Ocultar arquivados' : 'Ver arquivados'}
            </Button>
            <Button
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing({
                  id: '',
                  userId: '',
                  createdAt: '',
                  updatedAt: '',
                  name: '',
                  polarity: 'positive',
                  mode: 'boolean',
                  frequency: 'daily',
                  targetValue: 1,
                  category: 'Saúde',
                  color: PALETTE[0],
                  startDate: todayIso,
                  archived: false,
                });
                setModalOpen(true);
              }}
            >
              Novo hábito
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Concluídos hoje"
          value={`${stats.doneToday}/${stats.activeCount}`}
          tone={stats.doneToday === stats.activeCount && stats.activeCount > 0 ? 'positive' : 'neutral'}
          icon={<CheckCircle2 className="h-4 w-4 text-positive" />}
        />
        <StatCard
          label="Maior ofensiva atual"
          value={`${stats.bestStreak}d`}
          icon={<Flame className="h-4 w-4 text-orange-500" />}
        />
        <StatCard
          label="Consistência (7 dias)"
          value={`${stats.consistency}%`}
          tone={stats.consistency >= 70 ? 'positive' : 'neutral'}
          icon={<TrendingUp className="h-4 w-4 text-brand-700" />}
        />
        <StatCard label="Hábitos ativos" value={String(stats.activeCount)} />
      </div>

      {visibleHabits.length === 0 ? (
        <Card>
          <EmptyState
            icon={Flame}
            title="Nenhum hábito cadastrado"
            message="Cadastre hábitos simples (sim/não) ou numéricos (ex: ler 20 páginas, beber 2L de água)."
            action={
              <Button
                onClick={() => {
                  setEditing({
                    id: '',
                    userId: '',
                    createdAt: '',
                    updatedAt: '',
                    name: '',
                    polarity: 'positive',
                    mode: 'boolean',
                    frequency: 'daily',
                    targetValue: 1,
                    category: 'Saúde',
                    color: PALETTE[0],
                    startDate: todayIso,
                  });
                  setModalOpen(true);
                }}
              >
                Criar primeiro hábito
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {visibleHabits.map((h) => {
              const log = habitLogs.find((l) => l.habitId === h.id && l.date === todayIso);
              const val = log?.value ?? 0;
              const completed = log?.completed ?? false;
              const streak = computeStreak(h.id, habitLogs, todayIso);
              const pct = h.targetValue > 0 ? Math.min(100, Math.round((val / h.targetValue) * 100)) : 0;

              return (
                <Card
                  key={h.id}
                  className={`cursor-pointer transition ${selectedHabit?.id === h.id ? 'border-brand-500 ring-1 ring-brand-500/30' : ''} ${h.archived ? 'opacity-60' : ''}`}
                  onClick={() => setSelectedHabitId(h.id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <ColorDot color={h.color} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{h.name}</h3>
                          <Badge>{FREQ_LABEL[h.frequency]}</Badge>
                          {streak > 0 && (
                            <Badge tone="warn">
                              <Flame className="mr-1 inline h-3 w-3" />
                              {streak}d
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {h.category}
                          {h.mode === 'numeric' ? ` · Meta: ${h.targetValue} ${h.unit ?? ''}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {h.mode === 'boolean' ? (
                        <Button
                          size="sm"
                          variant={completed ? 'success' : 'secondary'}
                          icon={<CheckCircle2 className="h-4 w-4" />}
                          onClick={() => void setLogValue(h, completed ? 0 : 1)}
                        >
                          {completed ? 'Feito' : 'Marcar'}
                        </Button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <IconButton label="Diminuir" size="sm" onClick={() => void setLogValue(h, val - 1)}>
                            <Minus className="h-3.5 w-3.5" />
                          </IconButton>
                          <span className="min-w-[44px] text-center text-xs font-semibold tabular">
                            {val}/{h.targetValue}
                          </span>
                          <IconButton label="Aumentar" size="sm" onClick={() => void setLogValue(h, val + 1)}>
                            <Plus className="h-3.5 w-3.5" />
                          </IconButton>
                        </div>
                      )}
                      <IconButton
                        label={h.archived ? 'Desarquivar' : 'Arquivar'}
                        size="sm"
                        onClick={() => void run(() => update('habits', h.id, { archived: !h.archived }))}
                      >
                        <Archive className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        label="Editar"
                        size="sm"
                        onClick={() => {
                          setEditing(h);
                          setModalOpen(true);
                        }}
                      >
                        <Edit2 className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        label="Excluir"
                        size="sm"
                        tone="danger"
                        onClick={async () => {
                          const ok = await confirm({ title: `Excluir hábito "${h.name}"?` });
                          if (ok) await run(() => remove('habits', h.id), 'Hábito excluído');
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </IconButton>
                    </div>
                  </div>
                  {h.mode === 'numeric' && (
                    <div className="mt-3">
                      <ProgressBar value={pct} tone={completed ? 'positive' : 'brand'} size="sm" />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {selectedHabit && (
            <Card className="h-fit space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Calendário mensal: {selectedHabit.name}
                </h3>
                <p className="text-xs capitalize text-slate-400">{month(monthKeyNow)}</p>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: monthDays }, (_, i) => {
                  const dayStr = String(i + 1).padStart(2, '0');
                  const iso = `${monthKeyNow}-${dayStr}`;
                  const done = habitLogs.some((l) => l.habitId === selectedHabit.id && l.date === iso && l.completed);
                  const isToday = iso === todayIso;
                  return (
                    <div
                      key={iso}
                      title={`${dayStr}/${monthKeyNow.slice(5)}: ${done ? 'Concluído' : 'Não registrado'}`}
                      className={`flex h-8 items-center justify-center rounded-lg text-xs font-medium tabular ${
                        done
                          ? 'bg-positive text-white'
                          : isToday
                            ? 'border border-brand-500 text-brand-700 dark:text-brand-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {i + 1}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {modalOpen && editing && (
        <HabitModal
          initial={editing}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function HabitModal({ initial, onClose }: { initial: Habit; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? '');
  const [polarity, setPolarity] = useState<HabitPolarity>(initial.polarity);
  const [mode, setMode] = useState<HabitMode>(initial.mode);
  const [frequency, setFrequency] = useState<HabitFrequency>(initial.frequency);
  const [targetValue, setTargetValue] = useState(String(initial.targetValue || 1));
  const [unit, setUnit] = useState(initial.unit ?? '');
  const [category, setCategory] = useState(initial.category);
  const [color, setColor] = useState(initial.color);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Digite o nome do hábito.');
    const target = mode === 'boolean' ? 1 : Math.max(1, Number(targetValue) || 1);
    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      polarity,
      mode,
      frequency,
      targetValue: target,
      unit: mode === 'numeric' ? unit.trim() || undefined : undefined,
      category: category.trim() || 'Pessoal',
      color,
      startDate: initial.startDate,
      archived: !!initial.archived,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('habits', payload);
        else await update('habits', initial.id, payload);
        return true;
      },
      isNew ? 'Hábito criado' : 'Hábito atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo hábito' : 'Editar hábito'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Ler 20 páginas" autoFocus />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Tipo"
            value={polarity}
            onChange={(e) => setPolarity(e.target.value as HabitPolarity)}
            options={[
              { value: 'positive', label: 'Hábito positivo' },
              { value: 'negative', label: 'Evitar (negativo)' },
            ]}
          />
          <Select
            label="Medição"
            value={mode}
            onChange={(e) => setMode(e.target.value as HabitMode)}
            options={[
              { value: 'boolean', label: 'Sim / Não' },
              { value: 'numeric', label: 'Numérico (meta)' },
            ]}
          />
          <Select
            label="Frequência"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as HabitFrequency)}
            options={[
              { value: 'daily', label: 'Diário' },
              { value: 'weekly', label: 'Semanal' },
              { value: 'monthly', label: 'Mensal' },
            ]}
          />
        </div>

        {mode === 'numeric' && (
          <div className="grid grid-cols-2 gap-3">
            <Input label="Meta diária" type="number" min={1} value={targetValue} onChange={(e) => setTargetValue(e.target.value)} />
            <Input label="Unidade" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Ex: páginas, min, ml" />
          </div>
        )}

        <Input label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} />
        <ColorPicker label="Cor" value={color} onChange={setColor} />
        <Textarea label="Observações" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Criar hábito' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
