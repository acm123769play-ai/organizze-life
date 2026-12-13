import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  CalendarDays,
  CheckSquare,
  CreditCard,
  Download,
  Flame,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { Badge, Button, Modal } from '@/components/ui';
import { Logo, LogoMark } from './Logo';
import { useReminders } from '@/modules/calendar/useReminders';
import { useLiveAlerts } from '@/modules/notifications/useLiveAlerts';
import { useList } from '@/data/api';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Principal',
    items: [
      { to: '/', label: 'Início', icon: Home, end: true },
      { to: '/finance', label: 'Finanças', icon: Wallet },
      { to: '/debts', label: 'Dívidas', icon: CreditCard },
      { to: '/reports', label: 'Relatórios', icon: BarChart3 },
    ],
  },
  {
    title: 'Organização',
    items: [
      { to: '/tasks', label: 'Rotina e Tarefas', icon: CheckSquare },
      { to: '/calendar', label: 'Agenda', icon: CalendarDays },
      { to: '/habits', label: 'Hábitos', icon: Flame },
      { to: '/goals', label: 'Metas', icon: Target },
    ],
  },
  {
    title: 'Conhecimento e IA',
    items: [
      { to: '/study', label: 'Estudos', icon: GraduationCap },
      { to: '/notes', label: 'Notas', icon: BookOpen },
      { to: '/prompts', label: 'Prompts', icon: Sparkles },
      { to: '/ai', label: 'Assistente IA', icon: Bot },
      { to: '/work', label: 'Trabalho', icon: Briefcase },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = [
  ...NAV_GROUPS.flatMap((g) => g.items),
  { to: '/settings', label: 'Configurações', icon: Settings },
];

const MOBILE_PRIMARY: NavItem[] = [
  { to: '/', label: 'Início', icon: Home, end: true },
  { to: '/finance', label: 'Finanças', icon: Wallet },
  { to: '/tasks', label: 'Tarefas', icon: CheckSquare },
  { to: '/calendar', label: 'Agenda', icon: CalendarDays },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { resolved, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { installed, install } = usePWAInstall();
  const alerts = useLiveAlerts();

  const [collapsed, setCollapsed] = useState(false);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useReminders();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const initials = (user?.name ?? '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleInstall = async () => {
    const res = await install();
    if (res === 'manual') setInstallHelpOpen(true);
  };

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar recolhivel */}
      <aside
        className={clsx(
          'hidden md:flex shrink-0 flex-col border-r border-slate-200 bg-white sticky top-0 h-screen transition-all duration-200 dark:border-slate-800 dark:bg-slate-900',
          collapsed ? 'w-[76px]' : 'w-60 lg:w-64',
        )}
      >
        <div className="flex h-16 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            {collapsed ? <LogoMark size={30} /> : <Logo />}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {!collapsed && (
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </p>
              )}
              {group.items.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  title={collapsed ? n.label : undefined}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                      collapsed && 'justify-center px-2',
                      isActive
                        ? 'bg-brand-50 text-brand-900 dark:bg-brand-950/70 dark:text-brand-200'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white',
                    )
                  }
                >
                  <n.icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{n.label}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-100 p-3 space-y-1 dark:border-slate-800">
          {!installed && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              title="Instalar aplicativo"
              className={clsx(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 transition-colors dark:text-brand-300 dark:hover:bg-brand-950/50',
                collapsed && 'justify-center px-2',
              )}
            >
              <Download className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Instalar app</span>}
            </button>
          )}
          <NavLink
            to="/settings"
            title="Configurações"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                collapsed && 'justify-center px-2',
                isActive
                  ? 'bg-brand-50 text-brand-900 dark:bg-brand-950/70 dark:text-brand-200'
                  : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/70',
              )
            }
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Configurações</span>}
          </NavLink>
          {!collapsed && (
            <div className="flex items-center gap-2.5 px-2.5 pt-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-900 text-xs font-semibold text-white">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{user?.name}</p>
                <p className="truncate text-xs text-slate-400">{user?.email}</p>
              </div>
              <button
                onClick={() => {
                  void logout();
                  navigate('/login');
                }}
                aria-label="Sair"
                title="Sair"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop top bar */}
        <header className="hidden md:flex sticky top-0 z-20 h-14 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-6 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex w-72 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Buscar módulos ou registros...
            </span>
            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-900">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolved === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={resolved === 'dark' ? 'Modo claro' : 'Modo escuro'}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label="Notificações"
              title="Notificações"
              className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <Bell className="h-4 w-4" />
              {alerts.length > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-negative px-1 text-[10px] font-semibold text-white">
                  {alerts.length}
                </span>
              )}
            </button>
            <Link
              to="/settings?tab=profile"
              aria-label="Perfil"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-brand-900 text-xs font-semibold text-white"
            >
              {initials}
            </Link>
          </div>
        </header>

        {/* Mobile top bar */}
        <header className="md:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-1">
            {!installed && (
              <button
                type="button"
                onClick={() => void handleInstall()}
                aria-label="Instalar aplicativo"
                className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1.5 text-xs font-medium text-brand-800 hover:bg-brand-100 dark:bg-brand-950 dark:text-brand-200"
              >
                <Download className="h-3.5 w-3.5" /> Instalar
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label="Notificações"
              className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <Bell className="h-4 w-4" />
              {alerts.length > 0 && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-negative" />
              )}
            </button>
            <Link
              to="/settings?tab=profile"
              aria-label="Perfil"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-900 text-xs font-semibold text-white"
            >
              {initials}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-10 md:pt-7">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav (5 botoes confortaveis em 360px) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur safe-bottom dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid grid-cols-5">
          {MOBILE_PRIMARY.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                clsx(
                  'flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors',
                  isActive ? 'text-brand-900 dark:text-brand-300' : 'text-slate-400',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={clsx('rounded-full px-3 py-1 transition-colors', isActive && 'bg-brand-50 dark:bg-brand-950')}>
                    <n.icon className="h-5 w-5" />
                  </span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-slate-400 hover:text-brand-900 dark:hover:text-brand-300"
          >
            <span className="rounded-full px-3 py-1">
              <Menu className="h-5 w-5" />
            </span>
            Mais
          </button>
        </div>
      </nav>

      {/* Gaveta "Mais" no Mobile */}
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Todos os módulos" size="sm">
        <div className="grid grid-cols-2 gap-2">
          {ALL_NAV_ITEMS.map((item) => (
            <button
              key={item.to}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                navigate(item.to);
              }}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-900 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200"
            >
              <item.icon className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-400" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* Central de Notificacoes */}
      <Modal open={alertsOpen} onClose={() => setAlertsOpen(false)} title="Central de alertas" size="sm">
        {alerts.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Nenhum alerta pendente no momento.</p>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setAlertsOpen(false);
                  navigate(a.to);
                }}
                className="flex w-full flex-col gap-1 rounded-xl border border-slate-200 p-3 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{a.title}</span>
                  <Badge tone={a.tone}>{a.tone === 'negative' ? 'Urgente' : a.tone === 'warn' ? 'Atenção' : 'Aviso'}</Badge>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">{a.message}</span>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* Busca Global (Ctrl+K) */}
      {searchOpen && <GlobalSearchModal onClose={() => setSearchOpen(false)} />}

      {/* Modal de instalacao PWA */}
      <Modal open={installHelpOpen} onClose={() => setInstallHelpOpen(false)} title="Instalar Organizze Life" size="sm">
        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <p>Você pode instalar o Organizze Life como um aplicativo no seu celular ou computador para abrir em tela cheia e usar offline:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><strong>Android (Chrome):</strong> toque no menu (⋮) e selecione <em>Instalar aplicativo</em> ou <em>Adicionar à tela inicial</em>.</li>
            <li><strong>iPhone / iPad (Safari):</strong> toque em <em>Compartilhar</em> e depois em <em>Adicionar à Tela de Início</em>.</li>
            <li><strong>Computador (Chrome / Edge):</strong> clique no ícone de instalação na barra de endereços ou no menu do navegador.</li>
          </ul>
          <div className="flex justify-end pt-2">
            <Button onClick={() => setInstallHelpOpen(false)}>Entendi</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function GlobalSearchModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const transactions = useList('transactions') ?? [];
  const goals = useList('goals') ?? [];
  const prompts = useList('workPrompts') ?? [];
  const plans = useList('studyPlans') ?? [];

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: { label: string; kind: string; to: string }[] = [];

    for (const item of ALL_NAV_ITEMS) {
      if (!q || item.label.toLowerCase().includes(q)) {
        out.push({ label: item.label, kind: 'Módulo', to: item.to });
      }
    }

    if (q.length >= 2) {
      for (const t of transactions) {
        if (t.description.toLowerCase().includes(q)) {
          out.push({ label: t.description, kind: 'Finanças', to: '/finance' });
        }
      }
      for (const g of goals) {
        if (g.title.toLowerCase().includes(q)) {
          out.push({ label: g.title, kind: 'Meta', to: '/goals' });
        }
      }
      for (const p of prompts) {
        if (p.title.toLowerCase().includes(q)) {
          out.push({ label: p.title, kind: 'Prompt', to: '/work' });
        }
      }
      for (const s of plans) {
        if (s.name.toLowerCase().includes(q)) {
          out.push({ label: s.name, kind: 'Estudo', to: `/study/${s.id}` });
        }
      }
    }

    return out.slice(0, 12);
  }, [query, transactions, goals, prompts, plans]);

  return (
    <Modal open onClose={onClose} title="Busca rápida" size="md">
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Digite um módulo, lançamento, meta, estudo ou prompt..."
            autoFocus
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {results.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Nenhum resultado encontrado.</p>
          ) : (
            results.map((r, i) => (
              <button
                key={`${r.to}-${r.label}-${i}`}
                type="button"
                onClick={() => {
                  onClose();
                  navigate(r.to);
                }}
                className="flex w-full items-center justify-between py-2.5 text-left text-sm hover:text-brand-700 dark:hover:text-brand-300"
              >
                <span className="truncate font-medium text-slate-800 dark:text-slate-100">{r.label}</span>
                <Badge>{r.kind}</Badge>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
