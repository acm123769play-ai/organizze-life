import { bulkCreate, listAll, transaction } from '@/data/api';
import { addDaysISO, today } from './dates';
import type { NewEntity, PaymentMethod, Transaction, WorkPrompt, WorkTask, WorkTimeEntry } from '@/types';

type RawRow = {
  month: string; // yyyy-MM
  type: 'income' | 'expense';
  description: string;
  amount: number; // cents
  categoryName: string;
  paymentMethod: PaymentMethod;
};

function addSeries(
  rows: RawRow[],
  months: string[],
  type: 'income' | 'expense',
  description: string,
  amount: number,
  categoryName: string,
  paymentMethod: PaymentMethod,
) {
  for (const month of months) {
    rows.push({ month, type, description, amount, categoryName, paymentMethod });
  }
}

function buildSpreadsheetRows(): RawRow[] {
  const rows: RawRow[] = [];
  const m2027_01_11 = [
    '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06',
    '2027-07', '2027-08', '2027-09', '2027-10', '2027-11',
  ];
  const m2027_03_11 = m2027_01_11.slice(2);
  const m2027_04_11 = m2027_01_11.slice(3);

  // Despesas fixas
  addSeries(rows, m2027_03_11, 'expense', 'Aluguel', 120000, 'Moradia', 'pix');
  addSeries(rows, m2027_01_11, 'expense', 'Conta de Luz', 9000, 'Moradia', 'boleto');
  addSeries(rows, m2027_01_11, 'expense', 'Internet + Água', 17000, 'Moradia', 'boleto');
  addSeries(rows, m2027_04_11, 'expense', 'Gasolina', 25000, 'Transporte', 'debit');
  addSeries(rows, m2027_01_11, 'expense', 'Google AI PRO + Udemy', 2399, 'Educação', 'credit');

  // Cartões de crédito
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

  // Receitas
  addSeries(rows, ['2026-12'], 'income', 'Salário Unopar', 145182, 'Salário', 'transfer');
  addSeries(rows, ['2027-01'], 'income', 'Salário Unopar', 165700, 'Salário', 'transfer');
  addSeries(rows, ['2027-02'], 'income', 'Salário Unopar', 147000, 'Salário', 'transfer');

  addSeries(rows, ['2026-12'], 'income', 'Salário Ogochi', 400000, 'Salário', 'transfer');
  addSeries(rows, ['2027-01'], 'income', 'Salário Ogochi', 262500, 'Salário', 'transfer');
  addSeries(rows, ['2027-02'], 'income', 'Salário Ogochi', 281200, 'Salário', 'transfer');
  addSeries(rows, m2027_03_11, 'income', 'Salário Ogochi', 428285, 'Salário', 'transfer');

  return rows;
}

export async function importPersonalBase(): Promise<{ txCount: number; workCount: number }> {
  const categories = await listAll('categories');
  const accounts = await listAll('accounts');
  const existingTx = await listAll('transactions');
  const existingPrompts = await listAll('workPrompts');
  const existingTasks = await listAll('workTasks');
  const existingEntries = await listAll('workTimeEntries');

  const catByName = new Map(categories.map((c) => [`${c.kind}:${c.name.toLowerCase()}`, c.id]));
  const defaultAcc = accounts.find((a) => !a.archived)?.id ?? null;

  const rawRows = buildSpreadsheetRows();
  const txToAdd: NewEntity<Transaction>[] = [];
  const existingSig = new Set(existingTx.map((t) => `${t.date.slice(0, 7)}|${t.type}|${t.description}|${t.amount}`));

  for (const r of rawRows) {
    const sig = `${r.month}|${r.type}|${r.description}|${r.amount}`;
    if (existingSig.has(sig)) continue;
    txToAdd.push({
      type: r.type,
      description: r.description,
      amount: r.amount,
      date: `${r.month}-05`,
      categoryId: catByName.get(`${r.type}:${r.categoryName.toLowerCase()}`) ?? null,
      subcategoryId: null,
      accountId: defaultAcc,
      paymentMethod: r.paymentMethod,
      paid: false,
      notes: 'Importado da planilha 2026/2027',
    });
  }

  const promptsToAdd: NewEntity<WorkPrompt>[] =
    existingPrompts.length > 0
      ? []
      : [
          {
            title: 'Central de ajuda no portal do cliente (Zendesk)',
            kind: 'spec',
            project: 'Portal do Cliente',
            status: 'ready',
            tags: 'zendesk, portal, formulários',
            content:
              'Central de ajuda no portal do cliente: formulários dos clientes do Zendesk diretamente pelo portal do cliente. Deve ter uma parametrização para que os administradores ou o cargo/função definidos tenham a possibilidade de criar formulários e habilitar quais tipos de usuário podem acessar ou enviar solicitações. Os formulários no momento do envio vão enviar a requisição para o Zendesk como os formulários do Zendesk já fazem, e deve ser construída uma visualização das solicitações que os clientes fazem por todos os canais via Zendesk no portal do cliente.\n\nPortal do representante em seguida no mesmo modelo.',
          },
          {
            title: 'CONECTA: formulários corporativos e service desk Zendesk',
            kind: 'spec',
            project: 'CONECTA',
            status: 'ready',
            tags: 'conecta, zendesk, service desk',
            content:
              'CONECTA: formulários corporativos via CONECTA e central de solicitações via Zendesk para chamados (service desk), usando apps no Zendesk para as demais funcionalidades.',
          },
          {
            title: 'Relatório BI para clientes (Boletos, Acessos, Horas e Cross-sell FTP)',
            kind: 'ticket',
            project: 'BI / Portal do Cliente',
            status: 'in_progress',
            tags: 'bi, relatório, ftp, cross-sell',
            content:
              'Chamado para desenvolver o relatório para os clientes:\n- Quantos boletos baixou\n- Quantos acessos realizou\n- Horas economizadas por atividade\n- Painel com produtos que comprou com cross-sell e imagens dos produtos que estão no FTP\n- Desenvolver visual bem BI.',
          },
        ];

  const todayISO = today();
  const tomorrowISO = addDaysISO(todayISO, 1);
  const existingTaskTitles = new Set(existingTasks.map((t) => t.title.toLowerCase()));
  const tasksToAdd: NewEntity<WorkTask>[] = [
    {
      title: 'Resolver chamados para apresentar na quinta e sexta-feira',
      description: 'Priorizar chamados pendentes antes das apresentações de quinta e sexta.',
      project: 'Zendesk / Service Desk',
      priority: 'high' as const,
      dueDate: tomorrowISO,
      status: 'pending' as const,
    },
    {
      title: 'Desenvolver relatório BI de clientes (boletos, acessos, horas e cross-sell FTP)',
      description: 'Criar chamado e implementar painel BI com imagens dos produtos do FTP.',
      project: 'BI / Portal do Cliente',
      priority: 'high' as const,
      dueDate: tomorrowISO,
      status: 'in_progress' as const,
    },
  ].filter((t) => !existingTaskTitles.has(t.title.toLowerCase()));

  const existingEntrySigs = new Set(existingEntries.map((e) => `${e.date}|${e.activity.toLowerCase()}`));
  const entriesToAdd: NewEntity<WorkTimeEntry>[] = [
    {
      date: todayISO,
      activity: 'Ida ao Pollen Chapecó',
      project: 'Pollen Chapecó',
      startTime: '10:00',
      endTime: '16:00',
      minutes: 360,
    },
  ].filter((e) => !existingEntrySigs.has(`${e.date}|${e.activity.toLowerCase()}`));

  await transaction(['transactions', 'workPrompts', 'workTasks', 'workTimeEntries'], async () => {
    if (txToAdd.length) await bulkCreate('transactions', txToAdd);
    if (promptsToAdd.length) await bulkCreate('workPrompts', promptsToAdd);
    if (tasksToAdd.length) await bulkCreate('workTasks', tasksToAdd);
    if (entriesToAdd.length) await bulkCreate('workTimeEntries', entriesToAdd);
  });

  return { txCount: txToAdd.length, workCount: promptsToAdd.length + tasksToAdd.length + entriesToAdd.length };
}
