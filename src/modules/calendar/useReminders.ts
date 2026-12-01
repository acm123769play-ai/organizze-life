import { useEffect } from 'react';
import { useList, update } from '@/data/api';
import { useToast } from '@/components/ui';
import { useSettings } from '@/context/settings';

/**
 * Verifica a cada 30s se há eventos próximos na agenda com lembrete configurado
 * e exibe um aviso no aplicativo (e notificação do navegador se ativada).
 */
export function useReminders() {
  const events = useList('events');
  const settings = useSettings();
  const toast = useToast();

  useEffect(() => {
    if (!events || events.length === 0) return;

    const check = () => {
      const now = Date.now();
      for (const ev of events) {
        if (ev.done || ev.remindedAt || ev.reminderMinutes === null || ev.reminderMinutes === undefined) continue;
        const startStr = ev.startTime ? `${ev.date}T${ev.startTime}:00` : `${ev.date}T09:00:00`;
        const startMs = new Date(startStr).getTime();
        if (Number.isNaN(startMs)) continue;
        const triggerMs = startMs - ev.reminderMinutes * 60_000;
        if (now >= triggerMs && now <= startMs + 300_000) {
          const msg = `Lembrete: ${ev.title}${ev.startTime ? ` às ${ev.startTime}` : ''}`;
          toast.info(msg);
          if (settings.notificationsEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('Organizze Life', { body: msg });
            } catch {
              // ignora em navegadores sem suporte
            }
          }
          void update('events', ev.id, { remindedAt: new Date().toISOString() }).catch(() => {});
        }
      }
    };

    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [events, settings.notificationsEnabled, toast]);
}
