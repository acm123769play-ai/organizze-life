import type { AccountType, CategoryKind, PaymentMethod, Priority, GoalTerm, AssessmentType, ModuleId } from '@/types';

export const PALETTE = [
  '#2550eb', '#1e3a8a', '#0891b2', '#0d9488', '#16a34a', '#65a30d',
  '#ca8a04', '#ea580c', '#dc4b4b', '#db2777', '#9333ea', '#64748b',
];

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'pix', label: 'Pix' },
  { value: 'debit', label: 'Cartão de débito' },
  { value: 'credit', label: 'Cartão de crédito' },
  { value: 'cash', label: 'Dinheiro' },
  { value: 'transfer', label: 'Transferência' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'other', label: 'Outro' },
];

export const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: 'checking', label: 'Conta corrente' },
  { value: 'savings', label: 'Poupança' },
  { value: 'cash', label: 'Dinheiro / Carteira' },
  { value: 'credit', label: 'Cartão de crédito' },
  { value: 'investment', label: 'Investimento' },
  { value: 'other', label: 'Outra' },
];

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'high', label: 'Alta' },
  { value: 'medium', label: 'Média' },
  { value: 'low', label: 'Baixa' },
];

export const GOAL_TERMS: { value: GoalTerm; label: string }[] = [
  { value: 'short', label: 'Curto prazo' },
  { value: 'medium', label: 'Médio prazo' },
  { value: 'long', label: 'Longo prazo' },
];

export const ASSESSMENT_TYPES: { value: AssessmentType; label: string }[] = [
  { value: 'exam', label: 'Prova' },
  { value: 'assignment', label: 'Trabalho' },
  { value: 'deadline', label: 'Prazo' },
];

export const CATEGORY_KIND_LABEL: Record<CategoryKind, string> = {
  income: 'Receita',
  expense: 'Despesa',
  goal: 'Meta',
  event: 'Agenda',
};

export const DEFAULT_CATEGORIES: { kind: CategoryKind; name: string; color: string; children?: string[] }[] = [
  { kind: 'income', name: 'Salário', color: '#16a34a' },
  { kind: 'income', name: 'Freelance', color: '#0d9488' },
  { kind: 'income', name: 'Investimentos', color: '#0891b2' },
  { kind: 'income', name: 'Outras receitas', color: '#64748b' },
  { kind: 'expense', name: 'Moradia', color: '#2550eb', children: ['Aluguel', 'Contas', 'Internet'] },
  { kind: 'expense', name: 'Alimentação', color: '#ea580c', children: ['Supermercado', 'Restaurantes'] },
  { kind: 'expense', name: 'Transporte', color: '#ca8a04', children: ['Combustível', 'Transporte público'] },
  { kind: 'expense', name: 'Saúde', color: '#dc4b4b' },
  { kind: 'expense', name: 'Educação', color: '#9333ea' },
  { kind: 'expense', name: 'Lazer', color: '#db2777' },
  { kind: 'expense', name: 'Dívidas', color: '#1e3a8a' },
  { kind: 'expense', name: 'Outras despesas', color: '#64748b' },
  { kind: 'goal', name: 'Desenvolvimento pessoal', color: '#2550eb' },
  { kind: 'goal', name: 'Financeiro', color: '#16a34a' },
  { kind: 'goal', name: 'Educação', color: '#9333ea' },
  { kind: 'goal', name: 'Carreira', color: '#0891b2' },
  { kind: 'goal', name: 'Saúde e bem-estar', color: '#dc4b4b' },
  { kind: 'goal', name: 'Família e projetos', color: '#ea580c' },
  { kind: 'event', name: 'Pessoal', color: '#2550eb' },
  { kind: 'event', name: 'Trabalho', color: '#0891b2' },
  { kind: 'event', name: 'Saúde', color: '#dc4b4b' },
];

export const MODULES: { id: ModuleId; title: string; description: string; path: string }[] = [
  { id: 'finance', title: 'Gestão Financeira', description: 'Receitas, despesas, cartões, orçamentos e BI', path: '/finance' },
  { id: 'debts', title: 'Minhas Dívidas', description: 'Saldos, parcelas, juros e quitação', path: '/debts' },
  { id: 'tasks', title: 'Rotina e Tarefas', description: 'Kanban, Eisenhower, rotinas e foco', path: '/tasks' },
  { id: 'calendar', title: 'Agenda', description: 'Tudo unificado no seu calendário', path: '/calendar' },
  { id: 'study', title: 'Estudos', description: 'Cursos, sessões, flashcards e idiomas', path: '/study' },
  { id: 'goals', title: 'Metas', description: 'Objetivos, marcos e progresso', path: '/goals' },
  { id: 'habits', title: 'Hábitos', description: 'Consistência diária e ofensivas', path: '/habits' },
  { id: 'ai', title: 'Assistente IA', description: 'Comandos, análises e planejamento', path: '/ai' },
  { id: 'prompts', title: 'Biblioteca de Prompts', description: 'Templates com variáveis e favoritos', path: '/prompts' },
  { id: 'notes', title: 'Notas e Documentos', description: 'Pastas, Markdown e arquivos', path: '/notes' },
  { id: 'work', title: 'Trabalho e Horas', description: 'Chamados, entregas e apontamentos', path: '/work' },
  { id: 'reports', title: 'Relatórios', description: 'Análises consolidadas e exportações', path: '/reports' },
  { id: 'settings', title: 'Configurações', description: 'Tema, categorias, backup e LGPD', path: '/settings' },
];

export const CURRENCIES = [
  { value: 'BRL', label: 'Real Brasileiro (R$)', locale: 'pt-BR' },
  { value: 'USD', label: 'Dólar Americano ($)', locale: 'en-US' },
  { value: 'EUR', label: 'Euro (€)', locale: 'de-DE' },
  { value: 'GBP', label: 'Libra Esterlina (£)', locale: 'en-GB' },
  { value: 'ARS', label: 'Peso Argentino ($)', locale: 'es-AR' },
  { value: 'MXN', label: 'Peso Mexicano ($)', locale: 'es-MX' },
  { value: 'JPY', label: 'Iene Japonês (¥)', locale: 'ja-JP' },
];
