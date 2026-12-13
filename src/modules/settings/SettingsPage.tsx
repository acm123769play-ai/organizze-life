import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Download, Edit2, KeyRound, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import {
  Button,
  Card,
  ColorDot,
  ColorPicker,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Segmented,
  Select,
  Spinner,
  Toggle,
  useAction,
  useConfirm,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { saveSettings, useSettings } from '@/context/settings';
import { useTheme } from '@/context/ThemeContext';
import { checkApiHealth, isApiConfigured } from '@/lib/http';
import { create, remove, update, useList } from '@/data/api';
import { exportUserBackup, parseBackupFile, restoreUserBackup } from '@/lib/backup';
import { importPersonalBase } from '@/lib/personalImport';
import { CATEGORY_KIND_LABEL, CURRENCIES, MODULES, PALETTE } from '@/lib/constants';
import { downloadTextFile, toCSV } from '@/lib/csv';
import { today } from '@/lib/dates';
import type { Category, CategoryKind, DateFormat, ModuleId, ThemeMode, TimeFormat } from '@/types';

type Tab = 'preferences' | 'categories' | 'dashboard' | 'backup' | 'profile';

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'preferences';
  const setTab = (t: Tab) => setParams({ tab: t }, { replace: true });

  return (
    <div className="space-y-5">
      <PageHeader title="Personalização e Ajustes" subtitle="Personalize categorias, preferências e backup" back="/" />

      <div className="overflow-x-auto pb-1">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'preferences', label: 'Preferências' },
            { value: 'categories', label: 'Categorias' },
            { value: 'dashboard', label: 'Tela Inicial' },
            { value: 'backup', label: 'Backup' },
            { value: 'profile', label: 'Perfil' },
          ]}
        />
      </div>

      {tab === 'preferences' && <PreferencesTab />}
      {tab === 'categories' && <CategoriesTab />}
      {tab === 'dashboard' && <DashboardTab />}
      {tab === 'backup' && <BackupTab />}
      {tab === 'profile' && <ProfileTab />}
    </div>
  );
}

function PreferencesTab() {
  const settings = useSettings();
  const { theme, setTheme } = useTheme();
  const run = useAction();
  const toast = useToast();
  const apiHealth = useQuery({
    queryKey: ['api-health'],
    queryFn: checkApiHealth,
    enabled: isApiConfigured,
    staleTime: 60_000,
    retry: false,
  });

  const onCurrency = (currency: string) => {
    const found = CURRENCIES.find((c) => c.value === currency);
    void run(() => saveSettings({ currency, locale: found?.locale ?? settings.locale }), 'Moeda atualizada');
  };

  const onTheme = (next: ThemeMode) => {
    setTheme(next);
    void run(() => saveSettings({ theme: next }), 'Tema atualizado');
  };

  const toggleNotifications = async (enabled: boolean) => {
    if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        toast.info('Notificações do navegador não foram permitidas. Os avisos no app continuam funcionando.');
      }
    }
    await run(() => saveSettings({ notificationsEnabled: enabled }), 'Preferências salvas');
  };

  return (
    <div className="max-w-xl space-y-4">
      <Card className="space-y-4">
        <Select
          label="Aparência (Tema)"
          value={theme}
          onChange={(e) => onTheme(e.target.value as ThemeMode)}
          options={[
            { value: 'light', label: 'Modo claro (padrão)' },
            { value: 'dark', label: 'Modo escuro' },
            { value: 'system', label: 'Seguir sistema' },
          ]}
        />
        <Select
          label="Moeda"
          value={settings.currency}
          onChange={(e) => onCurrency(e.target.value)}
          options={CURRENCIES.map((c) => ({ value: c.value, label: c.label }))}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Formato de data"
            value={settings.dateFormat}
            onChange={(e) => void run(() => saveSettings({ dateFormat: e.target.value as DateFormat }), 'Formato de data atualizado')}
            options={[
              { value: 'dd/MM/yyyy', label: 'DD/MM/AAAA (31/12/2026)' },
              { value: 'MM/dd/yyyy', label: 'MM/DD/AAAA (12/31/2026)' },
              { value: 'yyyy-MM-dd', label: 'AAAA-MM-DD (2026-12-31)' },
            ]}
          />
          <Select
            label="Formato de hora"
            value={settings.timeFormat ?? '24h'}
            onChange={(e) => void run(() => saveSettings({ timeFormat: e.target.value as TimeFormat }), 'Formato de hora atualizado')}
            options={[
              { value: '24h', label: '24 horas (18:30)' },
              { value: '12h', label: '12 horas (6:30 PM)' },
            ]}
          />
        </div>
        <Select
          label="Semana começa em"
          value={String(settings.weekStartsOn)}
          onChange={(e) => void run(() => saveSettings({ weekStartsOn: Number(e.target.value) as 0 | 1 }), 'Preferência salva')}
          options={[
            { value: '0', label: 'Domingo' },
            { value: '1', label: 'Segunda-feira' },
          ]}
        />
        <Toggle
          checked={!!settings.notificationsEnabled}
          onChange={(v) => void toggleNotifications(v)}
          label="Notificações do navegador para lembretes da agenda"
        />
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-brand-700 dark:text-brand-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Privacidade (LGPD) e Integração</h3>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          API REST (/api/v1):{' '}
          {isApiConfigured
            ? apiHealth.data?.status === 'ok'
              ? `Conectada (v${apiHealth.data.version})`
              : 'Configurada (servidor offline ou inacessível)'
            : 'Modo direto Supabase (defina VITE_API_URL para usar a API Express)'}
        </p>
        <div className="flex flex-wrap gap-3 text-xs font-medium text-brand-700 dark:text-brand-400">
          <Link to="/legal/privacy" className="hover:underline">
            Política de Privacidade (LGPD)
          </Link>
          <Link to="/legal/terms" className="hover:underline">
            Termos de Uso
          </Link>
        </div>
      </Card>
    </div>
  );
}

function CategoriesTab() {
  const categories = useList('categories');
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const confirm = useConfirm();
  const run = useAction();

  if (!categories) return <Spinner />;

  const list = categories.filter((c) => c.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
  const parents = list.filter((c) => !c.parentId);
  const childrenOf = (id: string) => list.filter((c) => c.parentId === id);

  const openNew = (parentId: string | null = null) => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      name: '',
      kind,
      color: PALETTE[0],
      parentId,
      description: '',
    });
    setModalOpen(true);
  };

  const handleDelete = async (c: Category) => {
    const subs = childrenOf(c.id);
    const ok = await confirm({
      title: `Excluir "${c.name}"?`,
      message: subs.length > 0 ? `Isso também excluirá ${subs.length} subcategoria(s).` : undefined,
    });
    if (!ok) return;
    await run(async () => {
      for (const s of subs) await remove('categories', s.id);
      await remove('categories', c.id);
    }, 'Categoria excluída');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={kind}
          onChange={setKind}
          options={(['expense', 'income', 'goal', 'event'] as CategoryKind[]).map((k) => ({
            value: k,
            label: CATEGORY_KIND_LABEL[k],
          }))}
        />
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => openNew(null)}>
          Nova categoria
        </Button>
      </div>

      <Card className="divide-y divide-slate-100">
        {parents.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Nenhuma categoria cadastrada.</p>
        ) : (
          parents.map((p) => {
            const subs = childrenOf(p.id);
            return (
              <div key={p.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ColorDot color={p.color} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{p.name}</p>
                      {p.description && <p className="truncate text-xs text-slate-400">{p.description}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(kind === 'expense' || kind === 'income') && (
                      <Button size="sm" variant="ghost" onClick={() => openNew(p.id)}>
                        + Sub
                      </Button>
                    )}
                    <IconButton
                      label="Editar"
                      size="sm"
                      onClick={() => {
                        setEditing(p);
                        setModalOpen(true);
                      }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(p)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>
                {subs.length > 0 && (
                  <div className="mt-2 ml-5 space-y-1.5 border-l border-slate-200 pl-3">
                    {subs.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ColorDot color={s.color} />
                          <span className="text-sm text-slate-600">{s.name}</span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <IconButton
                            label="Editar"
                            size="sm"
                            onClick={() => {
                              setEditing(s);
                              setModalOpen(true);
                            }}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </IconButton>
                          <IconButton label="Excluir" size="sm" tone="danger" onClick={() => void handleDelete(s)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </Card>

      {modalOpen && editing && (
        <CategoryModal
          initial={editing}
          parents={parents.filter((p) => p.id !== editing.id)}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function CategoryModal({
  initial,
  parents,
  onClose,
}: {
  initial: Category;
  parents: Category[];
  onClose: () => void;
}) {
  const run = useAction();
  const isNew = !initial.id;
  const [name, setName] = useState(initial.name);
  const [color, setColor] = useState(initial.color);
  const [parentId, setParentId] = useState(initial.parentId ?? '');
  const [description, setDescription] = useState(initial.description ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Digite o nome da categoria.');
    const payload = {
      name: name.trim(),
      kind: initial.kind,
      color,
      parentId: parentId || null,
      description: description.trim() || undefined,
    };
    const ok = await run(
      async () => {
        if (isNew) await create('categories', payload);
        else await update('categories', initial.id, payload);
        return true;
      },
      isNew ? 'Categoria criada' : 'Categoria atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova categoria' : 'Editar categoria'} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        {(initial.kind === 'expense' || initial.kind === 'income') && parents.length > 0 && (
          <Select
            label="Categoria principal (opcional)"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            placeholder="Nenhuma (categoria principal)"
            options={parents.map((p) => ({ value: p.id, label: p.name }))}
          />
        )}
        <Input label="Descrição (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />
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

function DashboardTab() {
  const settings = useSettings();
  const run = useAction();
  const [editingId, setEditingId] = useState<ModuleId | null>(null);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...settings.modules];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    void run(() => saveSettings({ modules: next }));
  };

  const toggle = (id: ModuleId, visible: boolean) => {
    const next = settings.modules.map((m) => (m.id === id ? { ...m, visible } : m));
    void run(() => saveSettings({ modules: next }));
  };

  const openEdit = (id: ModuleId) => {
    const def = MODULES.find((m) => m.id === id)!;
    const custom = settings.moduleLabels?.[id];
    setTitle(custom?.title ?? def.title);
    setDesc(custom?.description ?? def.description);
    setEditingId(id);
  };

  const saveLabel = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    await run(
      () =>
        saveSettings({
          moduleLabels: {
            ...settings.moduleLabels,
            [editingId]: { title: title.trim() || undefined, description: desc.trim() || undefined },
          },
        }),
      'Cartão atualizado',
    );
    setEditingId(null);
  };

  return (
    <div className="max-w-xl space-y-3">
      <p className="text-sm text-slate-500">Escolha quais módulos aparecem na tela inicial, a ordem e os títulos.</p>
      <Card className="divide-y divide-slate-100">
        {settings.modules.map((m, idx) => {
          const def = MODULES.find((d) => d.id === m.id);
          if (!def) return null;
          const custom = settings.moduleLabels?.[m.id];
          return (
            <div key={m.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{custom?.title || def.title}</p>
                <p className="truncate text-xs text-slate-400">{custom?.description || def.description}</p>
              </div>
              <div className="flex items-center gap-1">
                <IconButton label="Subir" size="sm" disabled={idx === 0} onClick={() => move(idx, -1)}>
                  <ArrowUp className="h-4 w-4" />
                </IconButton>
                <IconButton label="Descer" size="sm" disabled={idx === settings.modules.length - 1} onClick={() => move(idx, 1)}>
                  <ArrowDown className="h-4 w-4" />
                </IconButton>
                <IconButton label="Renomear" size="sm" onClick={() => openEdit(m.id)}>
                  <Edit2 className="h-4 w-4" />
                </IconButton>
                <Toggle checked={m.visible} onChange={(v) => toggle(m.id, v)} />
              </div>
            </div>
          );
        })}
      </Card>

      {editingId && (
        <Modal open onClose={() => setEditingId(null)} title="Personalizar cartão" size="sm">
          <form onSubmit={saveLabel} className="space-y-4">
            <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
            <Input label="Descrição" value={desc} onChange={(e) => setDesc(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingId(null)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function BackupTab() {
  const run = useAction();
  const confirm = useConfirm();
  const transactions = useList('transactions');
  const categories = useList('categories');
  const accounts = useList('accounts');
  const fileRef = useRef<HTMLInputElement>(null);

  const exportJson = async () => {
    const payload = await run(() => exportUserBackup(), 'Backup baixado');
    if (payload) {
      downloadTextFile(`organizze-life-backup-${today()}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    }
  };

  const exportCsv = () => {
    if (!transactions || !categories || !accounts) return;
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const accMap = new Map(accounts.map((a) => [a.id, a.name]));
    const rows = [
      ['Data', 'Tipo', 'Descrição', 'Categoria', 'Subcategoria', 'Conta', 'Pagamento', 'Status', 'Valor', 'Notas'],
      ...transactions.map((t) => [
        t.date,
        t.type === 'income' ? 'Receita' : 'Despesa',
        t.description,
        t.categoryId ? catMap.get(t.categoryId) ?? '' : '',
        t.subcategoryId ? catMap.get(t.subcategoryId) ?? '' : '',
        t.accountId ? accMap.get(t.accountId) ?? '' : '',
        t.paymentMethod,
        t.paid ? 'Pago' : 'Pendente',
        (t.amount / 100).toFixed(2),
        t.notes ?? '',
      ]),
    ];
    downloadTextFile(`organizze-transacoes-${today()}.csv`, toCSV(rows));
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const payload = parseBackupFile(text);
      const ok = await confirm({
        title: 'Restaurar backup?',
        message: 'Isso substituirá todos os dados atuais desta conta pelo conteúdo do backup.',
        confirmLabel: 'Restaurar',
      });
      if (!ok) return;
      await run(() => restoreUserBackup(payload), 'Backup restaurado');
    } catch (e) {
      await run(() => Promise.reject(e));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="max-w-xl space-y-4">
      <Card className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Backup completo (JSON)</h3>
        <p className="text-sm text-slate-500">Exporte todos os seus dados (finanças, dívidas, estudos, metas, agenda e ajustes) ou restaure um backup.</p>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Download className="h-4 w-4" />} onClick={() => void exportJson()}>
            Baixar backup
          </Button>
          <Button variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
            Restaurar backup
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
        </div>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Exportar transações (CSV)</h3>
        <p className="text-sm text-slate-500">Baixe todas as suas movimentações financeiras em uma planilha CSV.</p>
        <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportCsv}>
          Exportar CSV
        </Button>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Importar base financeira (2026/2027) e Trabalho</h3>
        <p className="text-sm text-slate-500">Carrega os lançamentos de 12/2026 a 11/2027 da planilha e os prompts/tarefas iniciais de trabalho sem duplicar itens já importados.</p>
        <Button
          variant="secondary"
          icon={<Upload className="h-4 w-4" />}
          onClick={() =>
            void run(async () => {
              const r = await importPersonalBase();
              return r;
            }, 'Base financeira e de trabalho importada')
          }
        >
          Importar base agora
        </Button>
      </Card>
    </div>
  );
}

function ProfileTab() {
  const { user, updateProfile, changePassword, sendPasswordReset, logout, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const run = useAction();

  const [name, setName] = useState(user?.name ?? '');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [delPw, setDelPw] = useState('');
  const [delOpen, setDelOpen] = useState(false);

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    await run(() => updateProfile(name), 'Perfil atualizado');
  };

  const savePw = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => {
      await changePassword(curPw, newPw);
      return true;
    }, 'Senha atualizada');
    if (ok) {
      setCurPw('');
      setNewPw('');
    }
  };

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => {
      await deleteAccount(delPw);
      return true;
    }, 'Conta excluída');
    if (ok) navigate('/register', { replace: true });
  };

  return (
    <div className="max-w-xl space-y-4">
      <Card>
        <form onSubmit={saveName} className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Conta</h3>
          <Input label="E-mail" value={user?.email ?? ''} disabled />
          <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex justify-end">
            <Button type="submit">Salvar nome</Button>
          </div>
        </form>
      </Card>

      <Card>
        <form onSubmit={savePw} className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Alterar senha</h3>
          <Input label="Senha atual" type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} />
          <Input label="Nova senha" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} hint="Pelo menos 8 caracteres, com letras e números." />
          <div className="flex justify-end">
            <Button type="submit">Atualizar senha</Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-brand-700" />
          <h3 className="text-sm font-semibold text-slate-900">Recuperação de senha</h3>
        </div>
        <p className="text-sm text-slate-500">
          Caso precise redefinir sua senha em outro dispositivo, enviaremos um link seguro para <strong>{user?.email}</strong>.
        </p>
        <div className="flex justify-end">
          <Button
            variant="secondary"
            onClick={() =>
              void run(async () => {
                if (user?.email) await sendPasswordReset(user.email);
                return true;
              }, 'Link de redefinição enviado para seu e-mail')
            }
          >
            Enviar link de redefinição
          </Button>
        </div>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="secondary"
          onClick={() => {
            void logout();
            navigate('/login');
          }}
        >
          Sair da conta
        </Button>
        <Button variant="danger" onClick={() => setDelOpen(true)}>
          Excluir conta
        </Button>
      </Card>

      <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Excluir conta?" size="sm">
        <form onSubmit={handleDelete} className="space-y-4">
          <p className="text-sm text-slate-600">Todos os seus dados salvos serão removidos permanentemente. Digite sua senha para confirmar.</p>
          <Input label="Senha" type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDelOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger">
              Excluir permanentemente
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
