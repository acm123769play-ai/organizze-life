import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, GraduationCap, Plus } from 'lucide-react';
import { Badge, Button, Card, ColorDot, EmptyState, PageHeader, ProgressBar, Segmented, Spinner, StatCard, Toggle } from '@/components/ui';
import { useFormat, useSettings } from '@/context/settings';
import { useList } from '@/data/api';
import { minutesToLabel, today } from '@/lib/dates';
import { minutesInRange, topicProgress, weekRange } from '@/lib/study';
import { sum } from '@/lib/money';
import { FlashcardsSection, LanguagesSection } from './StudyExtraTabs';
import { PlanModal, SessionModal } from './StudyModals';

type StudyTab = 'plans' | 'flashcards' | 'languages';

export default function StudyPage() {
  const settings = useSettings();
  const { date: fmtDate } = useFormat();
  const plans = useList('studyPlans');
  const subjects = useList('subjects');
  const topics = useList('topics');
  const sessions = useList('studySessions');
  const assessments = useList('assessments');

  const [tab, setTab] = useState<StudyTab>('plans');
  const [showArchived, setShowArchived] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);

  const todayISO = today();
  const week = useMemo(() => weekRange(todayISO, settings.weekStartsOn), [todayISO, settings.weekStartsOn]);

  const activePlans = useMemo(() => (plans ?? []).filter((p) => !p.archived), [plans]);
  const visiblePlans = useMemo(() => (plans ?? []).filter((p) => showArchived || !p.archived), [plans, showArchived]);

  const overall = useMemo(() => {
    if (!sessions) return { todayMin: 0, weekMin: 0, dailyTarget: 0 };
    return {
      todayMin: minutesInRange(sessions, todayISO, todayISO),
      weekMin: minutesInRange(sessions, week.start, week.end),
      dailyTarget: sum(activePlans.map((p) => p.dailyTargetMinutes)),
    };
  }, [sessions, todayISO, week, activePlans]);

  if (!plans || !subjects || !topics || !sessions || !assessments) return <Spinner />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Planner de Estudos"
        subtitle="Gerencie cursos, matérias, cronogramas e prazos"
        actions={
          <div className="flex gap-2">
            {activePlans.length > 0 && (
              <Button variant="secondary" icon={<Clock className="h-4 w-4" />} onClick={() => setSessionOpen(true)}>
                Registrar estudo
              </Button>
            )}
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setPlanOpen(true)}>
              Novo plano
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Estudado hoje"
          value={minutesToLabel(overall.todayMin)}
          hint={overall.dailyTarget > 0 ? `Meta diária: ${minutesToLabel(overall.dailyTarget)}` : undefined}
        />
        <StatCard label="Nesta semana" value={minutesToLabel(overall.weekMin)} />
        <StatCard label="Planos ativos" value={activePlans.length} />
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'plans', label: 'Planos e Matérias' },
          { value: 'flashcards', label: 'Flashcards' },
          { value: 'languages', label: 'Idiomas' },
        ]}
      />

      {tab === 'flashcards' && <FlashcardsSection plans={plans} />}
      {tab === 'languages' && <LanguagesSection />}

      {tab === 'plans' && plans.some((p) => p.archived) && (
        <div className="flex justify-end">
          <Toggle checked={showArchived} onChange={setShowArchived} label="Mostrar arquivados" />
        </div>
      )}

      {tab === 'plans' && (visiblePlans.length === 0 ? (
        <Card>
          <EmptyState
            icon={GraduationCap}
            title="Nenhum plano de estudos ainda"
            message="Crie um plano para um curso, concurso, faculdade ou nova habilidade."
            action={<Button onClick={() => setPlanOpen(true)}>Criar plano de estudos</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visiblePlans.map((p) => {
            const pSessions = sessions.filter((s) => s.planId === p.id);
            const pTopics = topics.filter((t) => t.planId === p.id);
            const pAssessments = assessments
              .filter((a) => a.planId === p.id && !a.done)
              .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
            const weekMin = minutesInRange(pSessions, week.start, week.end);
            const weekPct = p.weeklyTargetMinutes > 0 ? Math.min(100, Math.round((weekMin / p.weeklyTargetMinutes) * 100)) : 0;
            const tp = topicProgress(pTopics);
            const nextDue = pAssessments[0];

            return (
              <Link key={p.id} to={`/study/${p.id}`} className="block focus-ring rounded-2xl">
                <Card className={`h-full space-y-3 transition-shadow hover:shadow-pop ${p.archived ? 'opacity-60' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ColorDot color={p.color} />
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-slate-900">{p.name}</h3>
                        {p.description && <p className="truncate text-xs text-slate-500">{p.description}</p>}
                      </div>
                    </div>
                    {p.archived && <Badge>Arquivado</Badge>}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Meta semanal</span>
                      <span className="font-medium text-slate-800">
                        {minutesToLabel(weekMin)} / {minutesToLabel(p.weeklyTargetMinutes)}
                      </span>
                    </div>
                    <ProgressBar value={weekPct} tone={weekPct >= 100 ? 'positive' : 'brand'} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Tópicos: {tp.done}/{tp.total} ({tp.pct}%)
                    </span>
                    {nextDue && (
                      <span className={nextDue.dueDate < todayISO ? 'font-medium text-negative' : ''}>
                        Próximo: {nextDue.title} ({fmtDate(nextDue.dueDate)})
                      </span>
                    )}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      ))}

      {planOpen && <PlanModal onClose={() => setPlanOpen(false)} />}
      {sessionOpen && (
        <SessionModal
          plans={plans}
          subjects={subjects}
          topics={topics}
          onClose={() => setSessionOpen(false)}
        />
      )}
    </div>
  );
}
