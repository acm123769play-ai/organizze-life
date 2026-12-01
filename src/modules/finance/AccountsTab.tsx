import { useState, type FormEvent } from 'react';
import { Archive, Edit2, Plus, Trash2, Wallet } from 'lucide-react';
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
import { accountBalance } from '@/lib/finance';
import type { Account, AccountType, Transaction } from '@/types';

export function AccountsTab({ accounts, transactions }: { accounts: Account[]; transactions: Transaction[] }) {
  const { money } = useFormat();
  const confirm = useConfirm();
  const run = useAction();
  const toast = useToast();
  const [editing, setEditing] = useState<Account | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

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
    const used = transactions.some((t) => t.accountId === acc.id);
    if (used) {
      toast.error('Esta conta possui movimentações. Arquive-a em vez de excluir.');
      return;
    }
    const ok = await confirm({ title: `Excluir "${acc.name}"?` });
    if (!ok) return;
    await run(() => remove('accounts', acc.id), 'Conta excluída');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Os saldos atuais consideram todas as movimentações pagas até hoje.</p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
          Nova conta
        </Button>
      </div>

      {accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title="Nenhuma conta cadastrada"
            message="Adicione uma conta corrente, carteira ou cartão para acompanhar os saldos."
            action={<Button onClick={openNew}>Adicionar conta</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => {
            const bal = accountBalance(acc, transactions);
            const typeLabel = ACCOUNT_TYPES.find((t) => t.value === acc.type)?.label ?? acc.type;
            return (
              <Card key={acc.id} className={acc.archived ? 'opacity-60' : ''}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ColorDot color={acc.color} />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-slate-900">{acc.name}</h3>
                      <p className="text-xs text-slate-400">{typeLabel}</p>
                    </div>
                  </div>
                  {acc.archived && <Badge>Arquivada</Badge>}
                </div>
                <p className={`mt-4 text-xl font-semibold tabular ${bal >= 0 ? 'text-slate-900' : 'text-negative'}`}>
                  {money(bal)}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">Saldo inicial: {money(acc.initialBalance)}</p>
                <div className="mt-3 flex items-center justify-end gap-1 border-t border-slate-100 pt-2">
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
              </Card>
            );
          })}
        </div>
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
    </div>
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
