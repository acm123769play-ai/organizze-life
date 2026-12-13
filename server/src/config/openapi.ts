export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Organizze Life API',
    version: '1.0.0',
    description:
      'API REST modular da plataforma Organizze Life. Todos os endpoints protegidos exigem Bearer Token JWT do Supabase Auth e aplicam isolamento por usuario via PostgreSQL RLS.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        summary: 'Verificacao de saude do servidor',
        security: [],
        responses: { '200': { description: 'Servidor operacional' } },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Retorna o usuario autenticado pelo token JWT',
        responses: { '200': { description: 'Dados do usuario' }, '401': { description: 'Nao autenticado' } },
      },
    },
    '/dashboard': {
      get: {
        summary: 'Resumo consolidado real de financas, dividas, tarefas, estudos, metas e habitos',
        responses: { '200': { description: 'Resumo do dashboard' } },
      },
    },
    '/accounts': { get: { summary: 'Listar contas financeiras' }, post: { summary: 'Criar conta' } },
    '/categories': { get: { summary: 'Listar categorias' }, post: { summary: 'Criar categoria' } },
    '/transactions': { get: { summary: 'Listar transacoes paginadas' }, post: { summary: 'Registrar transacao' } },
    '/credit-cards': { get: { summary: 'Listar cartoes de credito' }, post: { summary: 'Cadastrar cartao' } },
    '/invoices': { get: { summary: 'Listar faturas' }, post: { summary: 'Criar ou registrar fatura' } },
    '/budgets': { get: { summary: 'Listar orcamentos' }, post: { summary: 'Criar orcamento mensal' } },
    '/transfers': { get: { summary: 'Listar transferencias' }, post: { summary: 'Registrar transferencia entre contas' } },
    '/financial-goals': { get: { summary: 'Listar metas financeiras' }, post: { summary: 'Criar meta financeira' } },
    '/debts': { get: { summary: 'Listar dividas' }, post: { summary: 'Registrar divida' } },
    '/debt-payments': { get: { summary: 'Listar pagamentos de dividas' }, post: { summary: 'Registrar pagamento' } },
    '/tasks': { get: { summary: 'Listar tarefas (Kanban e Eisenhower)' }, post: { summary: 'Criar tarefa' } },
    '/routines': { get: { summary: 'Listar rotinas diarias' }, post: { summary: 'Criar rotina' } },
    '/calendar': { get: { summary: 'Listar eventos da agenda' }, post: { summary: 'Criar evento' } },
    '/study-plans': { get: { summary: 'Listar planos de estudo' }, post: { summary: 'Criar plano de estudo' } },
    '/flashcards': { get: { summary: 'Listar flashcards' }, post: { summary: 'Criar flashcard' } },
    '/languages': { get: { summary: 'Listar entradas de idiomas' }, post: { summary: 'Criar entrada de idioma' } },
    '/goals': { get: { summary: 'Listar metas pessoais' }, post: { summary: 'Criar meta' } },
    '/habits': { get: { summary: 'Listar habitos' }, post: { summary: 'Criar habito' } },
    '/habit-logs': { get: { summary: 'Listar registros de habitos' }, post: { summary: 'Registrar conclusao de habito' } },
    '/notes': { get: { summary: 'Listar notas' }, post: { summary: 'Criar nota' } },
    '/prompts': { get: { summary: 'Listar biblioteca de prompts' }, post: { summary: 'Criar prompt' } },
    '/notifications': { get: { summary: 'Listar notificacoes' }, post: { summary: 'Criar notificacao' } },
    '/reports/summary': { get: { summary: 'Relatorio consolidado por periodo' } },
    '/ai/status': { get: { summary: 'Status dos provedores de IA configurados' } },
    '/ai/interpret': { post: { summary: 'Interpreta comando em linguagem natural (pt-BR)' } },
    '/settings': { get: { summary: 'Obter configuracoes do usuario' }, put: { summary: 'Atualizar configuracoes' } },
  },
};
