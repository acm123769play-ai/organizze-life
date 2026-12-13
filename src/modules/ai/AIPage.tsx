import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bot, Check, Mic, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Badge, Button, Card, Input, PageHeader, Spinner, Toggle, useAction, useToast } from '@/components/ui';
import { create, useList } from '@/data/api';
import { saveSettings, useFormat, useSettings } from '@/context/settings';
import { addDaysISO, currentMonthKey, today } from '@/lib/dates';
import { computeDebt } from '@/lib/debts';
import { availableBalance, computeBudgetUsage, monthSummary } from '@/lib/finance';
import { sum } from '@/lib/money';
import type { AIPermissions } from '@/types';

interface PendingAction {
  kind: 'create_transaction' | 'create_task';
  label: string;
  summary: string;
  payload: Record<string, unknown>;
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  pendingAction?: PendingAction;
  executed?: boolean;
}

const DEFAULT_PERMS: AIPermissions = {
  finance: true,
  tasks: true,
  study: true,
  goals: true,
  habits: true,
  notes: true,
};

const QUICK_PROMPTS = [
  'Quanto dinheiro ainda tenho este mês?',
  'Mostrar minhas contas a vencer',
  'Organizar minhas prioridades de hoje',
  'Registrar despesa de R$ 85 com mercado',
  'Criar tarefa Revisar metas amanhã',
  'Resumo dos meus estudos e metas',
];

function parseMoneyBr(text: string): number | null {
  const m = text.match(/R?\$?\s*(\d+(?:[.,]\d{1,2})?)/i);
  if (!m) return null;
  const num = Number(m[1].replace(',', '.'));
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : null;
}

export default function AIPage() {
  const [params] = useSearchParams();
  const { money, date: fmtDate } = useFormat();
  const settings = useSettings();
  const run = useAction();
  const toast = useToast();

  const accounts = useList('accounts');
  const transactions = useList('transactions');
  const transfers = useList('financialTransfers');
  const budgets = useList('budgets');
  const debts = useList('debts');
  const debtPayments = useList('debtPayments');
  const tasks = useList('tasks');
  const goals = useList('goals');
  const habits = useList('habits');
  const studySessions = useList('studySessions');

  const perms: AIPermissions = { ...DEFAULT_PERMS, ...(settings.aiPermissions ?? {}) };

  const [input, setInput] = useState(params.get('prompt') ?? '');
  const [showPerms, setShowPerms] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Olá! Sou seu Assistente Pessoal do Organizze Life. Analiso seus dados reais (respeitando suas permissões) e posso registrar despesas, receitas ou tarefas mediante sua confirmação.',
    },
  ]);

  useEffect(() => {
    const p = params.get('prompt');
    if (p) setInput(p);
  }, [params]);

  const todayIso = today();
  const monthKeyNow = currentMonthKey();

  const contextData = useMemo(() => {
    if (!accounts || !transactions || !debts || !debtPayments || !budgets) return null;
    const bal = availableBalance(accounts, transactions, todayIso, transfers ?? []);
    const ms = monthSummary(transactions, monthKeyNow);
    const budgetUsages = computeBudgetUsage(budgets, transactions, monthKeyNow);
    const remainingBudget = sum(budgetUsages.map((u) => u.remaining));
    const openDebts = sum(debts.map((d) => computeDebt(d, debtPayments, todayIso).outstanding));
    const upcomingBills = transactions
      .filter((t) => t.type === 'expense' && !t.paid && t.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);
    return { bal, ms, remainingBudget, hasBudgets: budgetUsages.length > 0, openDebts, upcomingBills };
  }, [accounts, transactions, transfers, budgets, debts, debtPayments, todayIso, monthKeyNow]);

  if (!contextData || !tasks || !goals || !habits || !studySessions) return <Spinner />;

  const togglePerm = (k: keyof AIPermissions) => {
    void saveSettings({
      aiPermissions: { ...perms, [k]: !perms[k] },
    });
  };

  const interpret = (raw: string): ChatEntry => {
    const lower = raw.toLowerCase();

    // 1. Criar despesa / receita
    if (/(registrar|lançar|lancar|adicionar|nova)\s+(despesa|gasto|receita|ganho)/i.test(lower)) {
      if (!perms.finance) {
        return {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: 'A permissão de Finanças está desativada para a IA. Ative em "Permissões" acima para registrar lançamentos.',
        };
      }
      const isIncome = /(receita|ganho)/i.test(lower);
      const cents = parseMoneyBr(raw);
      if (!cents) {
        return {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: 'Não identifiquei o valor. Exemplo: "Registrar despesa de R$ 85 com mercado".',
        };
      }
      const descMatch = raw.match(/(?:com|de|em|para)\s+([a-zA-ZÀ-ÿ0-9\s]+)$/i);
      const description = descMatch?.[1]?.trim() || (isIncome ? 'Receita via IA' : 'Despesa via IA');
      return {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: `Preparei o lançamento de ${isIncome ? 'receita' : 'despesa'} abaixo. Confirme para gravar no banco:`,
        pendingAction: {
          kind: 'create_transaction',
          label: `${isIncome ? 'Receita' : 'Despesa'}: ${description}`,
          summary: `${money(cents)} em ${fmtDate(todayIso)}`,
          payload: {
            type: isIncome ? 'income' : 'expense',
            description,
            amount: cents,
            date: todayIso,
            accountId: accounts?.find((a) => !a.archived)?.id ?? null,
            paymentMethod: 'pix',
            paid: true,
          },
        },
      };
    }

    // 2. Criar tarefa
    if (/(criar|nova|adicionar)\s+tarefa/i.test(lower)) {
      if (!perms.tasks) {
        return {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: 'A permissão de Tarefas está desativada para a IA.',
        };
      }
      const isTomorrow = /amanh[ãa]/i.test(lower);
      const dueDate = isTomorrow ? addDaysISO(todayIso, 1) : todayIso;
      const title = raw
        .replace(/^(criar|nova|adicionar)\s+tarefa\s*/i, '')
        .replace(/\b(hoje|amanhã|amanha)\b/gi, '')
        .trim() || 'Nova tarefa via IA';
      return {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: 'Preparei esta tarefa. Confirme para adicionar à sua lista:',
        pendingAction: {
          kind: 'create_task',
          label: `Tarefa: ${title}`,
          summary: `Prazo em ${fmtDate(dueDate)}`,
          payload: {
            title,
            priority: 'medium',
            quadrant: 'q2',
            status: 'not_started',
            dueDate,
            actualMinutes: 0,
            subtasks: [],
          },
        },
      };
    }

    // 3. Consultas financeiras
    if (/(dinheiro|saldo|orçamento|orcamento|despesa|receita|gastei|quanto|dívida|divida)/i.test(lower)) {
      if (!perms.finance) {
        return { id: `${Date.now()}-a`, role: 'assistant', content: 'Permissão de Finanças desativada.' };
      }
      const parts = [
        `• Saldo disponível atual: ${money(contextData.bal)}`,
        `• Receitas do mês: ${money(contextData.ms.income)}`,
        `• Despesas do mês: ${money(contextData.ms.expense)}`,
        `• Resultado mensal: ${money(contextData.ms.balance)}`,
        contextData.hasBudgets ? `• Orçamento restante no mês: ${money(contextData.remainingBudget)}` : null,
        `• Dívidas em aberto: ${money(contextData.openDebts)}`,
      ].filter(Boolean);
      return {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: `Resumo financeiro baseado nos seus dados reais:\n\n${parts.join('\n')}`,
      };
    }

    // 4. Contas a vencer
    if (/(conta|contas|boleto|fatura|vencer|vencimento)/i.test(lower)) {
      if (!perms.finance) {
        return { id: `${Date.now()}-a`, role: 'assistant', content: 'Permissão de Finanças desativada.' };
      }
      if (contextData.upcomingBills.length === 0) {
        return {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: 'Você não possui despesas pendentes com vencimento futuro cadastrado.',
        };
      }
      const lines = contextData.upcomingBills.map(
        (b) => `• ${fmtDate(b.date)} - ${b.description}: ${money(b.amount)}`,
      );
      return {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: `Próximas contas a pagar:\n\n${lines.join('\n')}`,
      };
    }

    // 5. Prioridades e tarefas
    if (/(prioridade|prioridades|tarefa|tarefas|hoje|produtividade)/i.test(lower)) {
      if (!perms.tasks) {
        return { id: `${Date.now()}-a`, role: 'assistant', content: 'Permissão de Tarefas desativada.' };
      }
      const pending = tasks
        .filter((t) => t.status !== 'done' && t.status !== 'canceled')
        .sort((a, b) => (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31'))
        .slice(0, 5);
      if (pending.length === 0) {
        return {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: 'Nenhuma tarefa pendente no momento! Aproveite para revisar suas metas ou hábitos.',
        };
      }
      const lines = pending.map((t) => `• [${t.priority.toUpperCase()}] ${t.title}${t.dueDate ? ` (${fmtDate(t.dueDate)})` : ''}`);
      return {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: `Suas principais prioridades abertas:\n\n${lines.join('\n')}`,
      };
    }

    // 6. Estudos e metas
    if (/(estudo|estudos|meta|metas|progresso|h[áa]bito)/i.test(lower)) {
      const weekAgo = addDaysISO(todayIso, -6);
      const mins7 = perms.study
        ? sum(studySessions.filter((s) => s.date >= weekAgo && s.date <= todayIso).map((s) => s.minutes))
        : 0;
      const activeGoals = perms.goals ? goals.filter((g) => !g.completed) : [];
      const activeHabits = perms.habits ? habits.filter((h) => !h.archived) : [];
      return {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: [
          'Panorama de evolução pessoal:',
          perms.study ? `• Estudo nos últimos 7 dias: ${(mins7 / 60).toFixed(1)}h` : null,
          perms.goals ? `• Metas ativas: ${activeGoals.length}` : null,
          perms.habits ? `• Hábitos ativos: ${activeHabits.length}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      };
    }

    return {
      id: `${Date.now()}-a`,
      role: 'assistant',
      content:
        'Posso ajudar com consultas e ações reais! Experimente: "Quanto dinheiro ainda tenho este mês?", "Mostrar minhas contas a vencer", "Organizar minhas prioridades de hoje", "Registrar despesa de R$ 50 com almoço" ou "Criar tarefa Estudar inglês amanhã".',
    };
  };

  const sendMessage = (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text) return;
    const userMsg: ChatEntry = { id: `${Date.now()}-u`, role: 'user', content: text };
    const reply = interpret(text);
    setMessages((prev) => [...prev, userMsg, reply]);
    if (!textToSend) setInput('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  const confirmAction = async (msg: ChatEntry) => {
    if (!msg.pendingAction) return;
    const act = msg.pendingAction;
    const ok = await run(async () => {
      if (act.kind === 'create_transaction') {
        await create('transactions', act.payload as never);
      } else {
        await create('tasks', act.payload as never);
      }
      return true;
    }, 'Ação executada e salva no banco!');
    if (ok) {
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, executed: true } : m)));
    }
  };

  const startVoice = () => {
    const SpeechRec = (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void } }).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.info('Reconhecimento de voz não suportado neste navegador.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript;
      if (transcript) sendMessage(transcript);
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Assistente Pessoal de IA"
        subtitle="Comandos em português, análises financeiras e planejamento com confirmação segura"
        actions={
          <Button variant="secondary" size="sm" icon={<ShieldCheck className="h-4 w-4" />} onClick={() => setShowPerms((v) => !v)}>
            Permissões da IA
          </Button>
        }
      />

      {showPerms && (
        <Card className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Módulos que o assistente pode consultar e operar
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Toggle checked={perms.finance} onChange={() => togglePerm('finance')} label="Finanças" />
            <Toggle checked={perms.tasks} onChange={() => togglePerm('tasks')} label="Tarefas" />
            <Toggle checked={perms.study} onChange={() => togglePerm('study')} label="Estudos" />
            <Toggle checked={perms.goals} onChange={() => togglePerm('goals')} label="Metas" />
            <Toggle checked={perms.habits} onChange={() => togglePerm('habits')} label="Hábitos" />
            <Toggle checked={perms.notes} onChange={() => togglePerm('notes')} label="Notas" />
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => sendMessage(qp)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-brand-500 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <Sparkles className="h-3 w-3 text-brand-600" />
            {qp}
          </button>
        ))}
      </div>

      <Card padded={false} className="flex h-[480px] flex-col overflow-hidden">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-sm ${
                  m.role === 'user'
                    ? 'bg-brand-700 text-white'
                    : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300">
                    <Bot className="h-3.5 w-3.5" />
                    <span>Organizze IA</span>
                  </div>
                )}
                <p className="whitespace-pre-line leading-relaxed">{m.content}</p>

                {m.pendingAction && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    <p className="text-xs font-semibold">{m.pendingAction.label}</p>
                    <p className="text-xs text-slate-500">{m.pendingAction.summary}</p>
                    <div className="mt-2.5 flex items-center gap-2">
                      {m.executed ? (
                        <Badge tone="positive">Confirmado e salvo</Badge>
                      ) : (
                        <>
                          <Button size="sm" icon={<Check className="h-3.5 w-3.5" />} onClick={() => void confirmAction(m)}>
                            Confirmar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<X className="h-3.5 w-3.5" />}
                            onClick={() =>
                              setMessages((prev) =>
                                prev.map((x) => (x.id === m.id ? { ...x, pendingAction: undefined } : x)),
                              )
                            }
                          >
                            Cancelar
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
          <Input
            aria-label="Comando para a IA"
            placeholder="Digite sua pergunta ou comando em português..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="flex-1"
          />
          <Button
            type="button"
            variant={listening ? 'danger' : 'secondary'}
            icon={<Mic className="h-4 w-4" />}
            onClick={startVoice}
            title="Falar comando"
          />
          <Button type="submit" icon={<Send className="h-4 w-4" />}>
            Enviar
          </Button>
        </form>
      </Card>
    </div>
  );
}
