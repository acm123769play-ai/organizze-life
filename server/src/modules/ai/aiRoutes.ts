import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { validateBody } from '../../middlewares/validate.js';

const aiCommandSchema = z.object({
  message: z.string().trim().min(1, 'Digite uma mensagem.').max(2000),
  provider: z.enum(['local', 'openai', 'gemini']).optional(),
});

export function createAiRouter(): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({
      data: {
        activeProvider: env.AI_PROVIDER,
        providers: {
          local: { available: true, model: 'motor-local-ptbr' },
          openai: { available: Boolean(env.OPENAI_API_KEY), model: 'gpt-4o-mini' },
          gemini: { available: Boolean(env.GEMINI_API_KEY), model: 'gemini-2.0-flash' },
        },
      },
    });
  });

  router.post('/interpret', validateBody(aiCommandSchema), (req, res) => {
    const message = String((req.body as { message: string }).message);
    const lower = message.toLowerCase();

    // Interpretacao basica inicial (expandida na Fase 5 com provedores externos e acoes completas)
    const moneyMatch = message.match(/r\$\s*([\d.,]+)/i);
    if (moneyMatch && (lower.includes('despesa') || lower.includes('gasto') || lower.includes('paguei') || lower.includes('comprei'))) {
      res.json({
        data: {
          intent: 'create_expense',
          requiresConfirmation: true,
          reply: `Entendi o registro de uma despesa de R$ ${moneyMatch[1]}. Confirme para salvar em Finanças.`,
          suggestedAction: {
            type: 'expense',
            rawAmount: moneyMatch[1],
            description: message,
          },
        },
      });
      return;
    }

    if (lower.includes('tarefa') || lower.includes('lembrete')) {
      res.json({
        data: {
          intent: 'create_task',
          requiresConfirmation: true,
          reply: 'Entendi o pedido para criar uma tarefa. Confirme os dados antes de salvar.',
          suggestedAction: { title: message },
        },
      });
      return;
    }

    res.json({
      data: {
        intent: 'general',
        requiresConfirmation: false,
        reply: 'Assistente IA pronto. Posso registrar despesas/receitas, criar tarefas ou resumir seu saldo.',
      },
    });
  });

  return router;
}
