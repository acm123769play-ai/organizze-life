import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// ---------- Toasts ----------
type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
  action?: { label: string; onClick: () => void };
}

interface ToastApi {
  success: (msg: string, action?: ToastItem['action']) => void;
  error: (msg: string) => void;
  info: (msg: string) => void;
}

const ToastCtx = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((tone: ToastTone, message: string, action?: ToastItem['action']) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, tone, message, action }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), action ? 6000 : 3500);
  }, []);
  const api: ToastApi = {
    success: useCallback((m, a) => push('success', m, a), [push]),
    error: useCallback((m) => push('error', m), [push]),
    info: useCallback((m) => push('info', m), [push]),
  };
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 md:bottom-6 z-[60] flex flex-col items-center gap-2 px-4">
        {items.map((t) => {
          const Icon = t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? AlertCircle : Info;
          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-pop animate-slide-up"
            >
              <Icon className={clsx('h-5 w-5 shrink-0', t.tone === 'success' && 'text-green-400', t.tone === 'error' && 'text-red-400', t.tone === 'info' && 'text-blue-300')} />
              <span className="flex-1">{t.message}</span>
              {t.action && (
                <button
                  className="font-semibold text-blue-300 hover:text-blue-200"
                  onClick={() => {
                    t.action!.onClick();
                    setItems((xs) => xs.filter((x) => x.id !== t.id));
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button aria-label="Dispensar" onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const c = useContext(ToastCtx);
  if (!c) throw new Error('useToast must be used inside ToastProvider');
  return c;
}

/** Wrap an async action: shows error toast on failure, success toast on success. */
export function useAction() {
  const toast = useToast();
  return useCallback(
    async <T,>(fn: () => Promise<T>, successMsg?: string): Promise<T | undefined> => {
      try {
        const r = await fn();
        if (successMsg) toast.success(successMsg);
        return r;
      } catch (e) {
        console.error(e);
        toast.error(e instanceof Error ? e.message : 'Algo deu errado.');
        return undefined;
      }
    },
    [toast],
  );
}

// ---------- Empty state ----------
export function EmptyState({
  icon: Icon,
  title,
  message,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  message?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('flex flex-col items-center justify-center text-center py-10 px-4', className)}>
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <p className="font-medium text-slate-700">{title}</p>
      {message && <p className="mt-1 max-w-xs text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---------- Badge ----------
type BadgeTone = 'neutral' | 'brand' | 'positive' | 'negative' | 'warn';
const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-600',
  brand: 'bg-brand-50 text-brand-800',
  positive: 'bg-positive-soft text-green-700',
  negative: 'bg-negative-soft text-negative',
  warn: 'bg-warn-soft text-amber-700',
};

export function Badge({ tone = 'neutral', children, className, color }: { tone?: BadgeTone; children: ReactNode; className?: string; color?: string }) {
  return (
    <span
      className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', !color && badgeTones[tone], className)}
      style={color ? { backgroundColor: color + '1a', color } : undefined}
    >
      {children}
    </span>
  );
}

// ---------- Progress ----------
export function ProgressBar({ value, tone = 'brand', className, size = 'md' }: { value: number; tone?: 'brand' | 'positive' | 'negative' | 'warn'; className?: string; size?: 'sm' | 'md' }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={clsx('w-full overflow-hidden rounded-full bg-slate-100', size === 'sm' ? 'h-1.5' : 'h-2', className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={clsx(
          'h-full rounded-full transition-all duration-500',
          tone === 'brand' && 'bg-brand-600',
          tone === 'positive' && 'bg-positive',
          tone === 'negative' && 'bg-negative',
          tone === 'warn' && 'bg-warn',
        )}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-brand-700" />
    </div>
  );
}
