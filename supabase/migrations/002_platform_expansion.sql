-- Organizze Life: Migracao 002 - Expansao Completa da Plataforma
-- Execute no SQL Editor do Supabase apos o schema inicial (supabase/schema.sql).
-- Seguro para reexecucao (idempotente com IF NOT EXISTS).

-- 0. Evolucoes nas tabelas existentes
alter table public.settings
  add column if not exists theme text not null default 'light',
  add column if not exists time_format text not null default '24h',
  add column if not exists ai_permissions jsonb not null default '{"finance":true,"tasks":true,"study":true,"goals":true,"habits":true,"notes":false}'::jsonb;

alter table public.work_prompts
  add column if not exists category text not null default 'Geral',
  add column if not exists description text,
  add column if not exists favorite boolean not null default false,
  add column if not exists variables jsonb not null default '[]'::jsonb,
  add column if not exists versions jsonb not null default '[]'::jsonb,
  add column if not exists usage_count integer not null default 0,
  add column if not exists last_used_at timestamptz;

alter table public.transactions
  add column if not exists credit_card_id text,
  add column if not exists invoice_month text,
  add column if not exists is_invoice_payment boolean not null default false,
  add column if not exists essential boolean not null default true,
  add column if not exists tags text,
  add column if not exists due_date text,
  add column if not exists transfer_id text;

-- 1. Cartoes de Credito
create table if not exists public.credit_cards (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  institution text,
  brand text,
  credit_limit bigint not null default 0,
  closing_day smallint not null default 1,
  due_day smallint not null default 10,
  color text not null default '#1e3a8a',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists credit_cards_user_idx on public.credit_cards(user_id);

-- 2. Faturas de Cartao de Credito
create table if not exists public.credit_card_invoices (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null references public.credit_cards(id) on delete cascade,
  month text not null,
  status text not null default 'open',
  paid_amount bigint not null default 0,
  paid_at text,
  payment_transaction_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, card_id, month)
);
create index if not exists credit_card_invoices_user_idx on public.credit_card_invoices(user_id, month);

-- 3. Orcamentos Mensais por Categoria
create table if not exists public.budgets (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null,
  category_id text not null,
  limit_amount bigint not null,
  alert_percent smallint not null default 80,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, month, category_id)
);
create index if not exists budgets_user_month_idx on public.budgets(user_id, month);

-- 4. Transferencias entre Contas
create table if not exists public.financial_transfers (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  from_account_id text not null,
  to_account_id text not null,
  amount bigint not null,
  date text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists financial_transfers_user_date_idx on public.financial_transfers(user_id, date);

-- 5. Metas Financeiras
create table if not exists public.financial_goals (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  kind text not null default 'savings',
  target_amount bigint not null,
  current_amount bigint not null default 0,
  monthly_contribution bigint not null default 0,
  deadline text,
  color text not null default '#16a34a',
  notes text,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists financial_goals_user_idx on public.financial_goals(user_id);

-- 6. Tarefas (Produtividade, Kanban e Matriz de Eisenhower)
create table if not exists public.tasks (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  category text,
  tags text,
  priority text not null default 'medium',
  quadrant text not null default 'q2',
  status text not null default 'not_started',
  start_date text,
  due_date text,
  start_time text,
  end_time text,
  estimated_minutes integer,
  actual_minutes integer not null default 0,
  recurrence text,
  subtasks jsonb not null default '[]'::jsonb,
  linked_goal_id text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_user_status_idx on public.tasks(user_id, status);
create index if not exists tasks_user_due_idx on public.tasks(user_id, due_date);

-- 7. Rotinas Diarias Reutilizaveis
create table if not exists public.routines (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  period text not null default 'morning',
  weekdays jsonb not null default '[0,1,2,3,4,5,6]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists routines_user_idx on public.routines(user_id);

-- 8. Execucoes de Rotinas
create table if not exists public.routine_logs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id text not null references public.routines(id) on delete cascade,
  date text not null,
  completed_step_ids jsonb not null default '[]'::jsonb,
  progress integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, routine_id, date)
);
create index if not exists routine_logs_user_date_idx on public.routine_logs(user_id, date);

-- 9. Habitos
create table if not exists public.habits (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  polarity text not null default 'positive',
  mode text not null default 'boolean',
  frequency text not null default 'daily',
  target_value integer not null default 1,
  unit text,
  category text not null default 'Saúde',
  color text not null default '#16a34a',
  start_date text not null,
  reminder_time text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists habits_user_idx on public.habits(user_id);

-- 10. Registros de Habitos
create table if not exists public.habit_logs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id text not null references public.habits(id) on delete cascade,
  date text not null,
  value integer not null default 0,
  completed boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, habit_id, date)
);
create index if not exists habit_logs_user_date_idx on public.habit_logs(user_id, date);

-- 11. Flashcards de Estudos (Revisao Espacada)
create table if not exists public.flashcards (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  subject_id text,
  front text not null,
  back text not null,
  difficulty text not null default 'medium',
  interval_days integer not null default 1,
  next_review_date text not null,
  reviews_count integer not null default 0,
  correct_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists flashcards_user_review_idx on public.flashcards(user_id, next_review_date);

-- 12. Aprendizado de Idiomas
create table if not exists public.language_entries (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  language text not null default 'Inglês',
  kind text not null default 'vocabulary',
  term text not null,
  translation text not null,
  example text,
  notes text,
  mastered boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists language_entries_user_lang_idx on public.language_entries(user_id, language);

-- 13. Pastas de Notas
create table if not exists public.note_folders (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#2550eb',
  parent_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists note_folders_user_idx on public.note_folders(user_id);

-- 14. Notas e Documentos
create table if not exists public.notes (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  folder_id text,
  title text not null,
  content text not null default '',
  category text,
  tags text,
  favorite boolean not null default false,
  archived boolean not null default false,
  deleted_at timestamptz,
  linked_entity_type text,
  linked_entity_id text,
  attachments jsonb not null default '[]'::jsonb,
  versions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_user_idx on public.notes(user_id);

-- 15. Conversas e Mensagens do Assistente IA
create table if not exists public.ai_conversations (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  provider text not null default 'local',
  model text not null default 'assistente-local',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_conversations_user_idx on public.ai_conversations(user_id);

create table if not exists public.ai_messages (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id text not null references public.ai_conversations(id) on delete cascade,
  role text not null,
  content text not null,
  action_payload jsonb,
  tokens_used integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_messages_conv_idx on public.ai_messages(user_id, conversation_id);

-- 16. Notificacoes
create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  message text not null,
  link text,
  priority text not null default 'normal',
  read boolean not null default false,
  ref_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notifications_user_read_idx on public.notifications(user_id, read);

-- 17. Trilha de Auditoria
create table if not exists public.audit_logs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists audit_logs_user_idx on public.audit_logs(user_id, created_at desc);

-- Row Level Security (RLS) em todas as novas tabelas
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'credit_cards', 'credit_card_invoices', 'budgets', 'financial_transfers',
    'financial_goals', 'tasks', 'routines', 'routine_logs', 'habits', 'habit_logs',
    'flashcards', 'language_entries', 'note_folders', 'notes',
    'ai_conversations', 'ai_messages', 'notifications', 'audit_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists "Users manage own rows" on public.%I;', tbl);
    execute format(
      'create policy "Users manage own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id);',
      tbl
    );
  end loop;
end $$;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
