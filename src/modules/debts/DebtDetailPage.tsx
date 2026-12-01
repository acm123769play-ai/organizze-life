import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CreditCard, Edit2, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  IconButton,
  Input,
  Modal,
  MoneyInput,
  PageHeader,
  ProgressBar,
  SectionTitle,
  Spinner,
  StatCard,
  useAction,
  useConfirm,
} from '@/components/ui';
import { create, remove, removeMany, transaction, update, useItem, useList } from '@/data/api';
import { useFormat } from '@/context/settings';
import { isValidISODate, today } from '@/lib/dates';
import { computeDebt, DEBT_STATUS_LABEL, monthsToPayoff, upcomingInstallments } from '@/lib/debts';
import type { Debt, DebtPayment } from '@/types';
import { DebtModal } from './DebtModal';
import { STATUS_TONE } from './DebtsPage';

export default function DebtDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { money, date: fmtDate } = useFormat();
  const confirm = useConfirm();
  const run = useAction();

  const debt = useItem('debts', id);
  const allPayments = useList('debtPayments');
  const categories = useList('categories');
  const accounts = useList('accounts');

  const [editOpen, setEditOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);

  const payments = useMemo(
    () => (allPayments ?? []).filter((p) => p.debtId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [allPayments, id],
  );

  const computed = useMemo(() => (debt ? computeDebt(debt, payments) : null), [debt, payments]);

  const schedule = useMemo(() => {
    if (!debt || !computed) return [];
    return upcomingInstallments(debt, computed, '0000-01-01', '9999-12-31').slice(0, 12);
  }, [debt, computed]);

  if (debt === undefined || allPayments === undefined || categories === undefined || accounts === undefined) {
    return <Spinner />;
  }

  if (!debt || !computed) {
    return (
      <Card>
        <EmptyState
          icon={CreditCard}
          title="Dívida não encontrada"
          message="Esta dívida pode ter sido excluída."
          action={<Button onClick={() => navigate('/debts')}>Voltar às dívidas</Button>}
        />
      </Card>
    );
  }

  const todayISO = today();
  const mLeft = monthsToPayoff(computed.outstanding, debt.installmentAmount, debt.interestRate);
  const payoffDisplay =
    computed.status === 'paid'
      ? computed.payoffDate
        ? fmtDate(computed.payoffDate)
        : 'Quitada'
      : !Number.isFinite(mLeft)
        ? 'Parcela não cobre os juros'
        : computed.payoffDate
          ? fmtDate(computed.payoffDate)
          : '-';

  const handleDeleteDebt = async () => {
    const ok = await confirm({
      title: `Excluir "${debt.creditor}"?`,
      message: 'Isso removerá a dívida e todo o histórico de pagamentos.',
    });
    if (!ok) return;
    const linkedTxIds = payments.map((p) => p.transactionId).filter((x): x is string => !!x);
    let deleteLinked = false;
    if (linkedTxIds.length > 0) {
      deleteLinked = await confirm({
        title: 'Excluir também as despesas em Finanças?',
        message: `${linkedTxIds.length} lançamento(s) de despesa foram criados em Finanças para esta dívida.`,
        confirmLabel: 'Excluir lançamentos também',
      });
    }
    await run(async () => {
      await transaction(['debts', 'debtPayments', 'transactions'], async () => {
        await removeMany('debtPayments', payments.map((p) => p.id));
        if (deleteLinked) await removeMany('transactions', linkedTxIds);
        await remove('debts', debt.id);
      });
      navigate('/debts', { replace: true });
    }, 'Dívida excluída');
  };

  const handleDeletePayment = async (p: DebtPayment) => {
    const ok = await confirm({ title: 'Excluir pagamento?', message: `Remover pagamento de ${money(p.amount)}?` });
    if (!ok) return;
    let deleteLinked = false;
    if (p.transactionId) {
      deleteLinked = await confirm({
        title: 'Excluir também a despesa vinculada em Finanças?',
        message: 'Existe uma despesa correspondente registrada em Finanças.',
        confirmLabel: 'Excluir despesa também',
      });
    }
    await run(async () => {
      await remove('debtPayments', p.id);
      if (deleteLinked && p.transactionId) {
        await remove('transactions', p.transactionId).catch(() => {});
      }
    }, 'Pagamento removido');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={debt.creditor}
        subtitle={
          <span className="inline-flex items-center gap-2">
            {debt.description && <span>{debt.description}</span>}
            <Badge tone={STATUS_TONE[computed.status]}>{DEBT_STATUS_LABEL[computed.status]}</Badge>
          </span>
        }
        back="/debts"
        actions={
          <div className="flex flex-wrap gap-2">
            {computed.outstanding > 0 && (
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => setPayOpen(true)}>
                Registrar pagamento
              </Button>
            )}
            <Button variant="secondary" icon={<Edit2 className="h-4 w-4" />} onClick={() => setEditOpen(true)}>
              Editar
            </Button>
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => void handleDeleteDebt()}>
              Excluir
            </Button>
          </div>
        }
      />

      <Card className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">Progresso de quitação</span>
          <span className="font-semibold text-slate-900">{computed.progress}%</span>
        </div>
        <ProgressBar
          value={computed.progress}
          tone={computed.status === 'paid' ? 'positive' : computed.status === 'overdue' ? 'negative' : 'brand'}
        />
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Saldo devedor" value={money(computed.outstanding)} tone={computed.outstanding > 0 ? 'negative' : 'positive'} />
        <StatCard label="Total pago" value={money(computed.totalPaid)} tone="positive" />
        <StatCard label="Parcelas" value={`${computed.paidInstallments} / ${debt.totalInstallments}`} />
        <StatCard label="Previsão de quitação" value={payoffDisplay} hint={debt.interestRate ? `${debt.interestRate}% / mês` : 'Sem juros'} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div>
          <SectionTitle>Histórico de pagamentos</SectionTitle>
          <Card>
            {payments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">Nenhum pagamento registrado ainda.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 tabular">{money(p.amount)}</p>
                      <p className="truncate text-xs text-slate-400">
                        {fmtDate(p.date)}
                        {p.note ? ` · ${p.note}` : ''}
                      </p>
                    </div>
                    <IconButton label="Excluir pagamento" size="sm" tone="danger" onClick={() => void handleDeletePayment(p)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div>
          <SectionTitle>Próximas parcelas</SectionTitle>
          <Card>
            {schedule.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">Todas as parcelas foram pagas.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {schedule.map((inst) => {
                  const overdue = inst.date < todayISO;
                  return (
                    <div key={inst.n} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-sm">
                      <span className={overdue ? 'font-medium text-negative' : 'text-slate-700'}>
                        Parcela {inst.n}/{debt.totalInstallments} · {fmtDate(inst.date)}
                        {overdue && ' (Atrasada)'}
                      </span>
                      <span className="font-medium tabular text-slate-900">{money(inst.amount)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {debt.notes && (
        <Card>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Observações</h3>
          <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">{debt.notes}</p>
        </Card>
      )}

      {editOpen && <DebtModal initial={debt} onClose={() => setEditOpen(false)} />}
      {payOpen && (
        <PaymentModal
          debt={debt}
          outstanding={computed.outstanding}
          debtCategoryId={
            categories.find((c) => c.kind === 'expense' && (c.name.toLowerCase() === 'dívidas' || c.name.toLowerCase() === 'debts'))?.id ?? null
          }
          defaultAccountId={accounts.find((a) => !a.archived)?.id ?? null}
          onClose={() => setPayOpen(false)}
        />
      )}
    </div>
  );
}

function PaymentModal({
  debt,
  outstanding,
  debtCategoryId,
  defaultAccountId,
  onClose,
}: {
  debt: Debt;
  outstanding: number;
  debtCategoryId: string | null;
  defaultAccountId: string | null;
  onClose: () => void;
}) {
  const run = useAction();
  const defaultAmt = Math.min(debt.installmentAmount, outstanding);
  const [amount, setAmount] = useState<number | null>(defaultAmt);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [recordExpense, setRecordExpense] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!amount || amount <= 0) return setError('O valor deve ser maior que zero.');
    if (amount > outstanding) return setError('O pagamento não pode ser maior que o saldo devedor.');
    if (!isValidISODate(date)) return setError('Digite uma data válida.');

    const ok = await run(async () => {
      await transaction(['debtPayments', 'transactions'], async () => {
        const payment = await create('debtPayments', {
          debtId: debt.id,
          amount,
          date,
          note: note.trim() || undefined,
          transactionId: null,
        });
        if (recordExpense) {
          const tx = await create('transactions', {
            type: 'expense',
            description: `Pagamento de dívida - ${debt.creditor}`,
            amount,
            date,
            categoryId: debtCategoryId,
            subcategoryId: null,
            accountId: defaultAccountId,
            paymentMethod: 'pix',
            paid: true,
            debtPaymentId: payment.id,
          });
          await update('debtPayments', payment.id, { transactionId: tx.id });
        }
      });
      return true;
    }, 'Pagamento registrado');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Registrar pagamento" size="sm">
      <form onSubmit={submit} className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setAmount(defaultAmt)}>
            Pagar parcela
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setAmount(outstanding)}>
            Quitar saldo total
          </Button>
        </div>
        <MoneyInput label="Valor" value={amount} onChange={setAmount} autoFocus />
        <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Checkbox checked={recordExpense} onChange={setRecordExpense} label="Lançar também como despesa em Finanças" />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Salvar pagamento</Button>
        </div>
      </form>
    </Modal>
  );
}
