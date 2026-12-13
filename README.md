# Organizze Life

Plataforma completa de gestão de vida pessoal em português do Brasil (pt-BR), unificando finanças, dívidas, rotina e tarefas, agenda, estudos, metas, hábitos, notas, biblioteca de prompts, relatórios e assistente de IA.

## Arquitetura

- **Front-end (`src/`)**: React 18, TypeScript, Vite 5, Tailwind CSS (modo claro e escuro), TanStack Query, Zod, Recharts, Lucide Icons e PWA instalável (`vite-plugin-pwa`).
- **Back-end (`server/`)**: API REST modular versionada (`/api/v1/*`) em Node.js, TypeScript e Express com padrão Controller / Service / Repository, validação Zod, Helmet, CORS, rate-limit, logs estruturados JSON, agendador de rotinas e documentação interativa Swagger/OpenAPI (`/api/v1/docs`).
- **Banco de Dados e Autenticação (`supabase/`)**: PostgreSQL no Supabase com Supabase Auth (JWT) e Row Level Security (RLS por `user_id`) em todas as tabelas.

## Configuração de Ambiente

### Front-end (`.env.local`)
Copie `.env.example` para `.env.local` e preencha:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key
VITE_API_URL=http://localhost:3001/api/v1
```

### Back-end (`server/.env`)
Copie `server/.env.example` para `server/.env` e preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY`.

## Migrações do Banco de Dados (Supabase)

Execute os scripts no **SQL Editor** do Supabase na seguinte ordem:
1. `supabase/schema.sql` (esquema base: 17 tabelas com RLS).
2. `supabase/migrations/002_platform_expansion.sql` (expansão completa: cartões de crédito, faturas, orçamentos, transferências, metas financeiras, tarefas, rotinas, hábitos, flashcards, idiomas, pastas/notas, IA, notificações e trilha de auditoria).

## Como Executar em Desenvolvimento

```bash
# Instalar dependencias do front-end
npm install

# Instalar dependencias do back-end
cd server && npm install && cd ..

# Iniciar API REST (/api/v1 + Swagger em /api/v1/docs)
cd server && npm run dev

# Em outro terminal, iniciar o front-end (Vite)
npm run dev
```

## Testes e Build

```bash
# Front-end: verificacao de tipos, testes unitarios e build PWA
npm run typecheck
npm test
npm run build

# Back-end: verificacao de tipos, build e testes de integracao (Supertest)
cd server
npm run typecheck
npm run build
npm test
```

## Endpoints Principais da API (`/api/v1`)

- `GET /api/v1/health`: status do servidor e configuração do banco.
- `GET /api/v1/docs`: documentação interativa Swagger UI.
- `GET /api/v1/auth/me`: validação da sessão JWT.
- `GET /api/v1/dashboard`: resumo consolidado real de todos os módulos.
- `GET /api/v1/reports/summary`: relatório consolidado por período.
- `GET /api/v1/ai/status` e `POST /api/v1/ai/interpret`: provedor e interpretação de comandos em português.
- CRUD completo paginado, filtrado e validado com Zod: `/accounts`, `/categories`, `/transactions`, `/credit-cards`, `/invoices`, `/budgets`, `/transfers`, `/financial-goals`, `/debts`, `/debt-payments`, `/tasks`, `/routines`, `/routine-logs`, `/calendar`, `/study-plans`, `/subjects`, `/topics`, `/study-sessions`, `/study-schedules`, `/assessments`, `/flashcards`, `/languages`, `/goals`, `/habits`, `/habit-logs`, `/note-folders`, `/notes`, `/prompts`, `/work-tasks`, `/work-time-entries`, `/notifications`, `/settings`.

## Status das Fases

- **Fase 1 (Concluída)**: Fundação, migração SQL completa (`002_platform_expansion.sql`), centralização da camada de dados, back-end REST modular `/api/v1` com Swagger e testes Supertest, Design System v2 (modo escuro, sidebar recolhível, busca global Ctrl+K, central de alertas, menu mobile de 5 botões + gaveta "Mais", componentes Skeleton/Breadcrumb/Pagination/Tooltip/DropdownMenu), TanStack Query, cliente HTTP e páginas LGPD.
- **Fase 2 (Concluída)**: Cartões de crédito e faturas (fechamento automático e pagamento sem dupla contagem), transferências entre contas, extrato com conciliação de saldo, detecção de lançamentos duplicados, orçamentos por categoria com alertas, metas financeiras com projeção, simulador de quitação de dívidas (Avalanche, Bola de Neve e Prioridade Manual) e Dashboard Executivo unificado com widgets personalizáveis.
- **Fase 3 (Concluída)**: Rotina e Tarefas (`/tasks`: Lista, Quadro Kanban, Matriz de Eisenhower com arrastar e soltar, Rotinas diárias e Pomodoro), Hábitos (`/habits`: sim/não e numéricos, ofensivas, consistência semanal e calendário mensal) e Agenda unificada (`/calendar`: visão Agenda, detecção de conflitos de horário e exportação `.ics`).
- **Fase 4 (Concluída)**: Estudos avançado (Flashcards com repetição espaçada e registro de Idiomas), Biblioteca de Prompts (`/prompts`: variáveis dinâmicas `{{...}}`, favoritos, histórico de versões e importação/exportação JSON) e Notas e Documentos (`/notes`: pastas, Markdown, modelos rápidos, arquivo, lixeira com restauração e vínculos).
- **Fase 5 (Concluída)**: Assistente Pessoal de IA (`/ai`: comandos em português com confirmação antes de gravar, análises financeiras/produtividade/estudos, permissões granulares e entrada por voz quando suportada).
- **Fase 6 (Concluída)**: Central Unificada de Relatórios (`/reports`: patrimônio líquido, taxa de poupança, comparativo financeiro, tarefas, estudos, metas e hábitos com exportação CSV, Excel `.xls`, impressão/PDF e alertas no navegador).
- **Fase 7 (Concluída)**: Docker (`Dockerfile`, `server/Dockerfile`, `docker-compose.yml`), pipeline CI/CD (`.github/workflows/ci.yml`), documentação e publicação em produção na Vercel.
