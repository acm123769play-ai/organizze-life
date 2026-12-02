import { useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { Briefcase, CalendarDays, CreditCard, Download, GraduationCap, Home, LogOut, Settings, Target, Wallet } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { Button, Modal } from '@/components/ui';
import { Logo } from './Logo';
import { useReminders } from '@/modules/calendar/useReminders';

export const NAV = [
  { to: '/', label: 'Início', icon: Home, end: true },
  { to: '/finance', label: 'Finanças', icon: Wallet },
  { to: '/debts', label: 'Dívidas', icon: CreditCard },
  { to: '/study', label: 'Estudos', icon: GraduationCap },
  { to: '/goals', label: 'Metas', icon: Target },
  { to: '/work', label: 'Trabalho', icon: Briefcase },
  { to: '/calendar', label: 'Agenda', icon: CalendarDays },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { installed, install } = usePWAInstall();
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  useReminders();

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
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col border-r border-slate-200 bg-white sticky top-0 h-screen">
        <Link to="/" className="flex items-center gap-2.5 px-5 h-16">
          <Logo />
        </Link>
        <nav className="flex-1 px-3 py-2 space-y-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive ? 'bg-brand-50 text-brand-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                )
              }
            >
              <n.icon className="h-5 w-5" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-100 p-3 space-y-1">
          {!installed && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-brand-700 hover:bg-brand-50 transition-colors"
            >
              <Download className="h-5 w-5" /> Instalar aplicativo
            </button>
          )}
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-brand-50 text-brand-900' : 'text-slate-600 hover:bg-slate-50',
              )
            }
          >
            <Settings className="h-5 w-5" /> Configurações
          </NavLink>
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-900 text-xs font-semibold text-white">{initials}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-800">{user?.name}</p>
              <p className="truncate text-xs text-slate-400">{user?.email}</p>
            </div>
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              aria-label="Sair"
              title="Sair"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        {/* Mobile top bar */}
        <header className="md:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-1.5">
            {!installed && (
              <button
                type="button"
                onClick={() => void handleInstall()}
                aria-label="Instalar aplicativo"
                className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-800 hover:bg-brand-100"
              >
                <Download className="h-3.5 w-3.5" /> Instalar
              </button>
            )}
            <Link to="/settings" aria-label="Configurações" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
              <Settings className="h-5 w-5" />
            </Link>
            <Link to="/settings?tab=profile" aria-label="Perfil" className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-900 text-xs font-semibold text-white">
              {initials}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 md:pb-10 md:pt-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur safe-bottom">
        <div className="grid grid-cols-7">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                clsx('flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors', isActive ? 'text-brand-900' : 'text-slate-400')
              }
            >
              {({ isActive }) => (
                <>
                  <span className={clsx('rounded-full px-2.5 py-1 transition-colors', isActive && 'bg-brand-50')}>
                    <n.icon className="h-5 w-5" />
                  </span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <Modal open={installHelpOpen} onClose={() => setInstallHelpOpen(false)} title="Instalar Organizze Life" size="sm">
        <div className="space-y-3 text-sm text-slate-600">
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
