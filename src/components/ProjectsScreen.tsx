import { useState, type FormEvent } from 'react';
import { Download, FolderKanban, Plus, Search, Trash2 } from 'lucide-react';
import type { ProjectType, WorkspaceProject } from '../types/arkvoid';

interface ProjectsScreenProps {
  projects: WorkspaceProject[];
  onCreateProject: (project: WorkspaceProject) => void;
  onDeleteProject: (id: string) => void;
}

const FILTER_TYPES: Array<{ id: 'all' | ProjectType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'app', label: 'Apps' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'creative', label: 'Image' },
  { id: 'research', label: 'Research' },
  { id: 'note', label: 'Notes' },
];

export function ProjectsScreen({
  projects,
  onCreateProject,
  onDeleteProject,
}: ProjectsScreenProps) {
  const [filter, setFilter] = useState<'all' | ProjectType>('all');
  const [search, setSearch] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<ProjectType>('note');
  const [newDesc, setNewDesc] = useState('');
  const [showNew, setShowNew] = useState(false);

  const visible = projects.filter((p) => {
    const matchesType = filter === 'all' || p.type === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const now = new Date().toISOString();
    onCreateProject({
      id: `proj-${Date.now()}`,
      title: newTitle.trim(),
      type: newType,
      description: newDesc.trim() || 'Workspace project item',
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    });
    setNewTitle('');
    setNewDesc('');
    setShowNew(false);
  };

  const handleExportAll = () => {
    const blob = new Blob([JSON.stringify(projects, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arkvoid-projects.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--ark-border)] pb-6">
        <div>
          <p className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
            Unified Archive
          </p>
          <h1 className="mt-1 font-display text-3xl font-light tracking-tight text-[var(--ark-text)] sm:text-4xl">
            Projects &amp; Files
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportAll}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border)] px-4 py-2 text-xs text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--ark-accent)] px-4 py-2 text-xs font-semibold text-[var(--ark-accent-contrast)] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New project</span>
          </button>
        </div>
      </header>

      {showNew && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 border-b border-[var(--ark-border)] pb-6 sm:grid-cols-12"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Project title"
            aria-label="New project title"
            className="rounded-xl border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_76%,transparent)] px-4 py-2.5 text-sm text-[var(--ark-text)] sm:col-span-5"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as ProjectType)}
            aria-label="Project type"
            className="rounded-xl border border-[var(--ark-border-strong)] bg-[var(--ark-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--ark-text)] sm:col-span-2"
          >
            <option value="note" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Note</option>
            <option value="app" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">App</option>
            <option value="video" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Video</option>
            <option value="audio" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Audio</option>
            <option value="creative" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Image</option>
            <option value="research" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">Research</option>
          </select>
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Brief description"
            aria-label="New project description"
            className="rounded-xl border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_76%,transparent)] px-4 py-2.5 text-sm text-[var(--ark-text)] sm:col-span-3"
          />
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="rounded-full bg-[var(--ark-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--ark-accent-contrast)] disabled:opacity-40 sm:col-span-2"
          >
            Create
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--ark-border)] pb-3">
        <div className="flex flex-wrap gap-6">
          {FILTER_TYPES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`border-b-2 pb-1 text-xs tracking-[0.04em] transition-colors ${
                filter === tab.id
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
            placeholder="Filter archive…"
            aria-label="Filter projects"
            className="w-full rounded-full border border-[var(--ark-border)] bg-transparent py-1.5 pl-9 pr-3 text-xs text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
          />
        </div>
      </div>

      {/* Open Hairline Typographic Index — Zero Card Grid */}
      {visible.length === 0 ? (
        <div className="py-16 text-center">
          <FolderKanban className="mx-auto mb-3 h-7 w-7 text-[var(--ark-text-muted)] opacity-60" />
          <p className="text-sm text-[var(--ark-text-secondary)]">
            No matching projects found. Create a project or adjust filters.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--ark-border)] border-b border-[var(--ark-border)]">
          {visible.map((proj) => (
            <li
              key={proj.id}
              className="group grid grid-cols-1 items-baseline gap-2 py-5 transition-colors hover:bg-[color-mix(in_srgb,var(--ark-text)_2.5%,transparent)] sm:grid-cols-[minmax(0,1.4fr)_140px_110px_44px] sm:gap-6 sm:px-2"
            >
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg font-normal text-[var(--ark-text)]">
                  {proj.title}
                </h2>
                <p className="mt-0.5 truncate text-xs text-[var(--ark-text-secondary)]">
                  {proj.description}
                </p>
              </div>
              <div className="font-mono-data text-[10.5px] tracking-[0.12em] text-[var(--ark-text-muted)] uppercase">
                {proj.type} · {proj.status}
              </div>
              <div className="font-mono-data text-[11px] text-[var(--ark-text-muted)]">
                {new Date(proj.updatedAt).toLocaleDateString()}
              </div>
              <div className="flex sm:justify-end">
                <button
                  type="button"
                  onClick={() => onDeleteProject(proj.id)}
                  aria-label={`Delete project ${proj.title}`}
                  className="rounded p-1.5 text-[var(--ark-text-muted)] transition-colors hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
