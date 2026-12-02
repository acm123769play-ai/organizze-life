import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CreditCard,
  GraduationCap,
  Settings as SettingsIcon,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Card, Spinner, StatCard } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useFormat } from '@/context/settings';
import { useList } from '@/data/api';
import { MODULES } from '@/lib/constants';
import { currentMonthKey } from '@/lib/dates';
import { availableBalance, monthSummary } from '@/lib/finance';
import type { ModuleId } from '@/types';

const MODULE_ICONS: Record<ModuleId, LucideIcon> = {
  finance: Wallet,
  debts: CreditCard,
  study: GraduationCap,
  goals: Target,
  work: Briefcase,
  calendar: CalendarDays,
  settings: SettingsIcon,
};

const MODULE_ACCENT: Record<ModuleId, string> = {
  finance: 'bg-brand-50 text-brand-800',
  debts: 'bg-negative-soft text-negative',
  study: 'bg-purple-50 text-purple-700',
  goals: 'bg-positive-soft text-positive',
  work: 'bg-amber-50 text-amber-700',
  calendar: 'bg-sky-50 text-sky-700',
  settings: 'bg-slate-100 text-slate-700',
};

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { money, month, settings } = useFormat();
  const accounts = useList('accounts');
  const transactions = useList('transactions');

  const key = currentMonthKey();
  const summary = useMemo(() => (transactions ? monthSummary(transactions, key) : null), [transactions, key]);
  const balance = useMemo(
    () => (accounts && transactions ? availableBalance(accounts, transactions) : null),
    [accounts, transactions],
  );

  if (accounts === undefined || transactions === undefined || !summary || balance === null) {
    return <Spinner />;
  }

  const visibleModules = settings.modules
    .filter((m) => m.visible)
    .map((m) => {
      const def = MODULES.find((d) => d.id === m.id);
      if (!def) return null;
      const custom = settings.moduleLabels?.[m.id];
      return {
        ...def,
        title: custom?.title?.trim() || def.title,
        description: custom?.description?.trim() || def.description,
      };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const firstName = user?.name.split(' ')[0] ?? '';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-0.5 text-sm capitalize text-slate-500">{month(key)}</p>
        </div>
        <Link
          to="/settings?tab=profile"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-card transition-colors hover:bg-slate-50"
        >
          <SettingsIcon className="h-4 w-4 text-slate-500" />
          <span className="hidden sm:inline">Perfil e Configurações</span>
          <span className="sm:hidden">Ajustes</span>
        </Link>
      </div>

      {/* Resumo financeiro essencial */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Receitas do mês"
          value={money(summary.income)}
          tone="positive"
          icon={<TrendingUp className="h-4 w-4 text-positive" />}
        />
        <StatCard
          label="Despesas do mês"
          value={money(summary.expense)}
          tone="negative"
          icon={<TrendingDown className="h-4 w-4 text-negative" />}
        />
        <StatCard
          label="Saldo disponível"
          value={money(balance)}
          tone={balance >= 0 ? 'neutral' : 'negative'}
          icon={<Wallet className="h-4 w-4 text-brand-700" />}
        />
      </div>

      {/* Grade de módulos */}
      <div>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Módulos</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleModules.map((mod) => {
            const Icon = MODULE_ICONS[mod.id];
            return (
              <Link key={mod.id} to={mod.path} className="group block focus-ring rounded-2xl">
                <Card className="flex h-full items-center gap-4 transition-all group-hover:border-slate-300 group-hover:shadow-pop">
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${MODULE_ACCENT[mod.id]}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-900">{mod.title}</h3>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{mod.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
