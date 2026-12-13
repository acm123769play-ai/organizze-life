import { useMemo, useState, type FormEvent } from 'react';
import { BookOpen, CheckCircle2, Languages, Plus, RotateCw, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  Modal,
  Select,
  Textarea,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, update, useList } from '@/data/api';
import { addDaysISO, today } from '@/lib/dates';
import type { Flashcard, LanguageEntry, StudyPlan } from '@/types';

export function FlashcardsSection({ plans }: { plans: StudyPlan[] }) {
  const run = useAction();
  const confirm = useConfirm();
  const flashcards = useList('flashcards');

  const [modalOpen, setModalOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const todayIso = today();
  const dueCards = useMemo(
    () => (flashcards ?? []).filter((f) => f.nextReviewDate <= todayIso),
    [flashcards, todayIso],
  );

  if (!flashcards) return null;

  const currentCard = dueCards[0];

  const answerCard = async (card: Flashcard, quality: 'hard' | 'medium' | 'easy') => {
    const nextInterval =
      quality === 'hard' ? 1 : quality === 'medium' ? Math.max(2, card.intervalDays * 2) : Math.max(4, card.intervalDays * 3);
    const nextDate = addDaysISO(todayIso, nextInterval);

    await run(async () => {
      await update('flashcards', card.id, {
        difficulty: quality,
        intervalDays: nextInterval,
        nextReviewDate: nextDate,
        reviewsCount: (card.reviewsCount ?? 0) + 1,
        correctCount: quality === 'hard' ? card.correctCount ?? 0 : (card.correctCount ?? 0) + 1,
      });
      setFlipped(false);
      return true;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {dueCards.length} cartão(ões) para revisar hoje · {flashcards.length} no total.
        </p>
        <div className="flex gap-2">
          {dueCards.length > 0 && (
            <Button variant="secondary" icon={<RotateCw className="h-4 w-4" />} onClick={() => setReviewing((r) => !r)}>
              {reviewing ? 'Sair da revisão' : `Revisar agora (${dueCards.length})`}
            </Button>
          )}
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
            Novo flashcard
          </Button>
        </div>
      </div>

      {reviewing && currentCard ? (
        <Card className="mx-auto max-w-xl space-y-5 text-center">
          <Badge tone="brand">Frente / Pergunta</Badge>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">{currentCard.front}</p>
          {flipped ? (
            <div className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Badge tone="positive">Verso / Resposta</Badge>
              <p className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">{currentCard.back}</p>
              <div className="flex justify-center gap-2">
                <Button variant="danger" size="sm" onClick={() => void answerCard(currentCard, 'hard')}>
                  Errei (1d)
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void answerCard(currentCard, 'medium')}>
                  Bom ({Math.max(2, currentCard.intervalDays * 2)}d)
                </Button>
                <Button variant="success" size="sm" onClick={() => void answerCard(currentCard, 'easy')}>
                  Fácil ({Math.max(4, currentCard.intervalDays * 3)}d)
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => setFlipped(true)}>Mostrar resposta</Button>
          )}
        </Card>
      ) : flashcards.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="Nenhum flashcard criado"
            message="Crie cartões de pergunta e resposta com repetição espaçada para fixar seus estudos."
            action={<Button onClick={() => setModalOpen(true)}>Criar primeiro flashcard</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {flashcards.map((f) => (
            <Card key={f.id} className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-slate-900 dark:text-slate-50">{f.front}</p>
                <IconButton
                  label="Excluir flashcard"
                  size="sm"
                  tone="danger"
                  onClick={async () => {
                    const ok = await confirm({ title: 'Excluir flashcard?' });
                    if (ok) await run(() => remove('flashcards', f.id), 'Flashcard excluído');
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{f.back}</p>
              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <span>Próxima revisão: {f.nextReviewDate}</span>
                <span>Revisões: {f.reviewsCount}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && <FlashcardModal plans={plans} onClose={() => setModalOpen(false)} />}
    </div>
  );
}

function FlashcardModal({ plans, onClose }: { plans: StudyPlan[]; onClose: () => void }) {
  const run = useAction();
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!planId) return setError('Crie ou selecione um plano de estudos primeiro.');
    if (!front.trim() || !back.trim()) return setError('Preencha frente e verso.');
    const ok = await run(async () => {
      await create('flashcards', {
        planId,
        front: front.trim(),
        back: back.trim(),
        difficulty: 'medium',
        intervalDays: 1,
        nextReviewDate: today(),
        reviewsCount: 0,
        correctCount: 0,
      });
      return true;
    }, 'Flashcard criado');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Novo flashcard">
      <form onSubmit={submit} className="space-y-4">
        <Select
          label="Plano de estudos"
          value={planId}
          onChange={(e) => setPlanId(e.target.value)}
          options={plans.map((p) => ({ value: p.id, label: p.name }))}
        />
        <Input label="Frente (Pergunta)" value={front} onChange={(e) => setFront(e.target.value)} autoFocus />
        <Textarea label="Verso (Resposta)" value={back} onChange={(e) => setBack(e.target.value)} rows={3} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}

export function LanguagesSection() {
  const run = useAction();
  const confirm = useConfirm();
  const entries = useList('languageEntries');
  const [modalOpen, setModalOpen] = useState(false);

  if (!entries) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {entries.filter((e) => e.mastered).length}/{entries.length} termo(s) dominado(s).
        </p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
          Novo termo / nota
        </Button>
      </div>

      {entries.length === 0 ? (
        <Card>
          <EmptyState
            icon={Languages}
            title="Nenhum registro de idioma"
            message="Cadastre vocabulário, expressões e notas de gramática para praticar diariamente."
            action={<Button onClick={() => setModalOpen(true)}>Adicionar primeiro termo</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {entries.map((item) => (
            <Card key={item.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="brand">{item.language}</Badge>
                  <Badge>{item.kind === 'vocabulary' ? 'Vocabulário' : item.kind === 'grammar' ? 'Gramática' : 'Frase'}</Badge>
                  {item.mastered && <Badge tone="positive">Dominado</Badge>}
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{item.term}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{item.translation}</p>
                {item.example && <p className="text-xs italic text-slate-400">"{item.example}"</p>}
              </div>
              <div className="flex items-center gap-1">
                <IconButton
                  label={item.mastered ? 'Desmarcar' : 'Marcar como dominado'}
                  size="sm"
                  onClick={() => void run(() => update('languageEntries', item.id, { mastered: !item.mastered }))}
                >
                  <CheckCircle2 className={`h-4 w-4 ${item.mastered ? 'text-positive' : 'text-slate-300'}`} />
                </IconButton>
                <IconButton
                  label="Excluir"
                  size="sm"
                  tone="danger"
                  onClick={async () => {
                    const ok = await confirm({ title: `Excluir "${item.term}"?` });
                    if (ok) await run(() => remove('languageEntries', item.id), 'Registro excluído');
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && <LanguageModal onClose={() => setModalOpen(false)} />}
    </div>
  );
}

function LanguageModal({ onClose }: { onClose: () => void }) {
  const run = useAction();
  const [language, setLanguage] = useState('Inglês');
  const [kind, setKind] = useState<LanguageEntry['kind']>('vocabulary');
  const [term, setTerm] = useState('');
  const [translation, setTranslation] = useState('');
  const [example, setExample] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!term.trim() || !translation.trim()) return setError('Informe o termo e a tradução/explicação.');
    const ok = await run(async () => {
      await create('languageEntries', {
        language: language.trim() || 'Inglês',
        kind,
        term: term.trim(),
        translation: translation.trim(),
        example: example.trim() || undefined,
        mastered: false,
      });
      return true;
    }, 'Termo adicionado');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Novo registro de idioma">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Idioma" value={language} onChange={(e) => setLanguage(e.target.value)} />
          <Select
            label="Tipo"
            value={kind}
            onChange={(e) => setKind(e.target.value as LanguageEntry['kind'])}
            options={[
              { value: 'vocabulary', label: 'Vocabulário' },
              { value: 'phrase', label: 'Frase / Expressão' },
              { value: 'grammar', label: 'Gramática' },
            ]}
          />
        </div>
        <Input label="Termo / Expressão" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus />
        <Input label="Tradução / Significado" value={translation} onChange={(e) => setTranslation(e.target.value)} />
        <Input label="Exemplo de uso (opcional)" value={example} onChange={(e) => setExample(e.target.value)} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}
