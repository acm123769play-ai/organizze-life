import { useMemo, useState, type FormEvent } from 'react';
import { Button, Checkbox, ColorPicker, Input, Modal, Select, Textarea, useAction } from '@/components/ui';
import { create, update } from '@/data/api';
import { PALETTE } from '@/lib/constants';
import { isValidISODate, today } from '@/lib/dates';
import type { StudyPlan, StudySession, Subject, Topic } from '@/types';

export function PlanModal({ initial, onClose }: { initial?: StudyPlan | null; onClose: () => void }) {
  const isNew = !initial?.id;
  const run = useAction();

  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [color, setColor] = useState(initial?.color ?? PALETTE[0]);
  const [dailyMinutes, setDailyMinutes] = useState(String(initial?.dailyTargetMinutes ?? 60));
  const [weeklyMinutes, setWeeklyMinutes] = useState(String(initial?.weeklyTargetMinutes ?? 300));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Digite o nome do curso ou plano.');
    const daily = Number(dailyMinutes);
    const weekly = Number(weeklyMinutes);
    if (Number.isNaN(daily) || daily < 0 || Number.isNaN(weekly) || weekly < 0) {
      return setError('As metas de estudo devem ser 0 ou maiores.');
    }

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      color,
      dailyTargetMinutes: Math.round(daily),
      weeklyTargetMinutes: Math.round(weekly),
      notes: notes.trim() || undefined,
      archived: !!initial?.archived,
    };
    const ok = await run(
      async () => {
        if (isNew) await create('studyPlans', payload);
        else await update('studyPlans', initial!.id, payload);
        return true;
      },
      isNew ? 'Plano de estudos criado' : 'Plano de estudos atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo plano de estudos' : 'Editar plano de estudos'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome do curso / plano" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <Input label="Descrição (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Meta diária (minutos)" type="number" min={0} value={dailyMinutes} onChange={(e) => setDailyMinutes(e.target.value)} />
          <Input label="Meta semanal (minutos)" type="number" min={0} value={weeklyMinutes} onChange={(e) => setWeeklyMinutes(e.target.value)} />
        </div>
        <ColorPicker label="Cor" value={color} onChange={setColor} />
        <Textarea label="Anotações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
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

export function SessionModal({
  plans,
  subjects,
  topics,
  defaultPlanId,
  initial,
  initialMinutes,
  onClose,
}: {
  plans: StudyPlan[];
  subjects: Subject[];
  topics: Topic[];
  defaultPlanId?: string;
  initial?: StudySession | null;
  initialMinutes?: number;
  onClose: () => void;
}) {
  const isNew = !initial?.id;
  const run = useAction();

  const [planId, setPlanId] = useState(initial?.planId ?? defaultPlanId ?? plans[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? '');
  const [topicId, setTopicId] = useState(initial?.topicId ?? '');
  const [date, setDate] = useState(initial?.date ?? today());
  const totalInit = initial?.minutes ?? initialMinutes ?? 60;
  const [hours, setHours] = useState(String(Math.floor(totalInit / 60)));
  const [mins, setMins] = useState(String(totalInit % 60));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [markTopicDone, setMarkTopicDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const planSubjects = useMemo(() => subjects.filter((s) => s.planId === planId), [subjects, planId]);
  const subjectTopics = useMemo(() => topics.filter((t) => t.subjectId === subjectId), [topics, subjectId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!planId) return setError('Selecione um plano de estudos.');
    if (!isValidISODate(date)) return setError('Digite uma data válida.');
    const totalMinutes = (Number(hours) || 0) * 60 + (Number(mins) || 0);
    if (totalMinutes <= 0) return setError('A duração deve ser maior que 0 minutos.');

    const payload = {
      planId,
      subjectId: subjectId || null,
      topicId: topicId || null,
      date,
      minutes: Math.round(totalMinutes),
      notes: notes.trim() || undefined,
    };

    const ok = await run(async () => {
      if (isNew) await create('studySessions', payload);
      else await update('studySessions', initial!.id, payload);
      if (markTopicDone && topicId) await update('topics', topicId, { done: true });
      return true;
    }, isNew ? 'Sessão de estudo registrada' : 'Sessão atualizada');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Registrar sessão de estudo' : 'Editar sessão de estudo'}>
      <form onSubmit={submit} className="space-y-4">
        {!defaultPlanId && (
          <Select
            label="Plano de estudos"
            value={planId}
            onChange={(e) => {
              setPlanId(e.target.value);
              setSubjectId('');
              setTopicId('');
            }}
            options={plans.filter((p) => !p.archived || p.id === planId).map((p) => ({ value: p.id, label: p.name }))}
          />
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Matéria (opcional)"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId('');
            }}
            placeholder="Nenhuma"
            options={planSubjects.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Select
            label="Tópico (opcional)"
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            placeholder="Nenhum"
            disabled={!subjectId || subjectTopics.length === 0}
            options={subjectTopics.map((t) => ({ value: t.id, label: t.title }))}
          />
        </div>
        {topicId && isNew && <Checkbox checked={markTopicDone} onChange={setMarkTopicDone} label="Marcar tópico como concluído" tone="positive" />}
        <div className="grid grid-cols-3 gap-3">
          <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Input label="Horas" type="number" min={0} max={24} value={hours} onChange={(e) => setHours(e.target.value)} />
          <Input label="Minutos" type="number" min={0} max={59} value={mins} onChange={(e) => setMins(e.target.value)} />
        </div>
        <Textarea label="Anotações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Registrar sessão' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
