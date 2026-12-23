import { useMemo, useState, type FormEvent } from 'react';
import { Check, Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { MemoryCategory, MemoryItem } from '../types/arkvoid';

interface KnowledgeScreenProps {
  memories: MemoryItem[];
  customInstructions: string;
  onUpdateCustomInstructions: (value: string) => void;
  onSaveMemory: (item: MemoryItem) => void;
  onDeleteMemory: (id: string) => void;
}

const CATEGORIES: Array<{ id: 'all' | MemoryCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'preference', label: 'Preference' },
  { id: 'project', label: 'Project' },
  { id: 'style', label: 'Style' },
  { id: 'fact', label: 'Fact' },
  { id: 'instruction', label: 'Instruction' },
];

export function KnowledgeScreen({
  memories,
  customInstructions,
  onUpdateCustomInstructions,
  onSaveMemory,
  onDeleteMemory,
}: KnowledgeScreenProps) {
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('preference');
  const [scope, setScope] = useState('Global');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | MemoryCategory>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editScope, setEditScope] = useState('Global');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('preference');

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((item) => {
      const catMatch = filterCat === 'all' || item.category === filterCat;
      const textMatch =
        !q ||
        item.content.toLowerCase().includes(q) ||
        item.scope.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [memories, search, filterCat]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    const now = new Date().toISOString();
    onSaveMemory({
      id: `mem-${Date.now()}`,
      category,
      scope: scope.trim() || 'Global',
      content: content.trim(),
      enabled: true,
      createdAt: now,
      updatedAt: now,
    });
    setContent('');
  };

  const handleStartEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditText(item.content);
    setEditScope(item.scope);
    setEditCategory(item.category);
  };

  const handleCommitEdit = (item: MemoryItem) => {
    if (!editText.trim()) return;
    onSaveMemory({
      ...item,
      content: editText.trim(),
      scope: editScope.trim() || 'Global',
      category: editCategory,
      updatedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  const handleExport = () => {
    const blob = new Blob(
      [JSON.stringify({ customInstructions, memories }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arkvoid-memory.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-12 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--ark-border)] pb-8">
        <div>
          <p className="ark-eyebrow mb-3">User-Controlled Context</p>
          <h1 className="font-display text-[clamp(2rem,3.6vw,3rem)] font-medium tracking-[-0.03em] text-[var(--ark-text)]">
            Memory &amp; Notes
          </h1>
          <p className="mt-3 text-[15px] text-[var(--ark-text-secondary)]">
            Search, edit, toggle, export, or remove every piece of context shared with ARK.VOID.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--ark-border)] px-4 py-2.5 text-xs text-[var(--ark-text-secondary)] hover:bg-[var(--ark-surface-hover)] hover:text-[var(--ark-text)]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export memory</span>
        </button>
      </div>

      <section className="space-y-3 border-b border-[var(--ark-border)] pb-8">
        <label htmlFor="custom-instructions" className="block font-display text-lg font-medium text-[var(--ark-text)]">
          Custom instructions
        </label>
        <p className="text-xs text-[var(--ark-text-secondary)]">
          Injected as system context whenever Memory is enabled in AI Chat.
        </p>
        <textarea
          id="custom-instructions"
          rows={3}
          value={customInstructions}
          onChange={(e) => onUpdateCustomInstructions(e.target.value)}
          placeholder="Example: Respond concisely with structured headings, prefer TypeScript examples, and note assumptions explicitly."
          className="w-full rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_70%,transparent)] p-4 text-sm leading-relaxed text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
        />
      </section>

      <form onSubmit={handleAdd} className="space-y-4">
        <h2 className="font-display text-lg font-medium text-[var(--ark-text)]">
          Add memory item
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <input
            type="text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write a preference, project fact, or style guideline…"
            aria-label="Memory entry text"
            className="rounded-xl border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg)_55%,transparent)] px-4 py-2.5 text-sm text-[var(--ark-text)] sm:col-span-6"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as MemoryCategory)}
            aria-label="Memory category"
            className="rounded-xl border border-[var(--ark-border-strong)] bg-[var(--ark-bg-elevated)] px-3 py-2.5 text-xs text-[var(--ark-text)] sm:col-span-2"
          >
            <option value="preference">Preference</option>
            <option value="project">Project</option>
            <option value="style">Style</option>
            <option value="fact">Fact</option>
            <option value="instruction">Instruction</option>
          </select>
          <input
            type="text"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            placeholder="Scope"
            aria-label="Memory scope"
            className="rounded-xl border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg)_55%,transparent)] px-3.5 py-2.5 text-xs text-[var(--ark-text)] sm:col-span-2"
          />
          <button
            type="submit"
            disabled={!content.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--ark-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--ark-accent-contrast)] disabled:opacity-40 sm:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--ark-border)] pb-3">
        <div className="flex flex-wrap gap-5">
          {CATEGORIES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterCat(tab.id)}
              className={`border-b-2 pb-1 text-xs transition-colors ${
                filterCat === tab.id
                  ? 'border-[var(--ark-accent)] font-medium text-[var(--ark-text)]'
                  : 'border-transparent text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-3.5 w-3.5 text-[var(--ark-text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search memories…"
            aria-label="Search memories"
            className="w-full rounded-full border border-[var(--ark-border)] bg-transparent py-1.5 pl-9 pr-3 text-xs text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
          />
        </div>
      </div>

      <section className="divide-y divide-[var(--ark-border)] border-t border-b border-[var(--ark-border)]">
        {visible.length === 0 ? (
          <div className="py-16 text-center text-sm text-[var(--ark-text-muted)]">
            {memories.length === 0
              ? 'No memory entries stored yet.'
              : 'No memory entries match your current filter.'}
          </div>
        ) : (
          visible.map((item) => {
            const isEditing = editingId === item.id;
            return (
              <div key={item.id} className="flex flex-wrap items-start justify-between gap-6 py-6">
                <div className="min-w-0 flex-1 space-y-2">
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        aria-label="Edit memory text"
                        className="rounded-xl border border-[var(--ark-accent-border)] bg-[var(--ark-bg-elevated)] px-3 py-2 text-sm text-[var(--ark-text)] sm:col-span-6"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                        aria-label="Edit memory category"
                        className="rounded-xl border border-[var(--ark-border-strong)] bg-[var(--ark-bg-elevated)] px-3 py-2 text-xs text-[var(--ark-text)] sm:col-span-3"
                      >
                        <option value="preference">Preference</option>
                        <option value="project">Project</option>
                        <option value="style">Style</option>
                        <option value="fact">Fact</option>
                        <option value="instruction">Instruction</option>
                      </select>
                      <input
                        type="text"
                        value={editScope}
                        onChange={(e) => setEditScope(e.target.value)}
                        aria-label="Edit memory scope"
                        className="rounded-xl border border-[var(--ark-border-strong)] bg-[var(--ark-bg-elevated)] px-3 py-2 text-xs text-[var(--ark-text)] sm:col-span-3"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="ark-eyebrow">
                        {item.category} &nbsp;·&nbsp; {item.scope} &nbsp;·&nbsp; {item.enabled ? 'Active' : 'Paused'}
                      </div>
                      <p className="max-w-3xl text-[15px] leading-[1.7] text-[var(--ark-text)]">{item.content}</p>
                    </>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCommitEdit(item)}
                        aria-label="Save memory edit"
                        className="inline-flex items-center gap-1 rounded-xl bg-[var(--ark-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--ark-accent-contrast)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel memory edit"
                        className="rounded-lg p-2 text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        aria-label={`Edit memory ${item.content.slice(0, 24)}`}
                        className="rounded-lg p-2 text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveMemory({
                            ...item,
                            enabled: !item.enabled,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className={`rounded-xl border px-3.5 py-1.5 text-xs font-medium ${
                          item.enabled
                            ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]'
                            : 'border-[var(--ark-border)] text-[var(--ark-text-secondary)]'
                        }`}
                      >
                        {item.enabled ? 'Enabled' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(item.id)}
                        aria-label={`Delete memory ${item.content.slice(0, 24)}`}
                        className="rounded-lg p-2 text-[var(--ark-text-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
