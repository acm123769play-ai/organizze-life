-- Organizze Life — Supabase PostgreSQL Schema & Row Level Security
-- Execute no SQL Editor do Supabase.

-- 1. Settings
create table if not exists public.settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  currency text not null default 'BRL',
  locale text not null default 'pt-BR',
  date_format text not null default 'dd/MM/yyyy',
  week_starts_on smallint not null default 0,
  modules jsonb not null default '[]'::jsonb,
  module_labels jsonb,
  notifications_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 2. Accounts
create table if not exists public.accounts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null,
  initial_balance bigint not null default 0,
  color text not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists accounts_user_idx on public.accounts(user_id);

-- 3. Categories
create table if not exists public.categories (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null,
  color text not null,
  parent_id text,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists categories_user_idx on public.categories(user_id);

-- 4. Transactions
create table if not exists public.transactions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  description text not null,
  amount bigint not null,
  date text not null,
  category_id text,
  subcategory_id text,
  account_id text,
  payment_method text not null,
  notes text,
  paid boolean not null default true,
  group_id text,
  group_kind text,
  group_index integer,
  group_total integer,
  debt_payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists transactions_user_date_idx on public.transactions(user_id, date);
create index if not exists transactions_group_idx on public.transactions(group_id);

-- 5. Debts
create table if not exists public.debts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  creditor text not null,
  description text,
  original_amount bigint not null,
  starting_balance bigint not null,
  interest_rate double precision,
  total_installments integer not null,
  installment_amount bigint not null,
  first_due_date text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists debts_user_idx on public.debts(user_id);

-- 6. Debt Payments
create table if not exists public.debt_payments (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id text not null,
  amount bigint not null,
  date text not null,
  note text,
  transaction_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists debt_payments_user_debt_idx on public.debt_payments(user_id, debt_id);

-- 7. Study Plans
create table if not exists public.study_plans (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  color text not null,
  daily_target_minutes integer not null default 60,
  weekly_target_minutes integer not null default 300,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists study_plans_user_idx on public.study_plans(user_id);

-- 8. Subjects
create table if not exists public.subjects (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  name text not null,
  color text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subjects_user_plan_idx on public.subjects(user_id, plan_id);

-- 9. Topics
create table if not exists public.topics (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  subject_id text not null,
  title text not null,
  done boolean not null default false,
  notes text,
  "order" integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists topics_user_plan_idx on public.topics(user_id, plan_id);

-- 10. Study Sessions
create table if not exists public.study_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  subject_id text,
  topic_id text,
  date text not null,
  minutes integer not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists study_sessions_user_date_idx on public.study_sessions(user_id, date);

-- 11. Study Schedules
create table if not exists public.study_schedules (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  subject_id text,
  weekday smallint not null,
  start_time text not null,
  end_time text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists study_schedules_user_plan_idx on public.study_schedules(user_id, plan_id);

-- 12. Assessments
create table if not exists public.assessments (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  subject_id text,
  type text not null,
  title text not null,
  due_date text not null,
  due_time text,
  done boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assessments_user_plan_idx on public.assessments(user_id, plan_id);

-- 13. Goals
create table if not exists public.goals (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  category_id text,
  start_date text not null,
  deadline text,
  priority text not null,
  term text not null,
  progress_mode text not null,
  progress integer not null default 0,
  subtasks jsonb not null default '[]'::jsonb,
  notes text,
  completed boolean not null default false,
  completed_at text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists goals_user_idx on public.goals(user_id);

-- 14. Events
create table if not exists public.events (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  date text not null,
  start_time text,
  end_time text,
  all_day boolean not null default false,
  kind text not null,
  category_id text,
  done boolean not null default false,
  reminder_minutes integer,
  reminded_at text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists events_user_date_idx on public.events(user_id, date);

-- 15. Work Prompts
create table if not exists public.work_prompts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  kind text not null,
  project text not null,
  content text not null,
  status text not null,
  tags text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists work_prompts_user_idx on public.work_prompts(user_id);

-- 16. Work Tasks
create table if not exists public.work_tasks (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  project text not null,
  priority text not null,
  due_date text,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists work_tasks_user_idx on public.work_tasks(user_id);

-- 17. Work Time Entries
create table if not exists public.work_time_entries (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  activity text not null,
  project text,
  start_time text not null,
  end_time text not null,
  minutes integer not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists work_time_entries_user_date_idx on public.work_time_entries(user_id, date);

-- Row Level Security (RLS) on all tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'settings', 'accounts', 'categories', 'transactions', 'debts', 'debt_payments',
    'study_plans', 'subjects', 'topics', 'study_sessions', 'study_schedules',
    'assessments', 'goals', 'events', 'work_prompts', 'work_tasks', 'work_time_entries'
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

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
