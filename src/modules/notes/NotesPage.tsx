import { useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  BookOpen,
  Edit2,
  Eye,
  FolderPlus,
  History,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ColorDot,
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
} from '@/components/ui';
import { create, remove, update, useList } from '@/data/api';
import { PALETTE } from '@/lib/constants';
import type { Note, NoteFolder } from '@/types';

type BoxFilter = 'all' | 'favorites' | 'archived' | 'trash';

const NOTE_TEMPLATES: { label: string; title: string; content: string }[] = [
  {
    label: 'Ata de Reunião',
    title: 'Reunião - ',
    content: '## Participantes\n- \n\n## Pauta\n- \n\n## Decisões e Próximos Passos\n- [ ] ',
  },
  {
    label: 'Resumo de Estudo',
    title: 'Resumo - ',
    content: '## Tópico Principal\n\n## Conceitos-Chave\n- \n\n## Perguntas de Revisão\n1. ',
  },
];

export default function NotesPage() {
  const run = useAction();
  const confirm = useConfirm();

  const notes = useList('notes');
  const folders = useList('noteFolders');
  const goals = useList('goals');
  const tasks = useList('tasks');

  const [box, setBox] = useState<BoxFilter>('all');
  const [folderFilter, setFolderFilter] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Note | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [historyNote, setHistoryNote] = useState<Note | null>(null);

  const filtered = useMemo(() => {
    if (!notes) return [];
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (box === 'trash') return Boolean(n.deletedAt);
        if (n.deletedAt) return false;
        if (box === 'archived') return n.archived;
        if (n.archived) return false;
        if (box === 'favorites' && !n.favorite) return false;
        if (folderFilter && n.folderId !== folderFilter) return false;
        if (q && !`${n.title} ${n.content} ${n.tags ?? ''}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, box, folderFilter, search]);

  if (!notes || !folders || !goals || !tasks) return <Spinner />;

  const folderMap = new Map(folders.map((f) => [f.id, f]));

  const openNewNote = (tpl?: (typeof NOTE_TEMPLATES)[number]) => {
    setEditing({
      id: '',
      userId: '',
      createdAt: '',
      updatedAt: '',
      folderId: folderFilter || null,
      title: tpl?.title ?? '',
      content: tpl?.content ?? '',
      favorite: false,
      archived: false,
      attachments: [],
      versions: [],
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notas e Documentos"
        subtitle="Pastas, Markdown, histórico de versões, arquivo, lixeira e vínculos"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" icon={<FolderPlus className="h-4 w-4" />} onClick={() => setFolderModalOpen(true)}>
              Nova pasta
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => openNewNote()}>
              Nova nota
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Navegação lateral de pastas e filtros */}
        <Card className="h-fit space-y-3">
          <div className="space-y-1">
            {(
              [
                { id: 'all', label: 'Todas as notas' },
                { id: 'favorites', label: 'Favoritas' },
                { id: 'archived', label: 'Arquivadas' },
                { id: 'trash', label: 'Lixeira' },
              ] as { id: BoxFilter; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setBox(item.id);
                  setFolderFilter('');
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                  box === item.id && !folderFilter
                    ? 'bg-brand-50 text-brand-800 dark:bg-brand-950/70 dark:text-brand-200'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Pastas</p>
            {folders.length === 0 ? (
              <p className="px-2 text-xs text-slate-400">Sem pastas ainda</p>
            ) : (
              <div className="space-y-1">
                {folders.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBox('all');
                        setFolderFilter(f.id);
                      }}
                      className={`flex flex-1 items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm ${
                        folderFilter === f.id
                          ? 'bg-brand-50 font-medium text-brand-800 dark:bg-brand-950/70 dark:text-brand-200'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <ColorDot color={f.color} />
                      <span className="truncate">{f.name}</span>
                    </button>
                    <IconButton
                      label="Excluir pasta"
                      size="sm"
                      tone="danger"
                      onClick={async () => {
                        const ok = await confirm({ title: `Excluir pasta "${f.name}"?` });
                        if (ok) await run(() => remove('noteFolders', f.id), 'Pasta excluída');
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Modelos rápidos</p>
            <div className="flex flex-col gap-1.5">
              {NOTE_TEMPLATES.map((tpl) => (
                <Button key={tpl.label} variant="secondary" size="sm" onClick={() => openNewNote(tpl)}>
                  + {tpl.label}
                </Button>
              ))}
            </div>
          </div>
        </Card>

        {/* Lista de notas */}
        <div className="space-y-4 lg:col-span-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Buscar notas"
              placeholder="Buscar título, conteúdo ou tag..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon={BookOpen}
                title="Nenhuma nota encontrada"
                message={box === 'trash' ? 'A lixeira está vazia.' : 'Crie sua primeira nota ou use um modelo rápido.'}
                action={box !== 'trash' ? <Button onClick={() => openNewNote()}>Criar nota</Button> : undefined}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filtered.map((n) => {
                const folder = n.folderId ? folderMap.get(n.folderId) : undefined;
                return (
                  <Card key={n.id} className="flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{n.title}</h3>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                            {folder && <Badge>{folder.name}</Badge>}
                            {n.linkedEntityType && <Badge tone="brand">Vinculada: {n.linkedEntityType}</Badge>}
                          </div>
                        </div>
                        {!n.deletedAt && (
                          <IconButton
                            label="Favoritar"
                            size="sm"
                            onClick={() => void run(() => update('notes', n.id, { favorite: !n.favorite }))}
                          >
                            <Star className={`h-4 w-4 ${n.favorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                          </IconButton>
                        )}
                      </div>
                      <p className="line-clamp-3 whitespace-pre-line text-xs text-slate-600 dark:text-slate-300">
                        {n.content || 'Sem conteúdo'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                      <span className="text-[11px] text-slate-400">
                        {new Date(n.updatedAt).toLocaleDateString('pt-BR')}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {n.deletedAt ? (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<RotateCcw className="h-3.5 w-3.5" />}
                              onClick={() => void run(() => update('notes', n.id, { deletedAt: null }), 'Nota restaurada')}
                            >
                              Restaurar
                            </Button>
                            <IconButton
                              label="Excluir definitivamente"
                              size="sm"
                              tone="danger"
                              onClick={async () => {
                                const ok = await confirm({ title: 'Excluir definitivamente?' });
                                if (ok) await run(() => remove('notes', n.id), 'Nota excluída definitivamente');
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </IconButton>
                          </>
                        ) : (
                          <>
                            {(n.versions?.length ?? 0) > 0 && (
                              <IconButton label="Versões" size="sm" onClick={() => setHistoryNote(n)}>
                                <History className="h-4 w-4" />
                              </IconButton>
                            )}
                            <IconButton
                              label={n.archived ? 'Desarquivar' : 'Arquivar'}
                              size="sm"
                              onClick={() => void run(() => update('notes', n.id, { archived: !n.archived }))}
                            >
                              <Archive className="h-4 w-4" />
                            </IconButton>
                            <IconButton
                              label="Editar"
                              size="sm"
                              onClick={() => {
                                setEditing(n);
                                setModalOpen(true);
                              }}
                            >
                              <Edit2 className="h-4 w-4" />
                            </IconButton>
                            <IconButton
                              label="Mover para lixeira"
                              size="sm"
                              tone="danger"
                              onClick={() =>
                                void run(() => update('notes', n.id, { deletedAt: new Date().toISOString() }), 'Movida para lixeira')
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </IconButton>
                          </>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {modalOpen && editing && (
        <NoteModal
          initial={editing}
          folders={folders}
          goals={goals}
          tasks={tasks}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}

      {folderModalOpen && <FolderModal onClose={() => setFolderModalOpen(false)} />}

      {historyNote && (
        <Modal open onClose={() => setHistoryNote(null)} title={`Versões: ${historyNote.title}`}>
          <div className="max-h-96 space-y-3 overflow-y-auto">
            {(historyNote.versions ?? []).map((v, i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <p className="mb-1 text-xs font-semibold text-slate-500">
                  {new Date(v.savedAt).toLocaleString('pt-BR')} · {v.title}
                </p>
                <p className="whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">{v.content}</p>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function FolderModal({ onClose }: { onClose: () => void }) {
  const run = useAction();
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await run(async () => {
      await create('noteFolders', { name: name.trim(), color });
      return true;
    }, 'Pasta criada');
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Nova pasta" size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nome da pasta" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <Select
          label="Cor"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          options={PALETTE.map((c, i) => ({ value: c, label: `Cor ${i + 1}` }))}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Criar</Button>
        </div>
      </form>
    </Modal>
  );
}

function NoteModal({
  initial,
  folders,
  goals,
  tasks,
  onClose,
}: {
  initial: Note;
  folders: NoteFolder[];
  goals: { id: string; title: string }[];
  tasks: { id: string; title: string }[];
  onClose: () => void;
}) {
  const isNew = !initial.id;
  const run = useAction();

  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.content);
  const [folderId, setFolderId] = useState(initial.folderId ?? '');
  const [tags, setTags] = useState(initial.tags ?? '');
  const [linkedEntityType, setLinkedEntityType] = useState(initial.linkedEntityType ?? '');
  const [linkedEntityId, setLinkedEntityId] = useState(initial.linkedEntityId ?? '');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkOptions =
    linkedEntityType === 'meta'
      ? goals.map((g) => ({ value: g.id, label: g.title }))
      : linkedEntityType === 'tarefa'
        ? tasks.map((t) => ({ value: t.id, label: t.title }))
        : [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Digite o título da nota.');

    const versions = [...(initial.versions ?? [])];
    if (!isNew && (initial.content !== content || initial.title !== title)) {
      versions.unshift({ savedAt: new Date().toISOString(), title: initial.title, content: initial.content });
    }

    const payload = {
      folderId: folderId || null,
      title: title.trim(),
      content,
      tags: tags.trim() || undefined,
      favorite: initial.favorite,
      archived: initial.archived,
      deletedAt: initial.deletedAt ?? null,
      linkedEntityType: linkedEntityType || null,
      linkedEntityId: linkedEntityId || null,
      attachments: initial.attachments ?? [],
      versions: versions.slice(0, 15),
    };

    const ok = await run(
      async () => {
        if (isNew) await create('notes', payload);
        else await update('notes', initial.id, payload);
        return true;
      },
      isNew ? 'Nota criada' : 'Nota atualizada',
    );
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Nova nota' : 'Editar nota'}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Pasta"
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            placeholder="Sem pasta"
            options={folders.map((f) => ({ value: f.id, label: f.name }))}
          />
          <Input label="Tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ex: ideias, estudo" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Vincular a"
            value={linkedEntityType}
            onChange={(e) => {
              setLinkedEntityType(e.target.value);
              setLinkedEntityId('');
            }}
            placeholder="Nenhum vínculo"
            options={[
              { value: 'meta', label: 'Meta' },
              { value: 'tarefa', label: 'Tarefa' },
            ]}
          />
          {linkedEntityType && (
            <Select
              label="Registro"
              value={linkedEntityId}
              onChange={(e) => setLinkedEntityId(e.target.value)}
              placeholder="Selecione..."
              options={linkOptions}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Conteúdo (Markdown)</span>
            <Button type="button" size="sm" variant="ghost" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => setPreview((v) => !v)}>
              {preview ? 'Editar' : 'Pré-visualizar'}
            </Button>
          </div>
          {preview ? (
            <div className="min-h-[160px] whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
              {content || 'Sem conteúdo'}
            </div>
          ) : (
            <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={7} />
          )}
        </div>

        {error && <p className="text-xs text-negative">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">{isNew ? 'Criar nota' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}
