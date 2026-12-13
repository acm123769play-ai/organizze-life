import { useMemo, useState, type FormEvent } from 'react';
import { Archive, CheckCircle2, ChevronLeft, ChevronRight, CreditCard as CreditCardIcon, Edit2, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ColorDot,
  ColorPicker,
  EmptyState,
  IconButton,
  Input,
  Modal,
  MoneyInput,
  ProgressBar,
  Select,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, update } from '@/data/api';
import { useFormat } from '@/context/settings';
import { PALETTE } from '@/lib/constants';
import { currentMonthKey, isValidISODate, shiftMonthKey, today } from '@/lib/dates';
import { computeCardSummary } from '@/lib/finance';
import type { Account, CreditCard, CreditCardInvoice, Transaction } from '@/types';

const STATUS_LABEL = {
  open: 'Aberta',
  closed: 'Fechada',
  paid: 'Paga',
} as const;

const STATUS_TONE = {
  open: 'brand',
  closed: 'warn',
  paid: 'positive',
} as const;

export function CreditCardsTab({
  cards,
  invoices,
  transactions,
  accounts,
}: {
  cards: CreditCard[];
  invoices: CreditCardInvoice[];
  transactions: Transaction[];
  accounts: Account[];
}) {
  const { money, date: fmtDate, month } = useFormat();
  const run = useAction();
  const confirm = useConfirm();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [payingCard, setPayingCard] = useState<{ card: CreditCard; amount: number; existingInvoice?: CreditCardInvoice; txIds: string[] } | null>(null);

  const openNew = () => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      name: '',
      institution: '',
      brand: '',
      creditLimit: 0,
      closingDay: 10,
      dueDay: 17,
      color: PALETTE[1],
      archived: false,
    });
    setModalOpen(true);
  };

  const handleDelete = async (c: CreditCard) => {
    const ok = await confirm({
      title: `Excluir cartão "${c.name}"?`,
      message: 'Os lançamentos históricos permanecem em Finanças, mas o cartão e suas faturas serão removidos.',
    });
    if (!ok) return;
    await run(() => remove('creditCards', c.id), 'Cartão excluído');
  };

  const summaries = useMemo(
    () =>
      cards.map((card) => ({
        card,
        summary: computeCardSummary(card, transactions, invoices, selectedMonth),
      })),
    [cards, transactions, invoices, selectedMonth],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconButton label="Mês anterior" onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}>
            <ChevronLeft className="h-5 w-5" />
          </IconButton>
          <span className="min-w-[140px] text-center text-sm font-semibold capitalize text-slate-800 dark:text-slate-100">
            Fatura: {month(selectedMonth)}
          </span>
          <IconButton label="Próximo mês" onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}>
            <ChevronRight className="h-5 w-5" />
          </IconButton>
        </div>

        <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
          Novo cartão
        </Button>
      </div>

      {cards.length === 0 ? (
        <Card>
          <EmptyState
            icon={CreditCardIcon}
            title="Nenhum cartão de crédito cadastrado"
            message="Cadastre seus cartões para acompanhar limite disponível, fechamento, faturas e evitar dupla contagem."
            action={<Button onClick={openNew}>Cadastrar cartão</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {summaries.map(({ card, summary }) => (
            <Card key={card.id} className={`space-y-4 ${card.archived ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ColorDot color={card.color} />
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{card.name}</h3>
                    <p className="text-xs text-slate-400">
                      {[card.institution, card.brand, `Fecha dia ${card.closingDay}`, `Vence dia ${card.dueDay}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Badge tone={STATUS_TONE[summary.invoiceStatus]}>{STATUS_LABEL[summary.invoiceStatus]}</Badge>
                  <IconButton
                    label={card.archived ? 'Desarquivar' : 'Arquivar'}
                    size="sm"
                    onClick={() => void run(() => update('creditCards', card.id, { archived: !card.archived }))}
                  >
                    <Archive className="h-4 w-4" />
                  </IconButton>
                  <IconButton
                    label="Editar cartão"
                    size="sm"
                    onClick={() => {
                      setEditing(card);
                      setModalOpen(true);
                    }}
                  >
                    <Edit2 className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Excluir cartão" size="sm" tone="danger" onClick={() => void handleDelete(card)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>

              {/* Limite */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Limite utilizado ({summary.utilizationPct}%)</span>
                  <span className="font-medium tabular text-slate-700 dark:text-slate-200">
                    {money(summary.usedLimit)} / {money(card.creditLimit)}
                  </span>
                </div>
                <ProgressBar
                  value={summary.utilizationPct}
                  tone={summary.utilizationPct >= 90 ? 'negative' : summary.utilizationPct >= 70 ? 'warn' : 'brand'}
                />
                <p className="text-xs text-slate-400">Disponível: {money(summary.availableLimit)}</p>
              </div>

              {/* Resumo da fatura do mes */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <div>
                  <p className="text-xs text-slate-500">Fatura de {month(selectedMonth)}</p>
                  <p className="text-lg font-semibold tabular text-slate-900 dark:text-slate-50">{money(summary.invoiceTotal)}</p>
                </div>
                {summary.invoiceTotal > 0 && summary.invoiceStatus !== 'paid' && (
                  <Button
                    size="sm"
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    onClick={() =>
                      setPayingCard({
                        card,
                        amount: summary.invoiceRemaining,
                        existingInvoice: summary.invoiceRecord,
                        txIds: summary.invoiceTransactions.map((t) => t.id),
                      })
                    }
                  >
                    Pagar fatura
                  </Button>
                )}
              </div>

              {/* Compras da fatura */}
              {summary.invoiceTransactions.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {summary.invoiceTransactions.slice(0, 6).map((t) => (
                    <div key={t.id} className="flex items-center justify-between py-2 text-xs">
                      <div className="min-w-0 pr-2">
                        <p className="truncate font-medium text-slate-700 dark:text-slate-200">{t.description}</p>
                        <p className="text-slate-400">{fmtDate(t.date)}</p>
                      </div>
                      <span className="shrink-0 font-semibold tabular text-slate-800 dark:text-slate-100">{money(t.amount)}</span>
                    </div>
                  ))}
                  {summary.invoiceTransactions.length > 6 && (
                    <p className="pt-2 text-center text-xs text-slate-400">
                      +{summary.invoiceTransactions.length - 6} compra(s) nesta fatura
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Nenhuma compra vinculada a este cartão neste mês.</p>
              )}
            </Card>
          ))}
        </div>
      )}

      {modalOpen && editing && (
        <CreditCardModal
          initial={editing}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}

      {payingCard && (
        <PayInvoiceModal
          card={payingCard.card}
          month={selectedMonth}
          amount={payingCard.amount}
          existingInvoice={payingCard.existingInvoice}
          txIds={payingCard.txIds}
          accounts={accounts}
          onClose={() => setPayingCard(null)}
        />
      )}
    </div>
  );
}

function CreditCardModal({ initial, onClose }: { initial: CreditCard; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();

  const [name, setName] = useState(initial.name);
  const [institution, setInstitution] = useState(initial.institution ?? '');
  const [brand, setBrand] = useState(initial.brand ?? '');
  const [creditLimit, setCreditLimit] = useState<number | null>(initial.creditLimit);
  const [closingDay, setClosingDay] = useState(String(initial.closingDay));
  const [dueDay, setDueDay] = useState(String(initial.dueDay));
  const [color, setColor] = useState(initial.color);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Digite o nome do cartão.');
    if (creditLimit === null || creditLimit < 0) return setError('Informe um limite válido.');
    const closeD = Number(closingDay);
    const dueD = Number(dueDay);
    if (!Number.isInteger(closeD) || closeD < 1 || closeD > 31) return setError('Dia de fechamento deve estar entre 1 e 31.');
    if (!Number.isInteger(dueD) || dueD < 1 || dueD > 31) return setError('Dia de vencimento deve estar entre 1 e 31.');

    const payload = {
      name: name.trim(),
      institution: institution.trim() || undefined,
      brand: brand.trim() || undefined,
      creditLimit,
      closingDay: closeD,
      dueDay: dueD,
      color,
      archived: !!initial.archived,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('creditCards', payload);
        else await update('creditCards', initial.id, payload);
        return true;
      },
      isNew ? 'Cartão cadastrado' : 'Cartão atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo cartão de crédito' : 'Editar cartão'} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome do cartão" placeholder="Ex.: Nubank Platinum" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Banco / Instituição" value={institution} onChange={(e) => setInstitution(e.target.value)} />
          <Input label="Bandeira" placeholder="Visa, Master..." value={brand} onChange={(e) => setBrand(e.target.value)} />
        </div>
        <MoneyInput label="Limite total" value={creditLimit} onChange={setCreditLimit} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Dia fechamento" type="number" min={1} max={31} value={closingDay} onChange={(e) => setClosingDay(e.target.value)} />
          <Input label="Dia vencimento" type="number" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
        </div>
        <ColorPicker label="Cor" value={color} onChange={setColor} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Cadastrar' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function PayInvoiceModal({
  card,
  month,
  amount,
  existingInvoice,
  txIds,
  accounts,
  onClose,
}: {
  card: CreditCard;
  month: string;
  amount: number;
  existingInvoice?: CreditCardInvoice;
  txIds: string[];
  accounts: Account[];
  onClose: () => void;
}) {
  const run = useAction();
  const [accountId, setAccountId] = useState(accounts.find((a) => !a.archived)?.id ?? '');
  const [payAmount, setPayAmount] = useState<number | null>(amount);
  const [date, setDate] = useState(today());
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!payAmount || payAmount <= 0) return setError('Digite um valor maior que zero.');
    if (!isValidISODate(date)) return setError('Digite uma data válida.');
    if (!accountId) return setError('Selecione a conta pagadora.');

    const ok = await run(async () => {
      // Lanca o pagamento da fatura marcando isInvoicePayment=true (debita conta sem duplicar despesa em relatorios)
      const paymentTx = await create('transactions', {
        type: 'expense',
        description: `Pagamento fatura ${card.name} (${month})`,
        amount: payAmount,
        date,
        accountId,
        creditCardId: card.id,
        invoiceMonth: month,
        isInvoicePayment: true,
        paymentMethod: 'pix',
        paid: true,
      });

      const fullPaid = payAmount >= amount;
      if (existingInvoice) {
        await update('creditCardInvoices', existingInvoice.id, {
          status: fullPaid ? 'paid' : 'closed',
          paidAmount: (existingInvoice.paidAmount ?? 0) + payAmount,
          paidAt: date,
          paymentTransactionId: paymentTx.id,
        });
      } else {
        await create('creditCardInvoices', {
          cardId: card.id,
          month,
          status: fullPaid ? 'paid' : 'closed',
          paidAmount: payAmount,
          paidAt: date,
          paymentTransactionId: paymentTx.id,
        });
      }

      if (fullPaid) {
        for (const id of txIds) {
          await update('transactions', id, { paid: true });
        }
      }
      return true;
    }, 'Pagamento de fatura registrado');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={`Pagar fatura (${card.name})`} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-slate-500">
          O valor será debitado da conta escolhida e não será contado duas vezes nos relatórios de despesas.
        </p>
        <MoneyInput label="Valor pago" value={payAmount} onChange={setPayAmount} autoFocus />
        <Input label="Data do pagamento" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Select
          label="Conta pagadora"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          options={accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name }))}
        />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Confirmar pagamento</Button>
        </div>
      </form>
    </Modal>
  );
}
