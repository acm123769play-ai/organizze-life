import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDays, addYears, format, parseISO } from 'date-fns';
import { Copy, Trash2 } from 'lucide-react';
import { Button, Input, Modal, MoneyInput, Select, Textarea, Toggle, useAction } from '@/components/ui';
import { bulkCreate, create, update } from '@/data/api';
import { useCategories } from '@/hooks/useCategories';
import { PAYMENT_METHODS } from '@/lib/constants';
import { addMonthsISO, isValidISODate, today } from '@/lib/dates';
import { uid } from '@/lib/id';
import { splitAmount } from '@/lib/money';
import type { Account, PaymentMethod, Transaction, TransactionType } from '@/types';

type RepeatMode = 'once' | 'recurring' | 'installments';
type Frequency = 'weekly' | 'monthly' | 'yearly';

export function TransactionModal({
  initial,
  accounts,
  onClose,
  onDuplicate,
  onDelete,
}: {
  initial: Partial<Transaction> & { type: TransactionType };
  accounts: Account[];
  onClose: () => void;
  onDuplicate?: (t: Transaction) => void;
  onDelete?: (t: Transaction) => void;
}) {
  const isNew = !initial.id;
  const run = useAction();

  const [type, setType] = useState<TransactionType>(initial.type);
  const [description, setDescription] = useState(initial.description ?? '');
  const [amount, setAmount] = useState<number | null>(initial.amount ?? null);
  const [date, setDate] = useState(initial.date ?? today());
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? '');
  const [subcategoryId, setSubcategoryId] = useState(initial.subcategoryId ?? '');
  const [accountId, setAccountId] = useState(initial.accountId ?? accounts.find((a) => !a.archived)?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initial.paymentMethod ?? 'pix');
  const [paid, setPaid] = useState<boolean>(initial.paid ?? date <= today());
  const [notes, setNotes] = useState(initial.notes ?? '');

  const [repeat, setRepeat] = useState<RepeatMode>('once');
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [count, setCount] = useState('2');
  const [error, setError] = useState<string | null>(null);

  const { parents, childrenOf } = useCategories(type);
  const subcategories = useMemo(() => (categoryId ? childrenOf(categoryId) : []), [categoryId, childrenOf]);

  const onTypeChange = (next: TransactionType) => {
    setType(next);
    setCategoryId('');
    setSubcategoryId('');
  };

  const onDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (isNew && isValidISODate(nextDate)) {
      setPaid(nextDate <= today());
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!description.trim()) return setError('Digite uma descrição.');
    if (!amount || amount <= 0) return setError('Digite um valor maior que zero.');
    if (!isValidISODate(date)) return setError('Digite uma data válida.');

    const basePayload = {
      type,
      description: description.trim(),
      amount,
      date,
      categoryId: categoryId || null,
      subcategoryId: subcategoryId || null,
      accountId: accountId || null,
      paymentMethod,
      paid,
      notes: notes.trim() || undefined,
    };

    if (!isNew && initial.id) {
      const ok = await run(async () => {
        await update('transactions', initial.id!, basePayload);
        return true;
      }, 'Movimentação atualizada');
      if (ok) onClose();
      return;
    }

    if (repeat === 'once') {
      const ok = await run(() => create('transactions', basePayload), 'Movimentação adicionada');
      if (ok !== undefined) onClose();
      return;
    }

    const n = Number(count);
    if (!Number.isInteger(n) || n < 2 || n > 120) {
      return setError('A quantidade deve ficar entre 2 e 120.');
    }

    const groupId = uid();

    if (repeat === 'recurring') {
      const rows = Array.from({ length: n }, (_, i) => {
        const d =
          i === 0
            ? date
            : frequency === 'weekly'
              ? format(addDays(parseISO(date), i * 7), 'yyyy-MM-dd')
              : frequency === 'yearly'
                ? format(addYears(parseISO(date), i), 'yyyy-MM-dd')
                : addMonthsISO(date, i);
        return {
          ...basePayload,
          date: d,
          paid: i === 0 ? paid : false,
          groupId,
          groupKind: 'recurring' as const,
          groupIndex: i + 1,
          groupTotal: n,
        };
      });
      const ok = await run(() => bulkCreate('transactions', rows), `${n} movimentações recorrentes criadas`);
      if (ok !== undefined) onClose();
      return;
    }

    // Parcelado: valor total dividido em n meses
    const parts = splitAmount(amount, n);
    const rows = parts.map((part, i) => {
      const d = i === 0 ? date : addMonthsISO(date, i);
      return {
        ...basePayload,
        description: `${description.trim()} (${i + 1}/${n})`,
        amount: part,
        date: d,
        paid: i === 0 ? paid : false,
        groupId,
        groupKind: 'installment' as const,
        groupIndex: i + 1,
        groupTotal: n,
      };
    });
    const ok = await run(() => bulkCreate('transactions', rows), `${n} parcelas adicionadas`);
    if (ok !== undefined) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova movimentação' : 'Editar movimentação'}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Button variant={type === 'expense' ? 'danger' : 'secondary'} onClick={() => onTypeChange('expense')}>
            Despesa
          </Button>
          <Button variant={type === 'income' ? 'success' : 'secondary'} onClick={() => onTypeChange('income')}>
            Receita
          </Button>
        </div>

        {!isNew && initial.groupKind && (
          <p className="rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-800">
            {initial.groupKind === 'installment' ? 'Parcela' : 'Recorrência'} {initial.groupIndex}/{initial.groupTotal} (editando apenas este item)
          </p>
        )}

        <Input label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} autoFocus />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MoneyInput
            label={isNew && repeat === 'installments' ? 'Valor total' : 'Valor'}
            value={amount}
            onChange={setAmount}
          />
          <Input label="Data" type="date" value={date} onChange={(e) => onDateChange(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Select
              label="Categoria"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setSubcategoryId('');
              }}
              placeholder="Selecione..."
              options={parents.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Link to="/settings?tab=categories" className="mt-1 inline-block text-xs text-brand-700 hover:underline">
              Gerenciar categorias
            </Link>
          </div>
          <Select
            label="Subcategoria"
            value={subcategoryId}
            onChange={(e) => setSubcategoryId(e.target.value)}
            placeholder={subcategories.length ? 'Opcional' : 'Sem subcategorias'}
            disabled={subcategories.length === 0}
            options={subcategories.map((c) => ({ value: c.id, label: c.name }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Conta"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            placeholder="Nenhuma"
            options={accounts.filter((a) => !a.archived || a.id === accountId).map((a) => ({ value: a.id, label: a.name }))}
          />
          <Select
            label="Forma de pagamento"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            options={PAYMENT_METHODS}
          />
        </div>

        <Toggle checked={paid} onChange={setPaid} label={type === 'income' ? 'Recebido' : 'Pago'} />

        {isNew && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
            <Select
              label="Repetição"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as RepeatMode)}
              options={[
                { value: 'once', label: 'Única' },
                { value: 'recurring', label: 'Recorrente' },
                { value: 'installments', label: 'Parcelada' },
              ]}
            />
            {repeat !== 'once' && (
              <div className="grid grid-cols-2 gap-3">
                {repeat === 'recurring' && (
                  <Select
                    label="Frequência"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as Frequency)}
                    options={[
                      { value: 'weekly', label: 'Semanal' },
                      { value: 'monthly', label: 'Mensal' },
                      { value: 'yearly', label: 'Anual' },
                    ]}
                  />
                )}
                <Input
                  label={repeat === 'installments' ? 'Parcelas (2–120)' : 'Repetições (2–120)'}
                  type="number"
                  min={2}
                  max={120}
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />

        {error && <p className="text-xs text-negative">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {!isNew && initial.id ? (
            <div className="flex gap-1.5">
              {onDuplicate && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Copy className="h-3.5 w-3.5" />}
                  onClick={() => {
                    onClose();
                    onDuplicate(initial as Transaction);
                  }}
                >
                  Duplicar
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    onClose();
                    onDelete(initial as Transaction);
                  }}
                >
                  Excluir
                </Button>
              )}
            </div>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">{isNew ? 'Salvar' : 'Atualizar'}</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
