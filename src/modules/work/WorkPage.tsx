import { useMemo, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { Briefcase, Check, Clock, Copy, Download, Edit2, FileText, Plus, Search, Trash2 } from 'lucide-react';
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
  Segmented,
  Select,
  Spinner,
  StatCard,
  Textarea,
  useAction,
  useConfirm,
  useToast,
} from '@/components/ui';
import { create, remove, update, useList } from '@/data/api';
import { useFormat, useSettings } from '@/context/settings';
import { PRIORITIES } from '@/lib/constants';
import { downloadTextFile, toCSV } from '@/lib/csv';
import { isValidISODate, minutesToLabel, monthKey, today } from '@/lib/dates';
import { weekRange } from '@/lib/study';
import type { Priority, WorkPrompt, WorkPromptKind, WorkPromptStatus, WorkTask, WorkTaskStatus, WorkTimeEntry } from '@/types';

type Tab = 'prompts' | 'tasks' | 'hours';

const KIND_LABEL: Record<WorkPromptKind, string> = {
  prompt: 'Prompt',
  ticket: 'Chamado',
  spec: 'Especificação',
};

const PROMPT_STATUS_LABEL: Record<WorkPromptStatus, string> = {
  draft: 'Rascunho',
  ready: 'Pronto',
  in_progress: 'Em desenvolvimento',
  done: 'Concluído',
};

const PROMPT_STATUS_TONE: Record<WorkPromptStatus, 'neutral' | 'brand' | 'warn' | 'positive'> = {
  draft: 'neutral',
  ready: 'brand',
  in_progress: 'warn',
  done: 'positive',
};

const TASK_STATUS_LABEL: Record<WorkTaskStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em andamento',
  done: 'Concluída',
};

const PRIORITY_TONE: Record<Priority, 'negative' | 'warn' | 'neutral'> = {
  high: 'negative',
  medium: 'warn',
  low: 'neutral',
};

export default function WorkPage() {
  const [tab, setTab] = useState<Tab>('prompts');
  const prompts = useList('workPrompts');
  const tasks = useList('workTasks');
  const entries = useList('workTimeEntries');

  if (!prompts || !tasks || !entries) return <Spinner />;

  return (
    <div className="space-y-5">
      <PageHeader title="Trabalho e Prompts" subtitle="Organize prompts, chamados, tarefas e apontamento de horas" />

      <div className="overflow-x-auto pb-1">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'prompts', label: `Prompts (${prompts.length})` },
            { value: 'tasks', label: `Tarefas (${tasks.filter((t) => t.status !== 'done').length})` },
            { value: 'hours', label: 'Apontamento de horas' },
          ]}
        />
      </div>

      {tab === 'prompts' && <PromptsTab prompts={prompts} />}
      {tab === 'tasks' && <TasksTab tasks={tasks} />}
      {tab === 'hours' && <HoursTab entries={entries} />}
    </div>
  );
}

// ---------- Prompts & Chamados ----------
function PromptsTab({ prompts }: { prompts: WorkPrompt[] }) {
  const run = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | WorkPromptKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkPromptStatus>('all');
  const [editing, setEditing] = useState<WorkPrompt | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prompts
      .filter((p) => {
        if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (q) {
          const hay = `${p.title} ${p.project} ${p.content} ${p.tags ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [prompts, search, kindFilter, statusFilter]);

  const openNew = () => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      title: '',
      kind: 'prompt',
      project: '',
      content: '',
      status: 'ready',
      tags: '',
    });
    setModalOpen(true);
  };

  const copyContent = async (p: WorkPrompt) => {
    try {
      await navigator.clipboard.writeText(p.content);
      setCopiedId(p.id);
      toast.success('Prompt copiado');
      setTimeout(() => setCopiedId((cur) => (cur === p.id ? null : cur)), 2000);
    } catch {
      toast.error('Não foi possível copiar automaticamente.');
    }
  };

  const handleDelete = async (p: WorkPrompt) => {
    const ok = await confirm({ title: `Excluir "${p.title}"?` });
    if (!ok) return;
    await run(() => remove('workPrompts', p.id), 'Item excluído');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar prompts, projetos ou tags..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <Select
            aria-label="Tipo"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | WorkPromptKind)}
            options={[
              { value: 'all', label: 'Todos os tipos' },
              { value: 'prompt', label: 'Prompt' },
              { value: 'ticket', label: 'Chamado' },
              { value: 'spec', label: 'Especificação' },
            ]}
            wrapperClassName="w-40"
          />
          <Select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkPromptStatus)}
            options={[
              { value: 'all', label: 'Todos status' },
              { value: 'ready', label: 'Pronto' },
              { value: 'in_progress', label: 'Em desenvolvimento' },
              { value: 'draft', label: 'Rascunho' },
              { value: 'done', label: 'Concluído' },
            ]}
            wrapperClassName="w-44"
          />
        </div>
        <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
          Novo prompt
        </Button>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="Nenhum prompt ou chamado encontrado"
            message="Guarde seus prompts, especificações de chamados e ideias de projeto em um só lugar."
            action={<Button onClick={openNew}>Criar prompt</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-slate-900">{p.title}</h3>
                    {p.project && <p className="text-xs font-medium text-brand-700">{p.project}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Badge>{KIND_LABEL[p.kind]}</Badge>
                    <Badge tone={PROMPT_STATUS_TONE[p.status]}>{PROMPT_STATUS_LABEL[p.status]}</Badge>
                  </div>
                </div>
                <p className="line-clamp-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{p.content}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={copiedId === p.id ? <Check className="h-3.5 w-3.5 text-positive" /> : <Copy className="h-3.5 w-3.5" />}
                  onClick={() => void copyContent(p)}
                >
                  {copiedId === p.id ? 'Copiado' : 'Copiar'}
                </Button>
                <div className="flex items-center gap-0.5">
                  <IconButton
                    label="Editar"
                    size="sm"
                    onClick={() => {
                      setEditing(p);
                      setModalOpen(true);
                    }}
                  >
                    <Edit2 className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(p)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && editing && (
        <PromptModal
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

function PromptModal({ initial, onClose }: { initial: WorkPrompt; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState<WorkPromptKind>(initial.kind);
  const [status, setStatus] = useState<WorkPromptStatus>(initial.status);
  const [project, setProject] = useState(initial.project);
  const [content, setContent] = useState(initial.content);
  const [tags, setTags] = useState(initial.tags ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite um título.');
    if (!content.trim()) return setError('Digite o conteúdo do prompt ou chamado.');
    const payload = {
      title: title.trim(),
      kind,
      status,
      project: project.trim() || 'Geral',
      content: content.trim(),
      tags: tags.trim() || undefined,
    };
    const ok = await run(
      async () => {
        if (isNew) await create('workPrompts', payload);
        else await update('workPrompts', initial.id, payload);
        return true;
      },
      isNew ? 'Salvo com sucesso' : 'Atualizado com sucesso',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo prompt / chamado' : 'Editar prompt / chamado'} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Tipo"
            value={kind}
            onChange={(e) => setKind(e.target.value as WorkPromptKind)}
            options={[
              { value: 'prompt', label: 'Prompt' },
              { value: 'ticket', label: 'Chamado' },
              { value: 'spec', label: 'Especificação' },
            ]}
          />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as WorkPromptStatus)}
            options={[
              { value: 'ready', label: 'Pronto' },
              { value: 'in_progress', label: 'Em desenvolvimento' },
              { value: 'draft', label: 'Rascunho' },
              { value: 'done', label: 'Concluído' },
            ]}
          />
          <Input label="Projeto / Sistema" placeholder="Ex.: Portal do Cliente, CONECTA" value={project} onChange={(e) => setProject(e.target.value)} />
        </div>
        <Textarea label="Conteúdo / Escopo" value={content} onChange={(e) => setContent(e.target.value)} rows={6} />
        <Input label="Tags (opcional)" placeholder="zendesk, bi, portal" value={tags} onChange={(e) => setTags(e.target.value)} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Salvar' : 'Atualizar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- Tarefas do Trabalho ----------
function TasksTab({ tasks }: { tasks: WorkTask[] }) {
  const { date: fmtDate } = useFormat();
  const run = useAction();
  const confirm = useConfirm();

  const [filter, setFilter] = useState<'pending' | 'done' | 'all'>('pending');
  const [editing, setEditing] = useState<WorkTask | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const todayISO = today();

  const filtered = useMemo(() => {
    return tasks
      .filter((t) => {
        if (filter === 'pending') return t.status !== 'done';
        if (filter === 'done') return t.status === 'done';
        return true;
      })
      .sort((a, b) => (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31'));
  }, [tasks, filter]);

  const openNew = () => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      title: '',
      description: '',
      project: '',
      priority: 'high',
      dueDate: todayISO,
      status: 'pending',
    });
    setModalOpen(true);
  };

  const handleDelete = async (t: WorkTask) => {
    const ok = await confirm({ title: `Excluir "${t.title}"?` });
    if (!ok) return;
    await run(() => remove('workTasks', t.id), 'Tarefa excluída');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'pending', label: 'Pendentes' },
            { value: 'done', label: 'Concluídas' },
            { value: 'all', label: 'Todas' },
          ]}
        />
        <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
          Nova tarefa
        </Button>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Briefcase}
            title="Nenhuma tarefa encontrada"
            message="Organize suas entregas, chamados e apresentações do trabalho."
            action={<Button onClick={openNew}>Adicionar tarefa</Button>}
          />
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100">
          {filtered.map((t) => {
            const done = t.status === 'done';
            const overdue = !done && !!t.dueDate && t.dueDate < todayISO;
            return (
              <div key={t.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 items-start gap-3">
                  <Checkbox
                    checked={done}
                    tone="positive"
                    className="mt-0.5"
                    onChange={(v) => void run(() => update('workTasks', t.id, { status: v ? 'done' : 'pending' }))}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={clsx('text-sm font-medium', done ? 'line-through text-slate-400' : 'text-slate-900')}>
                        {t.title}
                      </span>
                      {t.project && <Badge tone="brand">{t.project}</Badge>}
                      <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITIES.find((p) => p.value === t.priority)?.label}</Badge>
                      {overdue && <Badge tone="negative">Atrasada</Badge>}
                    </div>
                    {t.description && <p className="mt-0.5 text-xs text-slate-500">{t.description}</p>}
                    <p className="mt-0.5 text-xs text-slate-400">
                      {TASK_STATUS_LABEL[t.status]}
                      {t.dueDate ? ` · Prazo: ${fmtDate(t.dueDate)}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <IconButton
                    label="Editar"
                    size="sm"
                    onClick={() => {
                      setEditing(t);
                      setModalOpen(true);
                    }}
                  >
                    <Edit2 className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(t)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {modalOpen && editing && (
        <TaskModal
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

function TaskModal({ initial, onClose }: { initial: WorkTask; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description ?? '');
  const [project, setProject] = useState(initial.project);
  const [priority, setPriority] = useState<Priority>(initial.priority);
  const [status, setStatus] = useState<WorkTaskStatus>(initial.status);
  const [dueDate, setDueDate] = useState(initial.dueDate ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite o título da tarefa.');
    if (dueDate && !isValidISODate(dueDate)) return setError('Digite um prazo válido.');
    const payload = {
      title: title.trim(),
      description: description.trim() || undefined,
      project: project.trim() || 'Trabalho',
      priority,
      status,
      dueDate: dueDate || null,
    };
    const ok = await run(
      async () => {
        if (isNew) await create('workTasks', payload);
        else await update('workTasks', initial.id, payload);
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
        <Textarea label="Detalhes (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Projeto / Área" placeholder="Ex.: Zendesk, BI, Ogochi" value={project} onChange={(e) => setProject(e.target.value)} />
          <Input label="Prazo (opcional)" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Prioridade" value={priority} onChange={(e) => setPriority(e.target.value as Priority)} options={PRIORITIES} />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as WorkTaskStatus)}
            options={[
              { value: 'pending', label: 'Pendente' },
              { value: 'in_progress', label: 'Em andamento' },
              { value: 'done', label: 'Concluída' },
            ]}
          />
        </div>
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

// ---------- Apontamento de Horas ----------
function calcMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((x) => Number.isNaN(x))) return 0;
  return eh * 60 + em - (sh * 60 + sm);
}

function HoursTab({ entries }: { entries: WorkTimeEntry[] }) {
  const { date: fmtDate } = useFormat();
  const settings = useSettings();
  const run = useAction();
  const confirm = useConfirm();

  const [editing, setEditing] = useState<WorkTimeEntry | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const todayISO = today();
  const week = useMemo(() => weekRange(todayISO, settings.weekStartsOn), [todayISO, settings.weekStartsOn]);
  const thisMonth = todayISO.slice(0, 7);

  const stats = useMemo(() => {
    let todayMin = 0;
    let weekMin = 0;
    let monthMin = 0;
    for (const e of entries) {
      if (e.date === todayISO) todayMin += e.minutes;
      if (e.date >= week.start && e.date <= week.end) weekMin += e.minutes;
      if (monthKey(e.date) === thisMonth) monthMin += e.minutes;
    }
    return { todayMin, weekMin, monthMin };
  }, [entries, todayISO, week, thisMonth]);

  const sorted = useMemo(
    () => [...entries].sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.startTime.localeCompare(a.startTime))),
    [entries],
  );

  const openNew = () => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      date: todayISO,
      activity: '',
      project: '',
      startTime: '09:00',
      endTime: '12:00',
      minutes: 180,
      notes: '',
    });
    setModalOpen(true);
  };

  const handleDelete = async (e: WorkTimeEntry) => {
    const ok = await confirm({ title: 'Excluir apontamento?', message: `Remover "${e.activity}"?` });
    if (!ok) return;
    await run(() => remove('workTimeEntries', e.id), 'Apontamento excluído');
  };

  const exportCsv = () => {
    const rows = [
      ['Data', 'Atividade', 'Projeto/Local', 'Início', 'Fim', 'Duração (min)', 'Observações'],
      ...sorted.map((e) => [e.date, e.activity, e.project ?? '', e.startTime, e.endTime, e.minutes, e.notes ?? '']),
    ];
    downloadTextFile(`apontamento-horas-${todayISO}.csv`, toCSV(rows));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Hoje" value={minutesToLabel(stats.todayMin)} />
        <StatCard label="Nesta semana" value={minutesToLabel(stats.weekMin)} />
        <StatCard label="Neste mês" value={minutesToLabel(stats.monthMin)} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportCsv}>
          Exportar CSV
        </Button>
        <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
          Registrar horas
        </Button>
      </div>

      {sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={Clock}
            title="Nenhum apontamento de horas"
            message="Registre reuniões, visitas, atendimentos e horas trabalhadas."
            action={<Button onClick={openNew}>Registrar horas</Button>}
          />
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100">
          {sorted.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-900">{e.activity}</span>
                  {e.project && <Badge tone="brand">{e.project}</Badge>}
                  <Badge tone="positive">{minutesToLabel(e.minutes)}</Badge>
                </div>
                <p className="text-xs text-slate-400">
                  {fmtDate(e.date)} · {e.startTime} às {e.endTime}
                  {e.notes ? ` · ${e.notes}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <IconButton
                  label="Editar"
                  size="sm"
                  onClick={() => {
                    setEditing(e);
                    setModalOpen(true);
                  }}
                >
                  <Edit2 className="h-4 w-4" />
                </IconButton>
                <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(e)}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
            </div>
          ))}
        </Card>
      )}

      {modalOpen && editing && (
        <TimeEntryModal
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

function TimeEntryModal({ initial, onClose }: { initial: WorkTimeEntry; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();
  const [date, setDate] = useState(initial.date);
  const [activity, setActivity] = useState(initial.activity);
  const [project, setProject] = useState(initial.project ?? '');
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const mins = calcMinutes(startTime, endTime);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activity.trim()) return setError('Descreva a atividade realizada.');
    if (!isValidISODate(date)) return setError('Digite uma data válida.');
    if (mins <= 0) return setError('O horário de término deve ser após o início.');

    const payload = {
      date,
      activity: activity.trim(),
      project: project.trim() || undefined,
      startTime,
      endTime,
      minutes: mins,
      notes: notes.trim() || undefined,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('workTimeEntries', payload);
        else await update('workTimeEntries', initial.id, payload);
        return true;
      },
      isNew ? 'Horas registradas' : 'Apontamento atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Registrar horas' : 'Editar apontamento'} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Atividade" placeholder="Ex.: Ida ao Pollen Chapecó" value={activity} onChange={(e) => setActivity(e.target.value)} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Input label="Projeto / Local" placeholder="Opcional" value={project} onChange={(e) => setProject(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Início" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label="Término" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </div>
        <p className="text-xs text-slate-500">
          Duração calculada: <span className="font-semibold text-slate-800">{mins > 0 ? minutesToLabel(mins) : 'Inválida'}</span>
        </p>
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Salvar' : 'Atualizar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
