import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  Copy,
  Download,
  Edit2,
  History,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  Textarea,
  useAction,
  useConfirm,
  useToast,
} from '@/components/ui';
import { bulkCreate, create, remove, update, useList } from '@/data/api';
import { downloadTextFile } from '@/lib/csv';
import { today } from '@/lib/dates';
import type { WorkPrompt, WorkPromptKind, WorkPromptStatus } from '@/types';

const PROMPT_CATEGORIES = [
  'Programação',
  'Finanças',
  'Produtividade',
  'Estudos',
  'Inglês',
  'Desenvolvimento Profissional',
  'Escrita',
  'Análise de Dados',
  'IA',
  'Organização Pessoal',
];

function extractVars(content: string): string[] {
  const matches = content.match(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g) ?? [];
  const names = matches.map((m) => m.replace(/\{\{|\}\}/g, '').trim());
  return Array.from(new Set(names));
}

export default function PromptsPage() {
  const run = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const prompts = useList('workPrompts');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [editing, setEditing] = useState<WorkPrompt | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [runnerPrompt, setRunnerPrompt] = useState<WorkPrompt | null>(null);
  const [historyPrompt, setHistoryPrompt] = useState<WorkPrompt | null>(null);

  const filtered = useMemo(() => {
    if (!prompts) return [];
    const q = search.trim().toLowerCase();
    return prompts
      .filter((p) => {
        if (onlyFavs && !p.favorite) return false;
        if (catFilter && (p.category || p.project) !== catFilter) return false;
        if (q) {
          const hay = `${p.title} ${p.description ?? ''} ${p.content} ${p.tags ?? ''} ${p.category ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || b.updatedAt.localeCompare(a.updatedAt));
  }, [prompts, search, catFilter, onlyFavs]);

  if (!prompts) return <Spinner />;

  const openNew = () => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      title: '',
      kind: 'prompt',
      project: 'Geral',
      category: 'Produtividade',
      content: '',
      status: 'ready',
      favorite: false,
      variables: [],
      versions: [],
      usageCount: 0,
    });
    setModalOpen(true);
  };

  const duplicatePrompt = async (p: WorkPrompt) => {
    await run(
      () =>
        create('workPrompts', {
          title: `${p.title} (cópia)`,
          kind: p.kind,
          project: p.project,
          category: p.category,
          description: p.description,
          content: p.content,
          status: p.status,
          tags: p.tags,
          favorite: false,
          variables: extractVars(p.content),
          versions: [],
          usageCount: 0,
        }),
      'Prompt duplicado',
    );
  };

  const exportJson = () => {
    const payload = prompts.map((p) => ({
      title: p.title,
      category: p.category || p.project,
      description: p.description,
      content: p.content,
      tags: p.tags,
      kind: p.kind,
    }));
    downloadTextFile(`prompts-${today()}.json`, JSON.stringify(payload, null, 2), 'application/json');
  };

  const importJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Array<Record<string, unknown>>;
      if (!Array.isArray(parsed)) throw new Error('Formato inválido');
      const rows = parsed
        .filter((x) => typeof x.title === 'string' && typeof x.content === 'string')
        .map((x) => ({
          title: String(x.title).slice(0, 120),
          kind: 'prompt' as WorkPromptKind,
          project: String(x.category || 'Geral'),
          category: String(x.category || 'Produtividade'),
          description: typeof x.description === 'string' ? x.description : undefined,
          content: String(x.content),
          status: 'ready' as WorkPromptStatus,
          tags: typeof x.tags === 'string' ? x.tags : undefined,
          favorite: false,
          variables: extractVars(String(x.content)),
          versions: [],
          usageCount: 0,
        }));
      if (rows.length === 0) {
        toast.error('Nenhum prompt válido encontrado no arquivo.');
        return;
      }
      await run(() => bulkCreate('workPrompts', rows), `${rows.length} prompt(s) importado(s)`);
    } catch {
      toast.error('Arquivo JSON inválido.');
    } finally {
      e.target.value = '';
    }
  };

  const copyRendered = async (p: WorkPrompt, text: string) => {
    await navigator.clipboard.writeText(text);
    await update('workPrompts', p.id, {
      usageCount: (p.usageCount ?? 0) + 1,
      lastUsedAt: new Date().toISOString(),
    });
    toast.success('Prompt copiado para a área de transferência!');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Biblioteca de Prompts"
        subtitle="Templates reutilizáveis com variáveis dinâmicas ({{tema}}), versões e favoritos"
        actions={
          <div className="flex flex-wrap gap-2">
            <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={importJson} />
            <Button variant="secondary" size="sm" icon={<Upload className="h-4 w-4" />} onClick={() => fileInputRef.current?.click()}>
              Importar
            </Button>
            <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportJson}>
              Exportar JSON
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              Novo prompt
            </Button>
          </div>
        }
      />

      <Card className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            aria-label="Buscar prompts"
            placeholder="Buscar título, conteúdo, categoria ou tag..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Categoria"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          placeholder="Todas categorias"
          options={PROMPT_CATEGORIES.map((c) => ({ value: c, label: c }))}
          wrapperClassName="w-52"
        />
        <Button
          variant={onlyFavs ? 'primary' : 'secondary'}
          size="sm"
          icon={<Star className="h-4 w-4" />}
          onClick={() => setOnlyFavs((v) => !v)}
        >
          Favoritos
        </Button>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Sparkles}
            title="Nenhum prompt encontrado"
            message="Crie prompts com variáveis dinâmicas como {{topic}} ou {{context}} para acelerar suas tarefas."
            action={<Button onClick={openNew}>Criar primeiro prompt</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((p) => {
            const vars = extractVars(p.content);
            return (
              <Card key={p.id} className="flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{p.title}</h3>
                      <p className="text-xs text-slate-400">
                        {p.category || p.project} · {p.usageCount ?? 0} uso(s)
                      </p>
                    </div>
                    <IconButton
                      label={p.favorite ? 'Remover dos favoritos' : 'Favoritar'}
                      size="sm"
                      onClick={() => void run(() => update('workPrompts', p.id, { favorite: !p.favorite }))}
                    >
                      <Star className={`h-4 w-4 ${p.favorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                    </IconButton>
                  </div>

                  {p.description && <p className="text-xs text-slate-500 dark:text-slate-400">{p.description}</p>}

                  <pre className="max-h-28 overflow-hidden whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-mono text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                    {p.content}
                  </pre>

                  {vars.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {vars.map((v) => (
                        <Badge key={v} tone="brand">
                          {`{{${v}}}`}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Copy className="h-3.5 w-3.5" />}
                      onClick={() => {
                        if (vars.length > 0) setRunnerPrompt(p);
                        else void copyRendered(p, p.content);
                      }}
                    >
                      {vars.length > 0 ? 'Preencher e copiar' : 'Copiar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Bot className="h-3.5 w-3.5" />}
                      onClick={() => {
                        if (vars.length > 0) setRunnerPrompt(p);
                        else navigate(`/ai?prompt=${encodeURIComponent(p.content)}`);
                      }}
                    >
                      Usar na IA
                    </Button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    {(p.versions?.length ?? 0) > 0 && (
                      <IconButton label="Histórico de versões" size="sm" onClick={() => setHistoryPrompt(p)}>
                        <History className="h-4 w-4" />
                      </IconButton>
                    )}
                    <IconButton label="Duplicar" size="sm" onClick={() => void duplicatePrompt(p)}>
                      <Copy className="h-4 w-4" />
                    </IconButton>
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
                    <IconButton
                      label="Excluir"
                      size="sm"
                      tone="danger"
                      onClick={async () => {
                        const ok = await confirm({ title: `Excluir "${p.title}"?` });
                        if (ok) await run(() => remove('workPrompts', p.id), 'Prompt excluído');
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {modalOpen && editing && (
        <PromptModal
          initial={editing}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}

      {runnerPrompt && (
        <PromptRunnerModal
          prompt={runnerPrompt}
          onCopy={(rendered) => {
            void copyRendered(runnerPrompt, rendered);
            setRunnerPrompt(null);
          }}
          onSendToAi={(rendered) => {
            setRunnerPrompt(null);
            navigate(`/ai?prompt=${encodeURIComponent(rendered)}`);
          }}
          onClose={() => setRunnerPrompt(null)}
        />
      )}

      {historyPrompt && (
        <Modal open onClose={() => setHistoryPrompt(null)} title={`Versões: ${historyPrompt.title}`}>
          <div className="max-h-96 space-y-3 overflow-y-auto">
            {(historyPrompt.versions ?? []).map((v, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <p className="mb-1 text-xs font-semibold text-slate-500">
                  Salvo em {new Date(v.savedAt).toLocaleString('pt-BR')}
                </p>
                <pre className="whitespace-pre-wrap font-mono text-xs text-slate-700 dark:text-slate-300">{v.content}</pre>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function PromptRunnerModal({
  prompt,
  onCopy,
  onSendToAi,
  onClose,
}: {
  prompt: WorkPrompt;
  onCopy: (rendered: string) => void;
  onSendToAi: (rendered: string) => void;
  onClose: () => void;
}) {
  const vars = useMemo(() => extractVars(prompt.content), [prompt.content]);
  const [values, setValues] = useState<Record<string, string>>({});

  const rendered = useMemo(() => {
    let out = prompt.content;
    for (const v of vars) {
      const val = values[v]?.trim() || `{{${v}}}`;
      out = out.replace(new RegExp(`\\{\\{\\s*${v}\\s*\\}\\}`, 'g'), val);
    }
    return out;
  }, [prompt.content, vars, values]);

  return (
    <Modal open onClose={onClose} title={`Preencher variáveis: ${prompt.title}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {vars.map((v) => (
            <Input
              key={v}
              label={v}
              value={values[v] ?? ''}
              onChange={(e) => setValues((prev) => ({ ...prev, [v]: e.target.value }))}
              placeholder={`Valor para ${v}...`}
            />
          ))}
        </div>

        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500">Pré-visualização</p>
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-mono text-xs text-slate-800 dark:bg-slate-800/70 dark:text-slate-200">
            {rendered}
          </pre>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="secondary" icon={<Bot className="h-4 w-4" />} onClick={() => onSendToAi(rendered)}>
            Enviar para IA
          </Button>
          <Button icon={<Copy className="h-4 w-4" />} onClick={() => onCopy(rendered)}>
            Copiar resultado
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function PromptModal({ initial, onClose }: { initial: WorkPrompt; onClose: () => void }) {
  const isNew = !initial.id;
  const run = useAction();

  const [title, setTitle] = useState(initial.title);
  const [category, setCategory] = useState(initial.category || 'Produtividade');
  const [description, setDescription] = useState(initial.description ?? '');
  const [content, setContent] = useState(initial.content);
  const [tags, setTags] = useState(initial.tags ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite o título do prompt.');
    if (!content.trim()) return setError('Digite o texto do prompt.');

    const versions = [...(initial.versions ?? [])];
    if (!isNew && initial.content !== content) {
      versions.unshift({ savedAt: new Date().toISOString(), content: initial.content });
    }

    const payload = {
      title: title.trim(),
      kind: initial.kind || ('prompt' as WorkPromptKind),
      project: category,
      category,
      description: description.trim() || undefined,
      content,
      status: initial.status || ('ready' as WorkPromptStatus),
      tags: tags.trim() || undefined,
      favorite: !!initial.favorite,
      variables: extractVars(content),
      versions: versions.slice(0, 15),
      usageCount: initial.usageCount ?? 0,
    };

    const ok = await run(
      async () => {
        if (isNew) await create('workPrompts', payload);
        else await update('workPrompts', initial.id, payload);
        return true;
      },
      isNew ? 'Prompt salvo' : 'Prompt atualizado',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Novo prompt' : 'Editar prompt'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={PROMPT_CATEGORIES.map((c) => ({ value: c, label: c }))}
          />
          <Input label="Tags (separadas por vírgula)" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ex: resumo, código" />
        </div>
        <Input label="Descrição breve" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Textarea
          label="Conteúdo do prompt (use {{variavel}} para campos dinâmicos)"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={6}
        />
        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Salvar prompt' : 'Atualizar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
