import { logger } from '../config/logger.js';

export interface ScheduledTask {
  name: string;
  intervalMs: number;
  run: () => Promise<void> | void;
}

const timers: ReturnType<typeof setInterval>[] = [];

export function startScheduler(tasks: ScheduledTask[]) {
  for (const task of tasks) {
    logger.info(`Agendador iniciado: ${task.name}`, { intervalMs: task.intervalMs });
    const id = setInterval(() => {
      void Promise.resolve(task.run()).catch((err) => {
        logger.error(`Falha na tarefa agendada ${task.name}`, {
          message: err instanceof Error ? err.message : String(err),
        });
      });
    }, task.intervalMs);
    timers.push(id);
  }
}

export function stopScheduler() {
  for (const id of timers) clearInterval(id);
  timers.length = 0;
}
