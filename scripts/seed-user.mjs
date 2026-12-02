import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TARGET_EMAIL = (process.env.SEED_EMAIL || 'acm123769play@gmail.com').trim().toLowerCase();
const TARGET_PASSWORD = process.env.SEED_PASSWORD || 'Organizze2026!';

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY antes de executar.');
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const uid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

const DEFAULT_CATEGORIES = [
  { kind: 'income', name: 'Salário', color: '#16a34a' },
  { kind: 'income', name: 'Freelance', color: '#0d9488' },
  { kind: 'income', name: 'Investimentos', color: '#0891b2' },
  { kind: 'income', name: 'Outras receitas', color: '#64748b' },
  { kind: 'expense', name: 'Moradia', color: '#2550eb', children: ['Aluguel', 'Contas', 'Internet'] },
  { kind: 'expense', name: 'Alimentação', color: '#ea580c', children: ['Supermercado', 'Restaurantes'] },
  { kind: 'expense', name: 'Transporte', color: '#ca8a04', children: ['Combustível', 'Transporte público'] },
  { kind: 'expense', name: 'Saúde', color: '#dc4b4b' },
  { kind: 'expense', name: 'Educação', color: '#9333ea' },
  { kind: 'expense', name: 'Lazer', color: '#db2777' },
  { kind: 'expense', name: 'Dívidas', color: '#1e3a8a' },
  { kind: 'expense', name: 'Outras despesas', color: '#64748b' },
  { kind: 'goal', name: 'Desenvolvimento pessoal', color: '#2550eb' },
  { kind: 'goal', name: 'Financeiro', color: '#16a34a' },
  { kind: 'goal', name: 'Educação', color: '#9333ea' },
  { kind: 'goal', name: 'Carreira', color: '#0891b2' },
  { kind: 'goal', name: 'Saúde e bem-estar', color: '#dc4b4b' },
  { kind: 'goal', name: 'Família e projetos', color: '#ea580c' },
  { kind: 'event', name: 'Pessoal', color: '#2550eb' },
  { kind: 'event', name: 'Trabalho', color: '#0891b2' },
  { kind: 'event', name: 'Saúde', color: '#dc4b4b' },
];

const MODULES = [
  { id: 'finance', visible: true },
  { id: 'debts', visible: true },
  { id: 'study', visible: true },
  { id: 'goals', visible: true },
  { id: 'work', visible: true },
  { id: 'calendar', visible: true },
  { id: 'settings', visible: true },
];

function addSeries(rows, months, type, description, amount, categoryName, paymentMethod) {
  for (const month of months) {
    rows.push({ month, type, description, amount, categoryName, paymentMethod });
  }
}

function buildSpreadsheetRows() {
  const rows = [];
  const m2027_01_11 = [
    '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06',
    '2027-07', '2027-08', '2027-09', '2027-10', '2027-11',
  ];
  const m2027_03_11 = m2027_01_11.slice(2);
  const m2027_04_11 = m2027_01_11.slice(3);

  addSeries(rows, m2027_03_11, 'expense', 'Aluguel', 120000, 'Moradia', 'pix');
  addSeries(rows, m2027_01_11, 'expense', 'Conta de Luz', 9000, 'Moradia', 'boleto');
  addSeries(rows, m2027_01_11, 'expense', 'Internet + Água', 17000, 'Moradia', 'boleto');
  addSeries(rows, m2027_04_11, 'expense', 'Gasolina', 25000, 'Transporte', 'debit');
  addSeries(rows, m2027_01_11, 'expense', 'Google AI PRO + Udemy', 2399, 'Educação', 'credit');

  addSeries(rows, ['2027-01', '2027-02'], 'expense', 'Caixa (cartão de crédito)', 36700, 'Dívidas', 'credit');
  addSeries(rows, ['2027-03'], 'expense', 'Caixa (cartão de crédito)', 31600, 'Dívidas', 'credit');
  addSeries(rows, ['2026-12'], 'expense', 'Nubank (cartão de crédito)', 10000, 'Dívidas', 'credit');
  addSeries(rows, ['2027-01'], 'expense', 'Mercado Pago (cartão de crédito)', 33429, 'Dívidas', 'credit');
  addSeries(rows, ['2027-02'], 'expense', 'Mercado Pago (cartão de crédito)', 66858, 'Dívidas', 'credit');
  addSeries(rows, ['2027-04'], 'expense', 'Mercado Pago (cartão de crédito)', 3498, 'Dívidas', 'credit');
  addSeries(rows, ['2027-01'], 'expense', 'Havan (cartão de crédito)', 21086, 'Dívidas', 'credit');
  addSeries(rows, ['2027-02'], 'expense', 'Havan (cartão de crédito)', 22776, 'Dívidas', 'credit');
  addSeries(rows, ['2027-04'], 'expense', 'Havan (cartão de crédito)', 11388, 'Dívidas', 'credit');
  addSeries(rows, ['2027-05', '2027-06', '2027-07', '2027-08'], 'expense', 'Havan (cartão de crédito)', 5150, 'Dívidas', 'credit');
  addSeries(rows, ['2027-09'], 'expense', 'Havan (cartão de crédito)', 1701, 'Dívidas', 'credit');
  addSeries(rows, ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08'], 'expense', 'Marisa (cartão de crédito)', 5808, 'Dívidas', 'credit');
  addSeries(rows, ['2026-12'], 'expense', 'Banco do Brasil (cartão de crédito)', 400000, 'Dívidas', 'credit');
  addSeries(rows, ['2027-01'], 'expense', 'Banco do Brasil (cartão de crédito)', 141251, 'Dívidas', 'credit');
  addSeries(rows, ['2027-02', '2027-03'], 'expense', 'Banco do Brasil (cartão de crédito)', 88002, 'Dívidas', 'credit');
  addSeries(rows, ['2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09'], 'expense', 'Banco do Brasil (cartão de crédito)', 44141, 'Dívidas', 'credit');
  addSeries(rows, ['2027-10', '2027-11'], 'expense', 'Banco do Brasil (cartão de crédito)', 8575, 'Dívidas', 'credit');

  addSeries(rows, ['2026-12'], 'income', 'Salário Unopar', 145182, 'Salário', 'transfer');
  addSeries(rows, ['2027-01'], 'income', 'Salário Unopar', 165700, 'Salário', 'transfer');
  addSeries(rows, ['2027-02'], 'income', 'Salário Unopar', 147000, 'Salário', 'transfer');
  addSeries(rows, ['2026-12'], 'income', 'Salário Ogochi', 400000, 'Salário', 'transfer');
  addSeries(rows, ['2027-01'], 'income', 'Salário Ogochi', 262500, 'Salário', 'transfer');
  addSeries(rows, ['2027-02'], 'income', 'Salário Ogochi', 281200, 'Salário', 'transfer');
  addSeries(rows, m2027_03_11, 'income', 'Salário Ogochi', 428285, 'Salário', 'transfer');
  return rows;
}

async function main() {
  const { data: listData, error: listErr } = await sb.auth.admin.listUsers({ perPage: 1000 });
  if (listErr) throw listErr;

  let user = listData.users.find((u) => (u.email || '').toLowerCase() === TARGET_EMAIL);
  let created = false;
  if (!user) {
    const { data: createData, error: createErr } = await sb.auth.admin.createUser({
      email: TARGET_EMAIL,
      password: TARGET_PASSWORD,
      email_confirm: true,
      user_metadata: { name: 'ACM' },
    });
    if (createErr) throw createErr;
    user = createData.user;
    created = true;
  }

  const userId = user.id;
  const ts = nowIso();
  console.log(`Usuário ${TARGET_EMAIL} (${created ? 'criado' : 'existente'}): ${userId}`);

  // Settings
  await sb.from('settings').upsert(
    {
      user_id: userId,
      currency: 'BRL',
      locale: 'pt-BR',
      date_format: 'dd/MM/yyyy',
      week_starts_on: 0,
      modules: MODULES,
      notifications_enabled: false,
      updated_at: ts,
    },
    { onConflict: 'user_id' },
  );

  // Categories
  let { data: cats } = await sb.from('categories').select('*').eq('user_id', userId);
  if (!cats || cats.length === 0) {
    const rows = [];
    for (const c of DEFAULT_CATEGORIES) {
      const id = uid();
      rows.push({ id, user_id: userId, name: c.name, kind: c.kind, color: c.color, parent_id: null, created_at: ts, updated_at: ts });
      for (const child of c.children || []) {
        rows.push({ id: uid(), user_id: userId, name: child, kind: c.kind, color: c.color, parent_id: id, created_at: ts, updated_at: ts });
      }
    }
    const { data: inserted, error } = await sb.from('categories').insert(rows).select('*');
    if (error) throw error;
    cats = inserted;
  }

  // Accounts
  let { data: accs } = await sb.from('accounts').select('*').eq('user_id', userId);
  if (!accs || accs.length === 0) {
    const { data: inserted, error } = await sb
      .from('accounts')
      .insert({
        id: uid(),
        user_id: userId,
        name: 'Conta principal',
        type: 'checking',
        initial_balance: 0,
        color: '#2550eb',
        archived: false,
        created_at: ts,
        updated_at: ts,
      })
      .select('*');
    if (error) throw error;
    accs = inserted;
  }

  const catByName = new Map(cats.map((c) => [`${c.kind}:${c.name.toLowerCase()}`, c.id]));
  const defaultAccId = accs.find((a) => !a.archived)?.id || accs[0]?.id || null;

  // Transactions
  const { data: existingTx } = await sb.from('transactions').select('date,type,description,amount').eq('user_id', userId);
  const existingSig = new Set((existingTx || []).map((t) => `${t.date.slice(0, 7)}|${t.type}|${t.description}|${t.amount}`));
  const txToAdd = [];
  for (const r of buildSpreadsheetRows()) {
    const sig = `${r.month}|${r.type}|${r.description}|${r.amount}`;
    if (existingSig.has(sig)) continue;
    txToAdd.push({
      id: uid(),
      user_id: userId,
      type: r.type,
      description: r.description,
      amount: r.amount,
      date: `${r.month}-05`,
      category_id: catByName.get(`${r.type}:${r.categoryName.toLowerCase()}`) || null,
      subcategory_id: null,
      account_id: defaultAccId,
      payment_method: r.paymentMethod,
      paid: false,
      notes: 'Importado da planilha 2026/2027',
      created_at: ts,
      updated_at: ts,
    });
  }
  if (txToAdd.length > 0) {
    const { error } = await sb.from('transactions').insert(txToAdd);
    if (error) throw error;
  }

  // Work Prompts
  const { data: existingPrompts } = await sb.from('work_prompts').select('title').eq('user_id', userId);
  const promptTitles = new Set((existingPrompts || []).map((p) => p.title.toLowerCase()));
  const promptsToAdd = [
    {
      id: uid(),
      user_id: userId,
      title: 'Central de ajuda no portal do cliente (Zendesk)',
      kind: 'spec',
      project: 'Portal do Cliente',
      status: 'ready',
      tags: 'zendesk, portal, formulários',
      content:
        'Central de ajuda no portal do cliente: formulários dos clientes do Zendesk diretamente pelo portal do cliente. Deve ter uma parametrização para que os administradores ou o cargo/função definidos tenham a possibilidade de criar formulários e habilitar quais tipos de usuário podem acessar ou enviar solicitações. Os formulários no momento do envio vão enviar a requisição para o Zendesk como os formulários do Zendesk já fazem, e deve ser construída uma visualização das solicitações que os clientes fazem por todos os canais via Zendesk no portal do cliente.\n\nPortal do representante em seguida no mesmo modelo.',
      created_at: ts,
      updated_at: ts,
    },
    {
      id: uid(),
      user_id: userId,
      title: 'CONECTA: formulários corporativos e service desk Zendesk',
      kind: 'spec',
      project: 'CONECTA',
      status: 'ready',
      tags: 'conecta, zendesk, service desk',
      content:
        'CONECTA: formulários corporativos via CONECTA e central de solicitações via Zendesk para chamados (service desk), usando apps no Zendesk para as demais funcionalidades.',
      created_at: ts,
      updated_at: ts,
    },
    {
      id: uid(),
      user_id: userId,
      title: 'Relatório BI para clientes (Boletos, Acessos, Horas e Cross-sell FTP)',
      kind: 'ticket',
      project: 'BI / Portal do Cliente',
      status: 'in_progress',
      tags: 'bi, relatório, ftp, cross-sell',
      content:
        'Chamado para desenvolver o relatório para os clientes:\n- Quantos boletos baixou\n- Quantos acessos realizou\n- Horas economizadas por atividade\n- Painel com produtos que comprou com cross-sell e imagens dos produtos que estão no FTP\n- Desenvolver visual bem BI.',
      created_at: ts,
      updated_at: ts,
    },
  ].filter((p) => !promptTitles.has(p.title.toLowerCase()));
  if (promptsToAdd.length > 0) {
    const { error } = await sb.from('work_prompts').insert(promptsToAdd);
    if (error) throw error;
  }

  // Work Tasks
  const { data: existingTasks } = await sb.from('work_tasks').select('title').eq('user_id', userId);
  const taskTitles = new Set((existingTasks || []).map((t) => t.title.toLowerCase()));
  const tasksToAdd = [
    {
      id: uid(),
      user_id: userId,
      title: 'Resolver chamados para apresentar na quinta e sexta-feira',
      description: 'Priorizar chamados pendentes antes das apresentações de quinta e sexta.',
      project: 'Zendesk / Service Desk',
      priority: 'high',
      due_date: '2026-12-03',
      status: 'pending',
      created_at: ts,
      updated_at: ts,
    },
    {
      id: uid(),
      user_id: userId,
      title: 'Desenvolver relatório BI de clientes (boletos, acessos, horas e cross-sell FTP)',
      description: 'Criar chamado e implementar painel BI com imagens dos produtos do FTP.',
      project: 'BI / Portal do Cliente',
      priority: 'high',
      due_date: '2026-12-03',
      status: 'in_progress',
      created_at: ts,
      updated_at: ts,
    },
  ].filter((t) => !taskTitles.has(t.title.toLowerCase()));
  if (tasksToAdd.length > 0) {
    const { error } = await sb.from('work_tasks').insert(tasksToAdd);
    if (error) throw error;
  }

  // Work Time Entries
  const { data: existingEntries } = await sb.from('work_time_entries').select('date,activity').eq('user_id', userId);
  const entrySigs = new Set((existingEntries || []).map((e) => `${e.date}|${e.activity.toLowerCase()}`));
  const entriesToAdd = [
    {
      id: uid(),
      user_id: userId,
      date: '2026-12-02',
      activity: 'Ida ao Pollen Chapecó',
      project: 'Pollen Chapecó',
      start_time: '10:00',
      end_time: '16:00',
      minutes: 360,
      created_at: ts,
      updated_at: ts,
    },
  ].filter((e) => !entrySigs.has(`${e.date}|${e.activity.toLowerCase()}`));
  if (entriesToAdd.length > 0) {
    const { error } = await sb.from('work_time_entries').insert(entriesToAdd);
    if (error) throw error;
  }

  console.log(
    `Seed concluído: ${txToAdd.length} transações, ${promptsToAdd.length} prompts, ${tasksToAdd.length} tarefas, ${entriesToAdd.length} apontamentos.`,
  );
  if (created) {
    console.log(`Senha inicial configurada para ${TARGET_EMAIL}: ${TARGET_PASSWORD}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
