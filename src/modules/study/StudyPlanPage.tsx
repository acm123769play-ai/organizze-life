import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Archive, ArrowDown, ArrowUp, ChevronDown, ChevronRight, Clock, Edit2, GraduationCap, Play, Plus, Square, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ColorDot,
  ColorPicker,
  EmptyState,
  IconButton,
  Input,
  Modal,
  PageHeader,
  SectionTitle,
  Segmented,
  Select,
  Spinner,
  StatCard,
  Textarea,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, removeMany, transaction, update, useItem, useList } from '@/data/api';
import { useFormat, useSettings } from '@/context/settings';
import { ASSESSMENT_TYPES, PALETTE } from '@/lib/constants';
import { isValidISODate, minutesToLabel, today } from '@/lib/dates';
import { minutesInRange, topicProgress, weekRange, weeklyHistory } from '@/lib/study';
import type { Assessment, AssessmentType, StudySchedule, StudySession, Subject, Topic } from '@/types';
import { PlanModal, SessionModal } from './StudyModals';

type Tab = 'overview' | 'subjects' | 'schedule' | 'deadlines' | 'sessions' | 'notes';
const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const TIMER_KEY = 'organizze.studyTimer';

export default function StudyPlanPage() {
  const { planId } = useParams();
  const navigate = useNavigate();
  const settings = useSettings();
  const { date: fmtDate } = useFormat();
  const confirm = useConfirm();
  const run = useAction();

  const plan = useItem('studyPlans', planId);
  const allPlans = useList('studyPlans');
  const allSubjects = useList('subjects');
  const allTopics = useList('topics');
  const allSessions = useList('studySessions');
  const allSchedules = useList('studySchedules');
  const allAssessments = useList('assessments');

  const [tab, setTab] = useState<Tab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [timerMinutes, setTimerMinutes] = useState<number | undefined>(undefined);

  const subjects = useMemo(() => (allSubjects ?? []).filter((s) => s.planId === planId), [allSubjects, planId]);
  const topics = useMemo(() => (allTopics ?? []).filter((t) => t.planId === planId), [allTopics, planId]);
  const sessions = useMemo(
    () => (allSessions ?? []).filter((s) => s.planId === planId).sort((a, b) => b.date.localeCompare(a.date)),
    [allSessions, planId],
  );
  const schedules = useMemo(() => (allSchedules ?? []).filter((s) => s.planId === planId), [allSchedules, planId]);
  const assessments = useMemo(
    () => (allAssessments ?? []).filter((a) => a.planId === planId).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [allAssessments, planId],
  );

  if (
    plan === undefined ||
    !allPlans ||
    !allSubjects ||
    !allTopics ||
    !allSessions ||
    !allSchedules ||
    !allAssessments
  ) {
    return <Spinner />;
  }

  if (!plan) {
    return (
      <Card>
        <EmptyState
          icon={GraduationCap}
          title="Plano de estudos não encontrado"
          action={<Button onClick={() => navigate('/study')}>Voltar aos planos</Button>}
        />
      </Card>
    );
  }

  const todayISO = today();
  const week = weekRange(todayISO, settings.weekStartsOn);
  const todayMin = minutesInRange(sessions, todayISO, todayISO);
  const weekMin = minutesInRange(sessions, week.start, week.end);
  const tp = topicProgress(topics);
  const history = weeklyHistory(sessions, 8, settings.weekStartsOn, todayISO);

  const handleDeletePlan = async () => {
    const ok = await confirm({
      title: `Excluir "${plan.name}"?`,
      message: 'Todas as matérias, tópicos, cronogramas, prazos e sessões deste plano serão excluídos.',
    });
    if (!ok) return;
    await run(async () => {
      await transaction(['studyPlans', 'subjects', 'topics', 'studySessions', 'studySchedules', 'assessments'], async () => {
        await removeMany('subjects', subjects.map((x) => x.id));
        await removeMany('topics', topics.map((x) => x.id));
        await removeMany('studySessions', sessions.map((x) => x.id));
        await removeMany('studySchedules', schedules.map((x) => x.id));
        await removeMany('assessments', assessments.map((x) => x.id));
        await remove('studyPlans', plan.id);
      });
      navigate('/study', { replace: true });
    }, 'Plano de estudos excluído');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={plan.name}
        subtitle={plan.description}
        back="/study"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingSession(null);
                setTimerMinutes(undefined);
                setSessionOpen(true);
              }}
            >
              Registrar estudo
            </Button>
            <Button variant="secondary" icon={<Edit2 className="h-4 w-4" />} onClick={() => setEditOpen(true)}>
              Editar
            </Button>
            <IconButton
              label={plan.archived ? 'Desarquivar' : 'Arquivar'}
              onClick={() => void run(() => update('studyPlans', plan.id, { archived: !plan.archived }), plan.archived ? 'Plano desarquivado' : 'Plano arquivado')}
            >
              <Archive className="h-4 w-4" />
            </IconButton>
            <IconButton label="Excluir plano" tone="danger" onClick={() => void handleDeletePlan()}>
              <Trash2 className="h-4 w-4" />
            </IconButton>
          </div>
        }
      />

      <div className="overflow-x-auto pb-1">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Visão geral' },
            { value: 'subjects', label: 'Matérias' },
            { value: 'schedule', label: 'Cronograma' },
            { value: 'deadlines', label: 'Prazos' },
            { value: 'sessions', label: 'Sessões' },
            { value: 'notes', label: 'Anotações' },
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard
              label="Hoje"
              value={minutesToLabel(todayMin)}
              hint={`Meta: ${minutesToLabel(plan.dailyTargetMinutes)}`}
            />
            <StatCard
              label="Nesta semana"
              value={minutesToLabel(weekMin)}
              hint={`Meta: ${minutesToLabel(plan.weeklyTargetMinutes)}`}
            />
            <StatCard label="Tópicos concluídos" value={`${tp.done} / ${tp.total}`} hint={`${tp.pct}%`} />
          </div>

          <Card>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Horas estudadas (últimas 8 semanas)</h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={36} unit="h" />
                  <Tooltip formatter={(v: number) => `${v}h`} />
                  <Bar dataKey="hours" name="Horas" fill={plan.color} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Próximas provas e prazos</h3>
            {assessments.filter((a) => !a.done).length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum prazo pendente.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {assessments
                  .filter((a) => !a.done)
                  .slice(0, 5)
                  .map((a) => (
                    <div key={a.id} className="flex items-center justify-between py-2 first:pt-0 last:pb-0 text-sm">
                      <span className="font-medium text-slate-800">{a.title}</span>
                      <span className={a.dueDate < todayISO ? 'font-medium text-negative' : 'text-slate-500'}>
                        {fmtDate(a.dueDate)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'subjects' && <SubjectsTab planId={plan.id} subjects={subjects} topics={topics} sessions={sessions} />}

      {tab === 'schedule' && (
        <ScheduleTab
          planId={plan.id}
          subjects={subjects}
          schedules={schedules}
          weekStartsOn={settings.weekStartsOn}
          weeklyTarget={plan.weeklyTargetMinutes}
        />
      )}

      {tab === 'deadlines' && <DeadlinesTab planId={plan.id} subjects={subjects} assessments={assessments} />}

      {tab === 'sessions' && (
        <SessionsTab
          sessions={sessions}
          subjects={subjects}
          topics={topics}
          onLogFromTimer={(mins) => {
            setEditingSession(null);
            setTimerMinutes(mins);
            setSessionOpen(true);
          }}
          onEdit={(s) => {
            setEditingSession(s);
            setTimerMinutes(undefined);
            setSessionOpen(true);
          }}
        />
      )}

      {tab === 'notes' && <NotesTab planId={plan.id} initialNotes={plan.notes ?? ''} />}

      {editOpen && <PlanModal initial={plan} onClose={() => setEditOpen(false)} />}
      {sessionOpen && (
        <SessionModal
          plans={allPlans}
          subjects={allSubjects}
          topics={allTopics}
          defaultPlanId={plan.id}
          initial={editingSession}
          initialMinutes={timerMinutes}
          onClose={() => {
            setSessionOpen(false);
            setEditingSession(null);
            setTimerMinutes(undefined);
          }}
        />
      )}
    </div>
  );
}

function SubjectsTab({
  planId,
  subjects,
  topics,
  sessions,
}: {
  planId: string;
  subjects: Subject[];
  topics: Topic[];
  sessions: StudySession[];
}) {
  const run = useAction();
  const confirm = useConfirm();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [subModal, setSubModal] = useState<Subject | null>(null);
  const [newTopicText, setNewTopicText] = useState<Record<string, string>>({});

  const addTopic = async (subjectId: string) => {
    const title = (newTopicText[subjectId] ?? '').trim();
    if (!title) return;
    const order = topics.filter((t) => t.subjectId === subjectId).length;
    await run(() => create('topics', { planId, subjectId, title, done: false, order }));
    setNewTopicText((m) => ({ ...m, [subjectId]: '' }));
  };

  const deleteSubject = async (s: Subject) => {
    const ok = await confirm({ title: `Excluir matéria "${s.name}"?`, message: 'Os tópicos dela também serão removidos.' });
    if (!ok) return;
    const subTopics = topics.filter((t) => t.subjectId === s.id).map((t) => t.id);
    await run(async () => {
      await removeMany('topics', subTopics);
      await remove('subjects', s.id);
    }, 'Matéria excluída');
  };

  const moveTopic = async (list: Topic[], idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const a = list[idx];
    const b = list[target];
    await Promise.all([update('topics', a.id, { order: b.order }), update('topics', b.id, { order: a.order })]);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() =>
            setSubModal({ id: '', userId: '', createdAt: '', updatedAt: '', planId, name: '', color: PALETTE[0], notes: '' })
          }
        >
          Nova matéria
        </Button>
      </div>

      {subjects.length === 0 ? (
        <Card>
          <EmptyState title="Nenhuma matéria ainda" message="Adicione matérias e divida o conteúdo em tópicos." />
        </Card>
      ) : (
        <div className="space-y-3">
          {subjects.map((s) => {
            const subTopics = topics.filter((t) => t.subjectId === s.id).sort((a, b) => a.order - b.order);
            const tp = topicProgress(subTopics);
            const mins = sessions.filter((x) => x.subjectId === s.id).reduce((a, b) => a + b.minutes, 0);
            const isOpen = expanded[s.id] ?? true;

            return (
              <Card key={s.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpanded((e) => ({ ...e, [s.id]: !isOpen }))}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                    <ColorDot color={s.color} />
                    <span className="truncate font-semibold text-slate-900">{s.name}</span>
                    <span className="text-xs text-slate-400">
                      {tp.done}/{tp.total} tópicos · {minutesToLabel(mins)}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5">
                    <IconButton label="Editar matéria" size="sm" onClick={() => setSubModal(s)}>
                      <Edit2 className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Excluir matéria" size="sm" tone="danger" onClick={() => void deleteSubject(s)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>

                {isOpen && (
                  <div className="space-y-2 pl-6">
                    {s.notes && <p className="text-xs text-slate-500">{s.notes}</p>}
                    <div className="flex gap-2">
                      <input
                        value={newTopicText[s.id] ?? ''}
                        onChange={(e) => setNewTopicText((m) => ({ ...m, [s.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void addTopic(s.id);
                          }
                        }}
                        placeholder="Adicionar tópico..."
                        className="h-9 flex-1 rounded-xl border border-slate-200 px-3 text-sm focus:border-brand-500 focus:outline-none"
                      />
                      <Button size="sm" variant="secondary" onClick={() => void addTopic(s.id)}>
                        Adicionar
                      </Button>
                    </div>
                    {subTopics.length > 0 && (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50 px-3">
                        {subTopics.map((t, idx) => (
                          <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                            <Checkbox
                              checked={t.done}
                              tone="positive"
                              size="sm"
                              label={<span className={t.done ? 'line-through text-slate-400' : 'text-slate-700'}>{t.title}</span>}
                              onChange={(done) => void run(() => update('topics', t.id, { done }))}
                            />
                            <div className="flex items-center gap-0.5">
                              <IconButton label="Subir" size="sm" disabled={idx === 0} onClick={() => void moveTopic(subTopics, idx, -1)}>
                                <ArrowUp className="h-3.5 w-3.5" />
                              </IconButton>
                              <IconButton label="Descer" size="sm" disabled={idx === subTopics.length - 1} onClick={() => void moveTopic(subTopics, idx, 1)}>
                                <ArrowDown className="h-3.5 w-3.5" />
                              </IconButton>
                              <IconButton label="Excluir tópico" size="sm" tone="danger" onClick={() => void run(() => remove('topics', t.id))}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </IconButton>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {subModal && <SubjectModal initial={subModal} onClose={() => setSubModal(null)} />}
    </div>
  );
}

function SubjectModal({ initial, onClose }: { initial: Subject; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();
  const [name, setName] = useState(initial.name);
  const [color, setColor] = useState(initial.color);
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Digite o nome da matéria.');
    const payload = { planId: initial.planId, name: name.trim(), color, notes: notes.trim() || undefined };
    const ok = await run(
      async () => {
        if (isNew) await create('subjects', payload);
        else await update('subjects', initial.id, payload);
        return true;
      },
      isNew ? 'Matéria criada' : 'Matéria atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova matéria' : 'Editar matéria'} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome da matéria" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <ColorPicker label="Cor" value={color} onChange={setColor} />
        <Textarea label="Anotações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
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

function ScheduleTab({
  planId,
  subjects,
  schedules,
  weekStartsOn,
  weeklyTarget,
}: {
  planId: string;
  subjects: Subject[];
  schedules: StudySchedule[];
  weekStartsOn: 0 | 1;
  weeklyTarget: number;
}) {
  const run = useAction();
  const [open, setOpen] = useState(false);
  const [weekday, setWeekday] = useState(String(weekStartsOn));
  const [subjectId, setSubjectId] = useState('');
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('20:00');
  const [error, setError] = useState<string | null>(null);

  const subMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const dayOrder = weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];

  const totalPlanned = useMemo(() => {
    return schedules.reduce((acc, s) => {
      const [sh, sm] = s.startTime.split(':').map(Number);
      const [eh, em] = s.endTime.split(':').map(Number);
      return acc + Math.max(0, eh * 60 + em - (sh * 60 + sm));
    }, 0);
  }, [schedules]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (endTime <= startTime) return setError('O horário final deve ser após o inicial.');
    const ok = await run(
      () =>
        create('studySchedules', {
          planId,
          subjectId: subjectId || null,
          weekday: Number(weekday),
          startTime,
          endTime,
        }),
      'Horário adicionado',
    );
    if (ok !== undefined) {
      setOpen(false);
      setError(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">
          Planejado: <span className="font-semibold text-slate-800">{minutesToLabel(totalPlanned)}</span> / semana (meta:{' '}
          {minutesToLabel(weeklyTarget)})
        </p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
          Adicionar horário
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {dayOrder.map((wd) => {
          const dayBlocks = schedules.filter((s) => s.weekday === wd).sort((a, b) => a.startTime.localeCompare(b.startTime));
          return (
            <Card key={wd}>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">{WEEKDAYS[wd]}</h3>
              {dayBlocks.length === 0 ? (
                <p className="text-xs text-slate-400">Sem horários definidos</p>
              ) : (
                <div className="space-y-1.5">
                  {dayBlocks.map((b) => {
                    const sub = b.subjectId ? subMap.get(b.subjectId) : undefined;
                    return (
                      <div key={b.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <div className="flex items-center gap-2">
                          <ColorDot color={sub?.color} />
                          <span className="font-medium tabular text-slate-700">
                            {b.startTime}–{b.endTime}
                          </span>
                          <span className="text-slate-600">{sub?.name ?? 'Estudo geral'}</span>
                        </div>
                        <IconButton label="Remover" size="sm" tone="danger" onClick={() => void run(() => remove('studySchedules', b.id))}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconButton>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Adicionar bloco de estudo" size="sm">
        <form onSubmit={submit} className="space-y-4">
          <Select
            label="Dia da semana"
            value={weekday}
            onChange={(e) => setWeekday(e.target.value)}
            options={dayOrder.map((d) => ({ value: String(d), label: WEEKDAYS[d] }))}
          />
          <Select
            label="Matéria (opcional)"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            placeholder="Estudo geral"
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Início" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            <Input label="Término" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
          {error && <p className="text-xs text-negative">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Adicionar</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function DeadlinesTab({
  planId,
  subjects,
  assessments,
}: {
  planId: string;
  subjects: Subject[];
  assessments: Assessment[];
}) {
  const { date: fmtDate } = useFormat();
  const run = useAction();
  const [filter, setFilter] = useState<'pending' | 'done'>('pending');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assessment | null>(null);

  const subMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const todayISO = today();
  const filtered = assessments.filter((a) => (filter === 'done' ? a.done : !a.done));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'pending', label: 'Pendentes' },
            { value: 'done', label: 'Concluídos' },
          ]}
        />
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setEditing({
              id: '',
              userId: '',
              createdAt: '',
              updatedAt: '',
              planId,
              subjectId: null,
              type: 'exam',
              title: '',
              dueDate: todayISO,
              done: false,
            });
            setModalOpen(true);
          }}
        >
          Novo prazo
        </Button>
      </div>

      <Card>
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            {filter === 'pending' ? 'Nenhuma prova ou entrega pendente.' : 'Nenhum item concluído.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((a) => {
              const sub = a.subjectId ? subMap.get(a.subjectId) : undefined;
              const overdue = !a.done && a.dueDate < todayISO;
              return (
                <div key={a.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <Checkbox checked={a.done} tone="positive" onChange={(done) => void run(() => update('assessments', a.id, { done }))} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={clsx('truncate text-sm font-medium', a.done ? 'line-through text-slate-400' : 'text-slate-900')}>
                          {a.title}
                        </span>
                        <Badge>{ASSESSMENT_TYPES.find((t) => t.value === a.type)?.label}</Badge>
                        {overdue && <Badge tone="negative">Atrasado</Badge>}
                      </div>
                      <p className="text-xs text-slate-400">
                        {fmtDate(a.dueDate)}
                        {a.dueTime ? ` · ${a.dueTime}` : ''}
                        {sub ? ` · ${sub.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <IconButton
                      label="Editar"
                      size="sm"
                      onClick={() => {
                        setEditing(a);
                        setModalOpen(true);
                      }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void run(() => remove('assessments', a.id), 'Removido')}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {modalOpen && editing && (
        <AssessmentModal
          initial={editing}
          subjects={subjects}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function AssessmentModal({
  initial,
  subjects,
  onClose,
}: {
  initial: Assessment;
  subjects: Subject[];
  onClose: () => void;
}) {
  const isNew = !initial.id;
  const run = useAction();
  const [title, setTitle] = useState(initial.title);
  const [type, setType] = useState<AssessmentType>(initial.type);
  const [subjectId, setSubjectId] = useState(initial.subjectId ?? '');
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [dueTime, setDueTime] = useState(initial.dueTime ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite um título.');
    if (!isValidISODate(dueDate)) return setError('Digite uma data válida.');
    const payload = {
      planId: initial.planId,
      subjectId: subjectId || null,
      type,
      title: title.trim(),
      dueDate,
      dueTime: dueTime || undefined,
      done: initial.done,
      notes: notes.trim() || undefined,
    };
    const ok = await run(
      async () => {
        if (isNew) await create('assessments', payload);
        else await update('assessments', initial.id, payload);
        return true;
      },
      isNew ? 'Prazo adicionado' : 'Prazo atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo prazo / prova' : 'Editar prazo'} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Tipo" value={type} onChange={(e) => setType(e.target.value as AssessmentType)} options={ASSESSMENT_TYPES} />
          <Select
            label="Matéria"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            placeholder="Nenhuma"
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Data" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <Input label="Horário (opcional)" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
        </div>
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Adicionar' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function SessionsTab({
  sessions,
  subjects,
  topics,
  onLogFromTimer,
  onEdit,
}: {
  sessions: StudySession[];
  subjects: Subject[];
  topics: Topic[];
  onLogFromTimer: (minutes: number) => void;
  onEdit: (s: StudySession) => void;
}) {
  const { date: fmtDate } = useFormat();
  const run = useAction();
  const confirm = useConfirm();
  const subMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const topMap = useMemo(() => new Map(topics.map((t) => [t.id, t.title])), [topics]);

  const [startedAt, setStartedAt] = useState<number | null>(() => {
    const raw = localStorage.getItem(TIMER_KEY);
    return raw ? Number(raw) : null;
  });
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!startedAt) {
      setElapsedSec(0);
      return;
    }
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  const startTimer = () => {
    const now = Date.now();
    localStorage.setItem(TIMER_KEY, String(now));
    setStartedAt(now);
  };

  const stopTimer = () => {
    localStorage.removeItem(TIMER_KEY);
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    setStartedAt(null);
    onLogFromTimer(mins);
  };

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  };

  const handleDelete = async (s: StudySession) => {
    const ok = await confirm({ title: 'Excluir sessão de estudo?' });
    if (!ok) return;
    await run(() => remove('studySessions', s.id), 'Sessão excluída');
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Cronômetro de estudo</p>
          <p className="mt-0.5 text-2xl font-semibold tabular text-slate-900">{formatTimer(elapsedSec)}</p>
        </div>
        {startedAt ? (
          <Button variant="danger" icon={<Square className="h-4 w-4" />} onClick={stopTimer}>
            Parar e registrar
          </Button>
        ) : (
          <Button variant="secondary" icon={<Play className="h-4 w-4" />} onClick={startTimer}>
            Iniciar cronômetro
          </Button>
        )}
      </Card>

      <SectionTitle>Histórico</SectionTitle>
      <Card>
        {sessions.length === 0 ? (
          <EmptyState icon={Clock} title="Nenhuma sessão registrada" message="Registre suas sessões concluídas para acompanhar sua evolução." />
        ) : (
          <div className="divide-y divide-slate-100">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {minutesToLabel(s.minutes)}
                    {s.subjectId && subMap.get(s.subjectId) ? ` · ${subMap.get(s.subjectId)}` : ''}
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {fmtDate(s.date)}
                    {s.topicId && topMap.get(s.topicId) ? ` · ${topMap.get(s.topicId)}` : ''}
                    {s.notes ? ` · ${s.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-0.5">
                  <IconButton label="Editar" size="sm" onClick={() => onEdit(s)}>
                    <Edit2 className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(s)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function NotesTab({ planId, initialNotes }: { planId: string; initialNotes: string }) {
  const run = useAction();
  const [notes, setNotes] = useState(initialNotes);

  return (
    <Card className="space-y-3">
      <Textarea
        label="Anotações do plano"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={8}
        placeholder="Guarde resumos, links e anotações de estudo aqui..."
      />
      <div className="flex justify-end">
        <Button onClick={() => void run(() => update('studyPlans', planId, { notes }), 'Anotações salvas')}>Salvar anotações</Button>
      </div>
    </Card>
  );
}
