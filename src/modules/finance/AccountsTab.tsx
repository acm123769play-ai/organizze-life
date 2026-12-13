import { useMemo, useState, type FormEvent } from 'react';
import { Archive, ArrowLeftRight, Edit2, FileText, Plus, Scale, Trash2, Wallet } from 'lucide-react';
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
  Select,
  useAction,
  useConfirm,
  useToast,
} from '@/components/ui';
import { create, remove, update } from '@/data/api';
import { useFormat } from '@/context/settings';
import { ACCOUNT_TYPES, PALETTE } from '@/lib/constants';
import { isValidISODate, today } from '@/lib/dates';
import { accountBalance, affectsAccountBalance } from '@/lib/finance';
import type { Account, AccountType, FinancialTransfer, Transaction } from '@/types';

export function AccountsTab({
  accounts,
  transactions,
  transfers = [],
}: {
  accounts: Account[];
  transactions: Transaction[];
  transfers?: FinancialTransfer[];
}) {
  const { money, date: fmtDate } = useFormat();
  const confirm = useConfirm();
  const run = useAction();
  const toast = useToast();
  const [editing, setEditing] = useState<Account | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [statementAcc, setStatementAcc] = useState<Account | null>(null);

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const sortedTransfers = useMemo(
    () => [...transfers].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10),
    [transfers],
  );

  const openNew = () => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      name: '',
      type: 'checking',
      initialBalance: 0,
      color: PALETTE[0],
      archived: false,
    });
    setModalOpen(true);
  };

  const handleDelete = async (acc: Account) => {
    const used =
      transactions.some((t) => t.accountId === acc.id) ||
      transfers.some((tr) => tr.fromAccountId === acc.id || tr.toAccountId === acc.id);
    if (used) {
      toast.error('Esta conta possui movimentações. Arquive-a em vez de excluir.');
      return;
    }
    const ok = await confirm({ title: `Excluir "${acc.name}"?` });
    if (!ok) return;
    await run(() => remove('accounts', acc.id), 'Conta excluída');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Os saldos atuais consideram todas as movimentações pagas e transferências até hoje.
        </p>
        <div className="flex flex-wrap gap-2">
          {activeAccounts.length >= 2 && (
            <Button variant="secondary" icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => setTransferOpen(true)}>
              Transferir
            </Button>
          )}
          <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
            Nova conta
          </Button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title="Nenhuma conta cadastrada"
            message="Adicione uma conta corrente, carteira ou poupança para acompanhar os saldos."
            action={<Button onClick={openNew}>Adicionar conta</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => {
            const bal = accountBalance(acc, transactions, undefined, transfers);
            const typeLabel = ACCOUNT_TYPES.find((t) => t.value === acc.type)?.label ?? acc.type;
            return (
              <Card key={acc.id} className={acc.archived ? 'opacity-60' : ''}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ColorDot color={acc.color} />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{acc.name}</h3>
                      <p className="text-xs text-slate-400">{typeLabel}</p>
                    </div>
                  </div>
                  {acc.archived && <Badge>Arquivada</Badge>}
                </div>
                <p className={`mt-4 text-xl font-semibold tabular ${bal >= 0 ? 'text-slate-900 dark:text-slate-50' : 'text-negative'}`}>
                  {money(bal)}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">Saldo inicial: {money(acc.initialBalance)}</p>
                <div className="mt-3 flex items-center justify-between gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <Button variant="ghost" size="sm" icon={<FileText className="h-3.5 w-3.5" />} onClick={() => setStatementAcc(acc)}>
                    Extrato
                  </Button>
                  <div className="flex items-center gap-1">
                    <IconButton
                      label={acc.archived ? 'Desarquivar' : 'Arquivar'}
                      size="sm"
                      onClick={() => void run(() => update('accounts', acc.id, { archived: !acc.archived }), acc.archived ? 'Conta desarquivada' : 'Conta arquivada')}
                    >
                      <Archive className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                      label="Editar"
                      size="sm"
                      onClick={() => {
                        setEditing(acc);
                        setModalOpen(true);
                      }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(acc)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {sortedTransfers.length > 0 && (
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-50">Transferências recentes</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedTransfers.map((tr) => (
              <div key={tr.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {accMap.get(tr.fromAccountId) ?? 'Conta'} -&gt; {accMap.get(tr.toAccountId) ?? 'Conta'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {fmtDate(tr.date)}
                    {tr.description ? ` · ${tr.description}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold tabular text-slate-800 dark:text-slate-100">{money(tr.amount)}</span>
                  <IconButton
                    label="Excluir transferência"
                    size="sm"
                    tone="danger"
                    onClick={async () => {
                      const ok = await confirm({ title: 'Excluir transferência?' });
                      if (ok) await run(() => remove('financialTransfers', tr.id), 'Transferência excluída');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {modalOpen && editing && (
        <AccountModal
          initial={editing}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}

      {transferOpen && (
        <TransferModal accounts={activeAccounts} onClose={() => setTransferOpen(false)} />
      )}

      {statementAcc && (
        <AccountStatementModal
          account={statementAcc}
          accounts={accounts}
          transactions={transactions}
          transfers={transfers}
          onClose={() => setStatementAcc(null)}
        />
      )}
    </div>
  );
}

function TransferModal({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const run = useAction();
  const [fromAccountId, setFromAccountId] = useState(accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? '');
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fromAccountId || !toAccountId) return setError('Selecione as contas de origem e destino.');
    if (fromAccountId === toAccountId) return setError('Escolha contas diferentes.');
    if (!amount || amount <= 0) return setError('Digite um valor maior que zero.');
    if (!isValidISODate(date)) return setError('Data inválida.');

    const ok = await run(async () => {
      await create('financialTransfers', {
        fromAccountId,
        toAccountId,
        amount,
        date,
        description: description.trim() || undefined,
      });
      return true;
    }, 'Transferência registrada');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Transferência entre contas" size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Select
          label="Conta de origem"
          value={fromAccountId}
          onChange={(e) => setFromAccountId(e.target.value)}
          options={accounts.map((a) => ({ value: a.id, label: a.name }))}
        />
        <Select
          label="Conta de destino"
          value={toAccountId}
          onChange={(e) => setToAccountId(e.target.value)}
          options={accounts.map((a) => ({ value: a.id, label: a.name }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label="Valor" value={amount} onChange={setAmount} />
          <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Input label="Descrição (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex: Reserva mensal" />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Transferir</Button>
        </div>
      </form>
    </Modal>
  );
}

function AccountStatementModal({
  account,
  accounts,
  transactions,
  transfers,
  onClose,
}: {
  account: Account;
  accounts: Account[];
  transactions: Transaction[];
  transfers: FinancialTransfer[];
  onClose: () => void;
}) {
  const { money, date: fmtDate } = useFormat();
  const run = useAction();
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const computedBal = accountBalance(account, transactions, undefined, transfers);
  const [reconciling, setReconciling] = useState(false);
  const [actualBalance, setActualBalance] = useState<number | null>(computedBal);

  const entries = useMemo(() => {
    const items: { id: string; date: string; label: string; delta: number; pending?: boolean }[] = [];
    for (const t of transactions) {
      if (t.accountId !== account.id || !affectsAccountBalance(t)) continue;
      items.push({
        id: `tx-${t.id}`,
        date: t.date,
        label: t.description,
        delta: t.type === 'income' ? t.amount : -t.amount,
        pending: !t.paid,
      });
    }
    for (const tr of transfers) {
      if (tr.fromAccountId === account.id) {
        items.push({
          id: `tr-out-${tr.id}`,
          date: tr.date,
          label: `Transferência para ${accMap.get(tr.toAccountId) ?? 'conta'}`,
          delta: -tr.amount,
        });
      }
      if (tr.toAccountId === account.id) {
        items.push({
          id: `tr-in-${tr.id}`,
          date: tr.date,
          label: `Transferência de ${accMap.get(tr.fromAccountId) ?? 'conta'}`,
          delta: tr.amount,
        });
      }
    }
    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  }, [account.id, transactions, transfers, accMap]);

  const handleReconcile = async (e: FormEvent) => {
    e.preventDefault();
    if (actualBalance === null) return;
    const diff = actualBalance - computedBal;
    if (diff === 0) {
      setReconciling(false);
      return;
    }
    const ok = await run(async () => {
      await create('transactions', {
        type: diff > 0 ? 'income' : 'expense',
        description: `Ajuste de conciliação (${account.name})`,
        amount: Math.abs(diff),
        date: today(),
        accountId: account.id,
        paymentMethod: 'other',
        paid: true,
        notes: 'Lançamento automático de conciliação de saldo.',
      });
      return true;
    }, 'Saldo conciliado');
    if (ok) setReconciling(false);
  };

  return (
    <Modal open onClose={onClose} title={`Extrato: ${account.name}`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div>
            <p className="text-xs text-slate-500">Saldo atual calculado</p>
            <p className={`text-lg font-semibold tabular ${computedBal >= 0 ? 'text-slate-900 dark:text-slate-50' : 'text-negative'}`}>
              {money(computedBal)}
            </p>
          </div>
          <Button variant="secondary" size="sm" icon={<Scale className="h-3.5 w-3.5" />} onClick={() => setReconciling((v) => !v)}>
            Conciliar saldo
          </Button>
        </div>

        {reconciling && (
          <form onSubmit={handleReconcile} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <MoneyInput label="Saldo real no banco" value={actualBalance} onChange={setActualBalance} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setReconciling(false)}>
                Cancelar
              </Button>
              <Button type="submit" size="sm">
                Gerar ajuste
              </Button>
            </div>
          </form>
        )}

        {entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Nenhuma movimentação registrada nesta conta.</p>
        ) : (
          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {entries.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {entry.label} {entry.pending && <Badge tone="warn">Pendente</Badge>}
                  </p>
                  <p className="text-xs text-slate-400">{fmtDate(entry.date)}</p>
                </div>
                <span className={`shrink-0 font-semibold tabular ${entry.delta >= 0 ? 'text-positive' : 'text-negative'}`}>
                  {entry.delta >= 0 ? '+' : '-'}
                  {money(Math.abs(entry.delta))}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

function AccountModal({ initial, onClose }: { initial: Account; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();
  const [name, setName] = useState(initial.name);
  const [type, setType] = useState<AccountType>(initial.type);
  const [initialBalance, setInitialBalance] = useState<number | null>(initial.initialBalance);
  const [color, setColor] = useState(initial.color);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Digite o nome da conta.');
    if (initialBalance === null) return setError('Digite um saldo inicial válido (pode ser 0).');
    const payload = { name: name.trim(), type, initialBalance, color, archived: !!initial.archived };
    const ok = await run(
      async () => {
        if (isNew) await create('accounts', payload);
        else await update('accounts', initial.id, payload);
        return true;
      },
      isNew ? 'Conta criada' : 'Conta atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova conta' : 'Editar conta'} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <Select label="Tipo" value={type} onChange={(e) => setType(e.target.value as AccountType)} options={ACCOUNT_TYPES} />
        <MoneyInput label="Saldo inicial" value={initialBalance} onChange={setInitialBalance} />
        <ColorPicker label="Cor" value={color} onChange={setColor} />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Criar' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
