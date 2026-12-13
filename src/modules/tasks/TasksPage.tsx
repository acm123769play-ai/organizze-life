import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit2,
  LayoutGrid,
  ListTodo,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  Segmented,
  Select,
  Spinner,
  StatCard,
  Textarea,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, update, useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { today } from '@/lib/dates';
import { uid } from '@/lib/id';
import type {
  EisenhowerQuadrant,
  Routine,
  RoutineLog,
  RoutinePeriod,
  RoutineStep,
  Task,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
} from '@/types';

type ViewTab = 'list' | 'kanban' | 'eisenhower' | 'routines' | 'pomodoro';

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  urgent: 'Urgente',
};

const PRIORITY_TONE: Record<TaskPriority, 'neutral' | 'brand' | 'warn' | 'negative'> = {
  low: 'neutral',
  medium: 'brand',
  high: 'warn',
  urgent: 'negative',
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  not_started: 'Não iniciada',
  in_progress: 'Em andamento',
  waiting: 'Aguardando',
  done: 'Concluída',
  canceled: 'Cancelada',
};

const QUADRANT_META: { id: EisenhowerQuadrant; title: string; subtitle: string; tone: string }[] = [
  { id: 'q1', title: 'Urgente e Importante', subtitle: 'Fazer agora', tone: 'border-rose-200 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20' },
  { id: 'q2', title: 'Importante, Não Urgente', subtitle: 'Agendar e planejar', tone: 'border-brand-200 bg-brand-50/40 dark:border-brand-900/60 dark:bg-brand-950/20' },
  { id: 'q3', title: 'Urgente, Não Importante', subtitle: 'Delegar ou simplificar', tone: 'border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20' },
  { id: 'q4', title: 'Nem Urgente Nem Importante', subtitle: 'Eliminar ou adiar', tone: 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50' },
];

const ROUTINE_PERIODS: { value: RoutinePeriod; label: string }[] = [
  { value: 'morning', label: 'Manhã' },
  { value: 'work', label: 'Trabalho' },
  { value: 'study', label: 'Estudo' },
  { value: 'exercise', label: 'Exercício' },
  { value: 'evening', label: 'Noite' },
  { value: 'custom', label: 'Personalizada' },
];

export default function TasksPage() {
  const { date: fmtDate } = useFormat();
  const run = useAction();
  const confirm = useConfirm();

  const tasks = useList('tasks');
  const routines = useList('routines');
  const routineLogs = useList('routineLogs');
  const goals = useList('goals');

  const [view, setView] = useState<ViewTab>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | TaskStatus>('active');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [routineModalOpen, setRoutineModalOpen] = useState(false);

  const todayIso = today();

  const filteredTasks = useMemo(() => {
    if (!tasks) return [];
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (statusFilter === 'active' && (t.status === 'done' || t.status === 'canceled')) return false;
        if (statusFilter !== 'active' && statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (q && !`${t.title} ${t.description ?? ''} ${t.category ?? ''}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31'));
  }, [tasks, search, statusFilter, priorityFilter]);

  const stats = useMemo(() => {
    const all = tasks ?? [];
    const pending = all.filter((t) => t.status !== 'done' && t.status !== 'canceled');
    const overdue = pending.filter((t) => t.dueDate && t.dueDate < todayIso);
    const doneToday = all.filter((t) => t.status === 'done' && t.completedAt?.slice(0, 10) === todayIso);
    return { total: all.length, pending: pending.length, overdue: overdue.length, doneToday: doneToday.length };
  }, [tasks, todayIso]);

  if (!tasks || !routines || !routineLogs || !goals) return <Spinner />;

  const openNewTask = (quadrant: EisenhowerQuadrant = 'q2', status: TaskStatus = 'not_started') => {
    setEditingTask({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      title: '',
      priority: 'medium',
      quadrant,
      status,
      dueDate: todayIso,
      actualMinutes: 0,
      subtasks: [],
    });
    setTaskModalOpen(true);
  };

  const toggleDone = async (t: Task) => {
    const nextStatus: TaskStatus = t.status === 'done' ? 'not_started' : 'done';
    await run(
      () =>
        update('tasks', t.id, {
          status: nextStatus,
          completedAt: nextStatus === 'done' ? new Date().toISOString() : null,
        }),
      nextStatus === 'done' ? 'Tarefa concluída' : 'Tarefa reaberta',
    );
  };

  const deleteTask = async (t: Task) => {
    const ok = await confirm({ title: `Excluir "${t.title}"?` });
    if (!ok) return;
    await run(() => remove('tasks', t.id), 'Tarefa excluída');
  };

  const moveQuadrant = async (taskId: string, quadrant: EisenhowerQuadrant) => {
    await run(() => update('tasks', taskId, { quadrant }), 'Prioridade atualizada');
  };

  const moveStatus = async (taskId: string, status: TaskStatus) => {
    await run(
      () =>
        update('tasks', taskId, {
          status,
          completedAt: status === 'done' ? new Date().toISOString() : null,
        }),
      'Status atualizado',
    );
  };

  const onDropQuadrant = (e: DragEvent<HTMLDivElement>, q: EisenhowerQuadrant) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/task-id');
    if (taskId) void moveQuadrant(taskId, q);
  };

  const onDropStatus = (e: DragEvent<HTMLDivElement>, st: TaskStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/task-id');
    if (taskId) void moveStatus(taskId, st);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rotina e Tarefas"
        subtitle="Lista, Quadro Kanban, Matriz de Eisenhower, Rotinas diárias e Pomodoro"
        actions={
          <div className="flex gap-2">
            {view === 'routines' ? (
              <Button
                icon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setEditingRoutine({
                    id: '',
                    userId: '',
                    createdAt: '',
                    updatedAt: '',
                    name: '',
                    period: 'morning',
                    weekdays: [1, 2, 3, 4, 5],
                    steps: [],
                    active: true,
                  });
                  setRoutineModalOpen(true);
                }}
              >
                Nova rotina
              </Button>
            ) : (
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => openNewTask()}>
                Nova tarefa
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Pendentes" value={String(stats.pending)} icon={<ListTodo className="h-4 w-4 text-brand-700" />} />
        <StatCard
          label="Em atraso"
          value={String(stats.overdue)}
          tone={stats.overdue > 0 ? 'negative' : 'positive'}
        />
        <StatCard label="Concluídas hoje" value={String(stats.doneToday)} tone="positive" />
        <StatCard label="Rotinas ativas" value={String(routines.filter((r) => r.active).length)} icon={<Repeat className="h-4 w-4 text-slate-500" />} />
      </div>

      <div className="overflow-x-auto pb-1">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'Lista' },
            { value: 'kanban', label: 'Kanban' },
            { value: 'eisenhower', label: 'Eisenhower' },
            { value: 'routines', label: `Rotinas (${routines.length})` },
            { value: 'pomodoro', label: 'Pomodoro' },
          ]}
        />
      </div>

      {(view === 'list' || view === 'kanban' || view === 'eisenhower') && (
        <Card className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Buscar tarefa"
              placeholder="Buscar tarefa, categoria ou descrição..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {view === 'list' && (
            <Select
              aria-label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'active' | 'all' | TaskStatus)}
              options={[
                { value: 'active', label: 'Em aberto' },
                { value: 'all', label: 'Todas' },
                { value: 'not_started', label: 'Não iniciadas' },
                { value: 'in_progress', label: 'Em andamento' },
                { value: 'waiting', label: 'Aguardando' },
                { value: 'done', label: 'Concluídas' },
              ]}
              wrapperClassName="w-40"
            />
          )}
          <Select
            aria-label="Prioridade"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            options={[
              { value: 'all', label: 'Todas prioridades' },
              { value: 'urgent', label: 'Urgente' },
              { value: 'high', label: 'Alta' },
              { value: 'medium', label: 'Média' },
              { value: 'low', label: 'Baixa' },
            ]}
            wrapperClassName="w-44"
          />
        </Card>
      )}

      {view === 'list' && (
        filteredTasks.length === 0 ? (
          <Card>
            <EmptyState
              icon={ListTodo}
              title="Nenhuma tarefa encontrada"
              message="Crie sua primeira tarefa para organizar seu dia e acompanhar subtarefas."
              action={<Button onClick={() => openNewTask()}>Criar tarefa</Button>}
            />
          </Card>
        ) : (
          <Card padded={false} className="divide-y divide-slate-100 overflow-hidden dark:divide-slate-800">
            {filteredTasks.map((t) => {
              const doneSubs = t.subtasks.filter((s) => s.done).length;
              const isOverdue = Boolean(t.dueDate && t.dueDate < todayIso && t.status !== 'done' && t.status !== 'canceled');
              return (
                <div key={t.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <button
                    type="button"
                    onClick={() => void toggleDone(t)}
                    aria-label={t.status === 'done' ? 'Reabrir tarefa' : 'Concluir tarefa'}
                    className="shrink-0"
                  >
                    <CheckCircle2
                      className={`h-5 w-5 ${t.status === 'done' ? 'text-positive' : 'text-slate-300 hover:text-brand-600'}`}
                    />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-sm font-medium ${t.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                        {t.title}
                      </span>
                      <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                      <Badge>{STATUS_LABEL[t.status]}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {[
                        t.dueDate ? `Prazo: ${fmtDate(t.dueDate)}` : null,
                        t.category || null,
                        t.subtasks.length > 0 ? `Subtarefas: ${doneSubs}/${t.subtasks.length}` : null,
                        t.actualMinutes > 0 ? `Foco: ${t.actualMinutes}min` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Sem prazo definido'}
                      {isOverdue && <span className="ml-2 font-semibold text-negative">Atrasada</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <IconButton
                      label="Editar"
                      size="sm"
                      onClick={() => {
                        setEditingTask(t);
                        setTaskModalOpen(true);
                      }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void deleteTask(t)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </Card>
        )
      )}

      {view === 'kanban' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(['not_started', 'in_progress', 'waiting', 'done'] as TaskStatus[]).map((st) => {
            const colTasks = filteredTasks.filter((t) => t.status === st);
            return (
              <div
                key={st}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDropStatus(e, st)}
                className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    {STATUS_LABEL[st]} ({colTasks.length})
                  </h3>
                  <IconButton label={`Adicionar em ${STATUS_LABEL[st]}`} size="sm" onClick={() => openNewTask('q2', st)}>
                    <Plus className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
                <div className="space-y-2">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/task-id', t.id)}
                      onClick={() => {
                        setEditingTask(t);
                        setTaskModalOpen(true);
                      }}
                      className="cursor-grab rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t.title}</p>
                        <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                      </div>
                      {t.dueDate && (
                        <p className="mt-1.5 text-xs text-slate-400">Prazo: {fmtDate(t.dueDate)}</p>
                      )}
                    </div>
                  ))}
                  {colTasks.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-400">Arraste tarefas para cá</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'eisenhower' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {QUADRANT_META.map((q) => {
            const qTasks = filteredTasks.filter((t) => t.quadrant === q.id && t.status !== 'done' && t.status !== 'canceled');
            return (
              <div
                key={q.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDropQuadrant(e, q.id)}
                className={`rounded-2xl border p-4 ${q.tone}`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{q.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{q.subtitle}</p>
                  </div>
                  <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => openNewTask(q.id)}>
                    Adicionar
                  </Button>
                </div>
                <div className="space-y-2">
                  {qTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/task-id', t.id)}
                      className="flex cursor-grab items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900"
                    >
                      <button type="button" onClick={() => void toggleDone(t)} className="shrink-0">
                        <CheckCircle2 className="h-4 w-4 text-slate-300 hover:text-positive" />
                      </button>
                      <span
                        onClick={() => {
                          setEditingTask(t);
                          setTaskModalOpen(true);
                        }}
                        className="flex-1 cursor-pointer truncate font-medium text-slate-800 dark:text-slate-100"
                      >
                        {t.title}
                      </span>
                      <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                    </div>
                  ))}
                  {qTasks.length === 0 && (
                    <p className="py-5 text-center text-xs text-slate-400">Arraste tarefas para este quadrante</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'routines' && (
        <RoutinesView
          routines={routines}
          logs={routineLogs}
          todayIso={todayIso}
          onEdit={(r) => {
            setEditingRoutine(r);
            setRoutineModalOpen(true);
          }}
        />
      )}

      {view === 'pomodoro' && <PomodoroView tasks={tasks.filter((t) => t.status !== 'done' && t.status !== 'canceled')} />}

      {taskModalOpen && editingTask && (
        <TaskModal
          initial={editingTask}
          goals={goals}
          onClose={() => {
            setTaskModalOpen(false);
            setEditingTask(null);
          }}
        />
      )}

      {routineModalOpen && editingRoutine && (
        <RoutineModal
          initial={editingRoutine}
          onClose={() => {
            setRoutineModalOpen(false);
            setEditingRoutine(null);
          }}
        />
      )}
    </div>
  );
}

function RoutinesView({
  routines,
  logs,
  todayIso,
  onEdit,
}: {
  routines: Routine[];
  logs: RoutineLog[];
  todayIso: string;
  onEdit: (r: Routine) => void;
}) {
  const run = useAction();
  const confirm = useConfirm();

  const toggleStep = async (routine: Routine, stepId: string) => {
    const existing = logs.find((l) => l.routineId === routine.id && l.date === todayIso);
    const currentIds = existing?.completedStepIds ?? [];
    const nextIds = currentIds.includes(stepId)
      ? currentIds.filter((id) => id !== stepId)
      : [...currentIds, stepId];
    const progress = routine.steps.length > 0 ? Math.round((nextIds.length / routine.steps.length) * 100) : 0;

    await run(async () => {
      if (existing) {
        await update('routineLogs', existing.id, { completedStepIds: nextIds, progress });
      } else {
        await create('routineLogs', {
          routineId: routine.id,
          date: todayIso,
          completedStepIds: nextIds,
          progress,
        });
      }
      return true;
    });
  };

  if (routines.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={LayoutGrid}
          title="Nenhuma rotina cadastrada"
          message="Crie rotinas reutilizáveis para manhã, trabalho, estudos ou treino e acompanhe o progresso diário."
        />
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {routines.map((r) => {
        const log = logs.find((l) => l.routineId === r.id && l.date === todayIso);
        const doneIds = new Set(log?.completedStepIds ?? []);
        const progress = r.steps.length > 0 ? Math.round((doneIds.size / r.steps.length) * 100) : 0;
        const periodLabel = ROUTINE_PERIODS.find((p) => p.value === r.period)?.label ?? r.period;

        return (
          <Card key={r.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">{r.name}</h3>
                <p className="text-xs text-slate-400">
                  {periodLabel} · {r.steps.length} etapa(s)
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Badge tone={progress === 100 ? 'positive' : 'brand'}>{progress}%</Badge>
                <IconButton label="Editar rotina" size="sm" onClick={() => onEdit(r)}>
                  <Edit2 className="h-4 w-4" />
                </IconButton>
                <IconButton
                  label="Excluir rotina"
                  size="sm"
                  tone="danger"
                  onClick={async () => {
                    const ok = await confirm({ title: `Excluir rotina "${r.name}"?` });
                    if (ok) await run(() => remove('routines', r.id), 'Rotina excluída');
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
            </div>
            <ProgressBar value={progress} tone={progress === 100 ? 'positive' : 'brand'} size="sm" />
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {r.steps.map((s) => {
                const done = doneIds.has(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void toggleStep(r, s.id)}
                    className="flex w-full items-center justify-between gap-2 py-2 text-left text-sm"
                  >
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className={`h-4 w-4 shrink-0 ${done ? 'text-positive' : 'text-slate-300'}`} />
                      <span className={done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                        {s.title}
                      </span>
                    </span>
                    {s.time && (
                      <span className="text-xs text-slate-400 tabular">
                        <Clock className="mr-1 inline h-3 w-3" />
                        {s.time}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function PomodoroView({ tasks }: { tasks: Task[] }) {
  const run = useAction();
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(tasks[0]?.id ?? '');

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (mode === 'focus' && selectedTaskId) {
            const task = tasks.find((t) => t.id === selectedTaskId);
            if (task) {
              void run(
                () => update('tasks', task.id, { actualMinutes: (task.actualMinutes ?? 0) + 25 }),
                'Ciclo Pomodoro de 25min registrado na tarefa!',
              );
            }
          }
          return mode === 'focus' ? 5 * 60 : 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, selectedTaskId, tasks, run]);

  const switchMode = (next: 'focus' | 'break') => {
    setRunning(false);
    setMode(next);
    setSecondsLeft(next === 'focus' ? 25 * 60 : 5 * 60);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <Card className="mx-auto max-w-lg space-y-5 text-center">
      <div className="flex justify-center gap-2">
        <Button variant={mode === 'focus' ? 'primary' : 'secondary'} size="sm" onClick={() => switchMode('focus')}>
          Foco (25m)
        </Button>
        <Button variant={mode === 'break' ? 'primary' : 'secondary'} size="sm" onClick={() => switchMode('break')}>
          Pausa (5m)
        </Button>
      </div>

      <div className="py-4">
        <Timer className="mx-auto mb-2 h-7 w-7 text-brand-700" />
        <p className="text-5xl font-bold tracking-tight tabular text-slate-900 dark:text-slate-50">
          {mins}:{secs}
        </p>
      </div>

      <Select
        label="Vincular tempo de foco à tarefa"
        value={selectedTaskId}
        onChange={(e) => setSelectedTaskId(e.target.value)}
        placeholder="Nenhuma tarefa vinculada"
        options={tasks.map((t) => ({ value: t.id, label: t.title }))}
      />

      <div className="flex justify-center gap-3">
        <Button
          icon={running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          onClick={() => setRunning((r) => !r)}
        >
          {running ? 'Pausar' : 'Iniciar'}
        </Button>
        <Button
          variant="secondary"
          icon={<RotateCcw className="h-4 w-4" />}
          onClick={() => switchMode(mode)}
        >
          Reiniciar
        </Button>
      </div>
    </Card>
  );
}

function TaskModal({
  initial,
  goals,
  onClose,
}: {
  initial: Task;
  goals: { id: string; title: string }[];
  onClose: () => void;
}) {
  const isNew = !initial.id;
  const run = useAction();

  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(initial.priority);
  const [quadrant, setQuadrant] = useState<EisenhowerQuadrant>(initial.quadrant);
  const [status, setStatus] = useState<TaskStatus>(initial.status);
  const [dueDate, setDueDate] = useState(initial.dueDate ?? '');
  const [category, setCategory] = useState(initial.category ?? '');
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    initial.estimatedMinutes ? String(initial.estimatedMinutes) : '',
  );
  const [linkedGoalId, setLinkedGoalId] = useState(initial.linkedGoalId ?? '');
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>(initial.subtasks ?? []);
  const [newSub, setNewSub] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addSubtask = () => {
    if (!newSub.trim()) return;
    setSubtasks((prev) => [...prev, { id: uid(), title: newSub.trim(), done: false }]);
    setNewSub('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite o título da tarefa.');
    const payload = {
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      quadrant,
      status,
      dueDate: dueDate || null,
      category: category.trim() || undefined,
      estimatedMinutes: estimatedMinutes ? Number(estimatedMinutes) : null,
      actualMinutes: initial.actualMinutes ?? 0,
      linkedGoalId: linkedGoalId || null,
      subtasks,
      completedAt: status === 'done' ? initial.completedAt ?? new Date().toISOString() : null,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('tasks', payload);
        else await update('tasks', initial.id, payload);
        return true;
      },
      isNew ? 'Tarefa criada' : 'Tarefa atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova tarefa' : 'Editar tarefa'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Prioridade"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            options={[
              { value: 'low', label: 'Baixa' },
              { value: 'medium', label: 'Média' },
              { value: 'high', label: 'Alta' },
              { value: 'urgent', label: 'Urgente' },
            ]}
          />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
            options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))}
          />
          <Select
            label="Quadrante"
            value={quadrant}
            onChange={(e) => setQuadrant(e.target.value as EisenhowerQuadrant)}
            options={QUADRANT_META.map((q) => ({ value: q.id, label: q.title }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input label="Data limite" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <Input label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Ex: Pessoal" />
          <Input
            label="Estimativa (min)"
            type="number"
            min={1}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
          />
        </div>

        {goals.length > 0 && (
          <Select
            label="Vincular à meta (opcional)"
            value={linkedGoalId}
            onChange={(e) => setLinkedGoalId(e.target.value)}
            placeholder="Nenhuma"
            options={goals.map((g) => ({ value: g.id, label: g.title }))}
          />
        )}

        <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Subtarefas / Checklist</p>
          <div className="flex gap-2">
            <Input
              placeholder="Nova subtarefa..."
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSubtask();
                }
              }}
            />
            <Button type="button" variant="secondary" size="sm" onClick={addSubtask}>
              Adicionar
            </Button>
          </div>
          {subtasks.map((s) => (
            <div key={s.id} className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={s.done}
                  onChange={() =>
                    setSubtasks((prev) => prev.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))
                  }
                />
                <span className={s.done ? 'line-through text-slate-400' : ''}>{s.title}</span>
              </label>
              <IconButton
                label="Remover subtarefa"
                size="sm"
                tone="danger"
                onClick={() => setSubtasks((prev) => prev.filter((x) => x.id !== s.id))}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          ))}
        </div>

        <Textarea label="Descrição / Observações" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Criar tarefa' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function RoutineModal({ initial, onClose }: { initial: Routine; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();

  const [name, setName] = useState(initial.name);
  const [period, setPeriod] = useState<RoutinePeriod>(initial.period);
  const [steps, setSteps] = useState<RoutineStep[]>(initial.steps);
  const [stepTitle, setStepTitle] = useState('');
  const [stepTime, setStepTime] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addStep = () => {
    if (!stepTitle.trim()) return;
    setSteps((prev) => [...prev, { id: uid(), title: stepTitle.trim(), time: stepTime || undefined }]);
    setStepTitle('');
    setStepTime('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Digite o nome da rotina.');
    const payload = {
      name: name.trim(),
      period,
      weekdays: initial.weekdays,
      steps,
      active: true,
    };
    const ok = await run(
      async () => {
        if (isNew) await create('routines', payload);
        else await update('routines', initial.id, payload);
        return true;
      },
      isNew ? 'Rotina criada' : 'Rotina atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova rotina' : 'Editar rotina'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome da rotina" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Rotina da Manhã" autoFocus />
        <Select
          label="Período"
          value={period}
          onChange={(e) => setPeriod(e.target.value as RoutinePeriod)}
          options={ROUTINE_PERIODS}
        />

        <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Etapas da rotina</p>
          <div className="flex gap-2">
            <Input placeholder="Etapa (ex: Beber água)" value={stepTitle} onChange={(e) => setStepTitle(e.target.value)} />
            <Input type="time" value={stepTime} onChange={(e) => setStepTime(e.target.value)} className="w-28" />
            <Button type="button" variant="secondary" size="sm" onClick={addStep}>
              +
            </Button>
          </div>
          {steps.map((s) => (
            <div key={s.id} className="flex items-center justify-between text-sm">
              <span>
                {s.title} {s.time ? <span className="text-xs text-slate-400">({s.time})</span> : null}
              </span>
              <IconButton label="Remover" size="sm" tone="danger" onClick={() => setSteps((p) => p.filter((x) => x.id !== s.id))}>
                <Trash2 className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          ))}
        </div>

        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Criar rotina' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
