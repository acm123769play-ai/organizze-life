import { useMemo, useState, type FormEvent } from 'react';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import clsx from 'clsx';
import { AlertTriangle, Bell, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Download, Edit2, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ColorDot,
  EmptyState,
  IconButton,
  Input,
  Modal,
  PageHeader,
  SectionTitle,
  Segmented,
  Select,
  Spinner,
  Textarea,
  Toggle,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, update, useList } from '@/data/api';
import { useFormat, useSettings } from '@/context/settings';
import { useCategories } from '@/hooks/useCategories';
import { downloadTextFile } from '@/lib/csv';
import { isValidISODate, toISODate, today } from '@/lib/dates';
import { computeDebt, upcomingInstallments } from '@/lib/debts';
import type { CalendarEvent } from '@/types';

type ViewMode = 'month' | 'week' | 'day' | 'agenda';
type SourceFilter = 'all' | 'personal' | 'work' | 'study' | 'finance' | 'debts' | 'goals';

interface UnifiedItem {
  id: string;
  source: Exclude<SourceFilter, 'all'>;
  date: string;
  time?: string;
  title: string;
  subtitle?: string;
  color: string;
  done?: boolean;
  overdue?: boolean;
  event?: CalendarEvent;
  onToggleDone?: () => Promise<void>;
}

const SOURCE_LABELS: { value: SourceFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'personal', label: 'Tarefas e Eventos' },
  { value: 'work', label: 'Trabalho' },
  { value: 'study', label: 'Estudos' },
  { value: 'finance', label: 'Finanças' },
  { value: 'debts', label: 'Dívidas' },
  { value: 'goals', label: 'Metas' },
];

const REMINDER_OPTIONS = [
  { value: '', label: 'Sem lembrete' },
  { value: '0', label: 'No horário' },
  { value: '15', label: '15 minutos antes' },
  { value: '30', label: '30 minutos antes' },
  { value: '60', label: '1 hora antes' },
  { value: '1440', label: '1 dia antes' },
];

export default function CalendarPage() {
  const settings = useSettings();
  const { money, date: fmtDate } = useFormat();
  const confirm = useConfirm();
  const run = useAction();

  const [view, setView] = useState<ViewMode>('month');
  const [cursor, setCursor] = useState<string>(today());
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);

  const events = useList('events');
  const transactions = useList('transactions');
  const debts = useList('debts');
  const debtPayments = useList('debtPayments');
  const sessions = useList('studySessions');
  const assessments = useList('assessments');
  const plans = useList('studyPlans');
  const goals = useList('goals');
  const workTasks = useList('workTasks');
  const tasks = useList('tasks');
  const { parents: eventCats, byId: catById } = useCategories('event');

  const todayISO = today();

  const range = useMemo(() => {
    const d = parseISO(cursor);
    if (view === 'day') return { start: cursor, end: cursor };
    if (view === 'week') {
      return {
        start: toISODate(startOfWeek(d, { weekStartsOn: settings.weekStartsOn })),
        end: toISODate(endOfWeek(d, { weekStartsOn: settings.weekStartsOn })),
      };
    }
    const ms = startOfMonth(d);
    const me = endOfMonth(d);
    return {
      start: toISODate(startOfWeek(ms, { weekStartsOn: settings.weekStartsOn })),
      end: toISODate(endOfWeek(me, { weekStartsOn: settings.weekStartsOn })),
    };
  }, [cursor, view, settings.weekStartsOn]);

  const items = useMemo<UnifiedItem[]>(() => {
    if (!events || !transactions || !debts || !debtPayments || !sessions || !assessments || !plans || !goals) return [];
    const list: UnifiedItem[] = [];
    const planMap = new Map(plans.map((p) => [p.id, p]));

    for (const ev of events) {
      if (categoryFilter && ev.categoryId !== categoryFilter) continue;
      const cat = ev.categoryId ? catById.get(ev.categoryId) : undefined;
      list.push({
        id: `ev-${ev.id}`,
        source: 'personal',
        date: ev.date,
        time: ev.allDay ? undefined : ev.startTime,
        title: ev.title,
        subtitle: ev.kind === 'task' ? 'Tarefa' : 'Compromisso',
        color: cat?.color ?? '#2550eb',
        done: ev.done,
        overdue: ev.kind === 'task' && !ev.done && ev.date < todayISO,
        event: ev,
        onToggleDone: () => update('events', ev.id, { done: !ev.done }),
      });
    }

    if (!categoryFilter) {
      for (const s of sessions) {
        const p = planMap.get(s.planId);
        list.push({
          id: `ss-${s.id}`,
          source: 'study',
          date: s.date,
          title: `Estudo: ${p?.name ?? 'Plano'}`,
          subtitle: `${s.minutes} min`,
          color: p?.color ?? '#9333ea',
          done: true,
        });
      }
      for (const a of assessments) {
        const p = planMap.get(a.planId);
        const typeLabel = a.type === 'exam' ? 'Prova' : a.type === 'assignment' ? 'Trabalho' : 'Prazo';
        list.push({
          id: `as-${a.id}`,
          source: 'study',
          date: a.dueDate,
          time: a.dueTime,
          title: a.title,
          subtitle: `${typeLabel} · ${p?.name ?? 'Estudos'}`,
          color: p?.color ?? '#9333ea',
          done: a.done,
          overdue: !a.done && a.dueDate < todayISO,
          onToggleDone: () => update('assessments', a.id, { done: !a.done }),
        });
      }

      for (const t of transactions) {
        list.push({
          id: `tx-${t.id}`,
          source: 'finance',
          date: t.date,
          title: t.description,
          subtitle: `${t.type === 'income' ? '+' : '-'}${money(t.amount)}${t.paid ? '' : ' · Pendente'}`,
          color: t.type === 'income' ? '#16a34a' : '#dc4b4b',
          done: t.paid,
          overdue: !t.paid && t.date < todayISO,
          onToggleDone: () => update('transactions', t.id, { paid: !t.paid }),
        });
      }

      const instEnd = range.end > toISODate(addDays(parseISO(todayISO), 30)) ? range.end : toISODate(addDays(parseISO(todayISO), 30));
      const instStart = range.start < todayISO ? range.start : todayISO;
      for (const d of debts) {
        const c = computeDebt(d, debtPayments, todayISO);
        for (const inst of upcomingInstallments(d, c, instStart, instEnd)) {
          list.push({
            id: `db-${d.id}-${inst.n}`,
            source: 'debts',
            date: inst.date,
            title: `${d.creditor} (${inst.n}/${d.totalInstallments})`,
            subtitle: money(inst.amount),
            color: '#dc4b4b',
            done: false,
            overdue: inst.date < todayISO,
          });
        }
      }

      for (const g of goals) {
        if (!g.deadline) continue;
        list.push({
          id: `gl-${g.id}`,
          source: 'goals',
          date: g.deadline,
          title: `Meta: ${g.title}`,
          subtitle: g.completed ? 'Concluída' : 'Prazo da meta',
          color: '#16a34a',
          done: g.completed,
          overdue: !g.completed && g.deadline < todayISO,
          onToggleDone: () =>
            update('goals', g.id, {
              completed: !g.completed,
              completedAt: !g.completed ? new Date().toISOString() : null,
            }),
        });
      }

      for (const wt of workTasks ?? []) {
        if (!wt.dueDate) continue;
        const done = wt.status === 'done';
        list.push({
          id: `wt-${wt.id}`,
          source: 'work',
          date: wt.dueDate,
          title: `Trabalho: ${wt.title}`,
          subtitle: wt.project || 'Tarefa do trabalho',
          color: '#d97706',
          done,
          overdue: !done && wt.dueDate < todayISO,
          onToggleDone: () => update('workTasks', wt.id, { status: done ? 'pending' : 'done' }),
        });
      }

      for (const tk of tasks ?? []) {
        if (!tk.dueDate || tk.status === 'canceled') continue;
        const done = tk.status === 'done';
        list.push({
          id: `tk-${tk.id}`,
          source: 'personal',
          date: tk.dueDate,
          time: tk.startTime ?? undefined,
          title: `Tarefa: ${tk.title}`,
          subtitle: tk.category || 'Rotina e Tarefas',
          color: '#4f46e5',
          done,
          overdue: !done && tk.dueDate < todayISO,
          onToggleDone: () =>
            update('tasks', tk.id, {
              status: done ? 'not_started' : 'done',
              completedAt: done ? null : new Date().toISOString(),
            }),
        });
      }
    }

    return list
      .filter((it) => sourceFilter === 'all' || it.source === sourceFilter)
      .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : (a.time ?? '99:99').localeCompare(b.time ?? '99:99')));
  }, [events, transactions, debts, debtPayments, sessions, assessments, plans, goals, workTasks, tasks, categoryFilter, catById, todayISO, money, range.end, range.start, sourceFilter]);

  const loading = !events || !transactions || !debts || !debtPayments || !sessions || !assessments || !plans || !goals;

  const shift = (dir: -1 | 1) => {
    const d = parseISO(cursor);
    if (view === 'day') setCursor(toISODate(dir === 1 ? addDays(d, 1) : subDays(d, 1)));
    else if (view === 'week') setCursor(toISODate(dir === 1 ? addWeeks(d, 1) : subWeeks(d, 1)));
    else setCursor(toISODate(dir === 1 ? addMonths(d, 1) : subMonths(d, 1)));
  };

  const openNew = (date = cursor) => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      title: '',
      date,
      startTime: '09:00',
      endTime: '10:00',
      allDay: false,
      kind: 'task',
      categoryId: eventCats[0]?.id ?? null,
      done: false,
      reminderMinutes: 30,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: CalendarEvent) => {
    setEditing(ev);
    setModalOpen(true);
  };

  const handleDelete = async (ev: CalendarEvent) => {
    const ok = await confirm({ title: 'Excluir evento?', message: `Remover "${ev.title}" da sua agenda?` });
    if (!ok) return;
    await run(() => remove('events', ev.id), 'Evento excluído');
  };

  const monthDays = useMemo(() => {
    const start = parseISO(range.start);
    const end = parseISO(range.end);
    const days: string[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) days.push(toISODate(d));
    return days;
  }, [range.start, range.end]);

  const dayItems = useMemo(() => items.filter((i) => i.date === cursor), [items, cursor]);
  const dayConflicts = useMemo(() => {
    const timed = dayItems.filter((i) => i.time);
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const it of timed) {
      if (seen.has(it.time!)) dupes.push(it.time!);
      seen.add(it.time!);
    }
    return dupes;
  }, [dayItems]);
  const upcoming = useMemo(() => items.filter((i) => i.date >= todayISO && !i.done).slice(0, 12), [items, todayISO]);

  const exportIcs = () => {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Organizze Life//Agenda//PT-BR'];
    for (const it of items.slice(0, 200)) {
      const dt = it.date.replace(/-/g, '');
      const tm = it.time ? `T${it.time.replace(':', '')}00` : '';
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${it.id}@organizze-life`);
      lines.push(`DTSTART${tm ? '' : ';VALUE=DATE'}:${dt}${tm}`);
      lines.push(`SUMMARY:${it.title.replace(/[\r\n]/g, ' ')}`);
      if (it.subtitle) lines.push(`DESCRIPTION:${it.subtitle.replace(/[\r\n]/g, ' ')}`);
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    downloadTextFile(`agenda-${todayISO}.ics`, lines.join('\r\n'), 'text/calendar;charset=utf-8');
  };

  const headerLabel = useMemo(() => {
    const d = parseISO(cursor);
    if (view === 'day') return fmtDate(cursor);
    if (view === 'week') return `${fmtDate(range.start)} – ${fmtDate(range.end)}`;
    return format(d, 'MMMM yyyy', { locale: ptBR });
  }, [cursor, view, fmtDate, range.start, range.end]);

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agenda e Tarefas"
        subtitle="Tarefas, compromissos, estudos, finanças, dívidas e metas"
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportIcs}>
              Exportar .ics
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => openNew(cursor)}>
              Novo evento
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconButton label="Anterior" onClick={() => shift(-1)}>
            <ChevronLeft className="h-5 w-5" />
          </IconButton>
          <span className="min-w-[140px] text-center text-sm font-semibold capitalize text-slate-800">{headerLabel}</span>
          <IconButton label="Próximo" onClick={() => shift(1)}>
            <ChevronRight className="h-5 w-5" />
          </IconButton>
          <Button variant="secondary" size="sm" onClick={() => setCursor(todayISO)}>
            Hoje
          </Button>
        </div>

        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: 'Dia' },
            { value: 'week', label: 'Semana' },
            { value: 'month', label: 'Mês' },
            { value: 'agenda', label: 'Agenda' },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Filtrar por módulo"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
          options={SOURCE_LABELS}
          wrapperClassName="w-44"
        />
        {(sourceFilter === 'all' || sourceFilter === 'personal') && eventCats.length > 0 && (
          <Select
            aria-label="Filtrar por categoria"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            placeholder="Todas categorias"
            options={eventCats.map((c) => ({ value: c.id, label: c.name }))}
            wrapperClassName="w-44"
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          {view === 'month' && (
            <Card padded={false} className="overflow-hidden">
              <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70 text-center text-xs font-medium capitalize text-slate-500">
                {monthDays.slice(0, 7).map((d) => (
                  <div key={d} className="py-2">
                    {format(parseISO(d), 'EEE', { locale: ptBR })}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                {monthDays.map((d) => {
                  const inMonth = isSameMonth(parseISO(d), parseISO(cursor));
                  const isToday = d === todayISO;
                  const isSelected = d === cursor;
                  const list = items.filter((i) => i.date === d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCursor(d)}
                      className={clsx(
                        'flex min-h-[72px] sm:min-h-[88px] flex-col items-start p-1.5 text-left transition-colors hover:bg-slate-50',
                        !inMonth && 'bg-slate-50/40 text-slate-400',
                        isSelected && 'bg-brand-50/60 ring-1 ring-inset ring-brand-500',
                      )}
                    >
                      <span
                        className={clsx(
                          'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
                          isToday ? 'bg-brand-900 text-white' : 'text-slate-700',
                        )}
                      >
                        {format(parseISO(d), 'd')}
                      </span>
                      <div className="mt-1 w-full space-y-0.5 overflow-hidden">
                        {list.slice(0, 2).map((it) => (
                          <div
                            key={it.id}
                            className={clsx('truncate rounded px-1 py-0.5 text-[10px] font-medium', it.done && 'line-through opacity-60')}
                            style={{ backgroundColor: it.color + '1a', color: it.color }}
                          >
                            {it.title}
                          </div>
                        ))}
                        {list.length > 2 && <div className="px-1 text-[10px] text-slate-400">+{list.length - 2}</div>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          {view === 'week' && (
            <div className="space-y-2">
              {monthDays.map((d) => {
                const list = items.filter((i) => i.date === d);
                const isToday = d === todayISO;
                return (
                  <Card key={d} className={clsx(isToday && 'border-brand-300')}>
                    <div className="mb-2 flex items-center justify-between">
                      <button type="button" onClick={() => setCursor(d)} className="text-sm font-semibold capitalize text-slate-800 hover:text-brand-700">
                        {format(parseISO(d), 'EEE', { locale: ptBR })} · {fmtDate(d)} {isToday && <Badge tone="brand">Hoje</Badge>}
                      </button>
                      <IconButton label="Adicionar neste dia" size="sm" onClick={() => openNew(d)}>
                        <Plus className="h-4 w-4" />
                      </IconButton>
                    </div>
                    {list.length === 0 ? (
                      <p className="text-xs text-slate-400">Sem atividades</p>
                    ) : (
                      <div className="space-y-1.5">
                        {list.map((it) => (
                          <CalendarItemRow key={it.id} item={it} onEdit={openEdit} onDelete={handleDelete} />
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}

          {view === 'agenda' && (
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Lista cronológica de compromissos</h2>
                <span className="text-xs text-slate-400">{items.filter((i) => i.date >= todayISO).length} próximo(s)</span>
              </div>
              {items.filter((i) => i.date >= todayISO).length === 0 ? (
                <EmptyState icon={CalendarIcon} title="Agenda livre" message="Nenhum compromisso futuro encontrado para os filtros atuais." />
              ) : (
                <div className="space-y-2">
                  {items
                    .filter((i) => i.date >= todayISO)
                    .slice(0, 60)
                    .map((it) => (
                      <div key={it.id} className="space-y-1">
                        <p className="text-xs font-semibold text-slate-500">{fmtDate(it.date)}</p>
                        <CalendarItemRow item={it} onEdit={openEdit} onDelete={handleDelete} />
                      </div>
                    ))}
                </div>
              )}
            </Card>
          )}

          {view !== 'week' && view !== 'agenda' && (
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    {fmtDate(cursor)} {cursor === todayISO && <Badge tone="brand">Hoje</Badge>}
                  </h2>
                  {dayConflicts.length > 0 && (
                    <Badge tone="warn">
                      <AlertTriangle className="mr-1 inline h-3 w-3" />
                      Conflito de horário ({dayConflicts[0]})
                    </Badge>
                  )}
                </div>
                <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => openNew(cursor)}>
                  Adicionar
                </Button>
              </div>
              {dayItems.length === 0 ? (
                <EmptyState icon={CalendarIcon} title="Nada agendado" message="Adicione uma tarefa ou compromisso para este dia." />
              ) : (
                <div className="space-y-2">
                  {dayItems.map((it) => (
                    <CalendarItemRow key={it.id} item={it} onEdit={openEdit} onDelete={handleDelete} />
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        <div>
          <SectionTitle>Próximas atividades</SectionTitle>
          <Card>
            {upcoming.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">Nenhuma atividade pendente.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcoming.map((it) => (
                  <div key={it.id} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                    <ColorDot color={it.color} className="mt-1.5" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">{it.title}</p>
                      <p className="text-xs text-slate-400">
                        {fmtDate(it.date)}
                        {it.time ? ` · ${it.time}` : ''}
                        {it.subtitle ? ` · ${it.subtitle}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {modalOpen && editing && (
        <EventModal
          initial={editing}
          categories={eventCats}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function CalendarItemRow({
  item,
  onEdit,
  onDelete,
}: {
  item: UnifiedItem;
  onEdit: (ev: CalendarEvent) => void;
  onDelete: (ev: CalendarEvent) => void;
}) {
  const run = useAction();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2">
      {item.onToggleDone ? (
        <Checkbox checked={!!item.done} tone="positive" onChange={() => void run(item.onToggleDone!)} />
      ) : (
        <ColorDot color={item.color} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={clsx('truncate text-sm font-medium', item.done ? 'line-through text-slate-400' : 'text-slate-800')}>
            {item.title}
          </span>
          {item.overdue && <Badge tone="negative">Atrasado</Badge>}
        </div>
        <p className="text-xs text-slate-500">
          {item.time ? `${item.time} · ` : ''}
          {item.subtitle}
          {item.event?.reminderMinutes != null && (
            <span className="ml-1.5 inline-flex items-center gap-0.5 text-brand-700">
              <Bell className="h-3 w-3" /> {item.event.reminderMinutes}m
            </span>
          )}
        </p>
      </div>
      {item.event && (
        <div className="flex items-center gap-0.5">
          <IconButton label="Editar evento" size="sm" onClick={() => onEdit(item.event!)}>
            <Edit2 className="h-4 w-4" />
          </IconButton>
          <IconButton label="Excluir evento" size="sm" tone="danger" onClick={() => onDelete(item.event!)}>
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      )}
    </div>
  );
}

function EventModal({
  initial,
  categories,
  onClose,
}: {
  initial: CalendarEvent;
  categories: { id: string; name: string }[];
  onClose: () => void;
}) {
  const run = useAction();
  const isNew = !initial.id;
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState<'task' | 'appointment'>(initial.kind);
  const [date, setDate] = useState(initial.date);
  const [allDay, setAllDay] = useState(initial.allDay);
  const [startTime, setStartTime] = useState(initial.startTime ?? '09:00');
  const [endTime, setEndTime] = useState(initial.endTime ?? '10:00');
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? '');
  const [reminder, setReminder] = useState(initial.reminderMinutes != null ? String(initial.reminderMinutes) : '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite um título.');
    if (!isValidISODate(date)) return setError('Digite uma data válida.');
    if (!allDay && startTime && endTime && endTime < startTime) {
      return setError('O horário final deve ser após o inicial.');
    }
    const payload = {
      title: title.trim(),
      kind,
      date,
      allDay,
      startTime: allDay ? undefined : startTime || undefined,
      endTime: allDay ? undefined : endTime || undefined,
      categoryId: categoryId || null,
      done: initial.done,
      reminderMinutes: reminder === '' ? null : Number(reminder),
      remindedAt: null,
      notes: notes.trim() || undefined,
    };
    const ok = await run(
      async () => {
        if (isNew) await create('events', payload);
        else await update('events', initial.id, payload);
        return true;
      },
      isNew ? 'Evento criado' : 'Evento atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo evento' : 'Editar evento'}>
      <form onSubmit={submit} className="space-y-4">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'task', label: 'Tarefa' },
            { value: 'appointment', label: 'Compromisso' },
          ]}
        />
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Select
            label="Categoria"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            placeholder="Nenhuma"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
        </div>
        <Toggle checked={allDay} onChange={setAllDay} label="Dia inteiro" />
        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <Input label="Início" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            <Input label="Término" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
        )}
        <Select label="Lembrete" value={reminder} onChange={(e) => setReminder(e.target.value)} options={REMINDER_OPTIONS} />
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Criar' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
