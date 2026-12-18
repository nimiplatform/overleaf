import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  FileText,
  ListTree,
  Pencil,
  Settings2,
  Star,
  Trash2,
} from 'lucide-react';
import type { LatexOutlineItem, LatexProject, ProjectFile, ProjectFileKind } from '@/core/types';

export interface FileTreeSidebarProps {
  readonly project: LatexProject;
  readonly activeFileId: string;
  readonly outline: readonly LatexOutlineItem[];
  readonly onSelectFile: (fileId: string) => void;
  readonly onCreateFile: (name: string, kind: ProjectFileKind) => void;
  readonly onRenameFile: (fileId: string, newName: string) => void;
  readonly onDeleteFile: (fileId: string) => void;
  readonly onSetMainFile: (fileId: string) => void;
  readonly onJumpToLine: (line: number) => void;
}

function fileIcon(kind: ProjectFileKind) {
  if (kind === 'bib') return <BookOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
  if (kind === 'cls') return <Settings2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />;
  return <FileCode2 className="w-3.5 h-3.5 text-[#47a141] shrink-0" />;
}

export function FileTreeSidebar({
  project,
  activeFileId,
  outline,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onSetMainFile,
  onJumpToLine,
}: FileTreeSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileKind, setNewFileKind] = useState<ProjectFileKind>('tex');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [outlineOpen, setOutlineOpen] = useState(true);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    onCreateFile(newFileName.trim(), newFileKind);
    setNewFileName('');
    setCreating(false);
  };

  const startRename = (file: ProjectFile) => {
    setRenamingId(file.id);
    setRenameDraft(file.name);
  };

  const commitRename = (fileId: string) => {
    if (renameDraft.trim()) {
      onRenameFile(fileId, renameDraft.trim());
    }
    setRenamingId(null);
  };

  return (
    <aside className="ol-sidebar no-print w-56 lg:w-60 shrink-0 flex flex-col border-r border-[var(--ol-border)] select-none overflow-hidden">
      {/* Files Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--ol-border)]">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)]">
          Project Files
        </span>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-[#138a07] dark:text-[#6bd964] hover:bg-[#47a141]/15 transition-colors"
          title="Add .tex, .bib, or .cls file"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          New
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-2 border-b border-[var(--ol-border)] bg-[var(--ol-surface-subtle)] space-y-1.5"
        >
          <input
            type="text"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            placeholder="appendix.tex"
            autoFocus
            className="ol-input w-full px-2 py-1 text-xs font-mono"
          />
          <div className="flex items-center justify-between gap-1">
            <select
              value={newFileKind}
              onChange={(e) => setNewFileKind(e.target.value as ProjectFileKind)}
              className="ol-input px-1.5 py-1 text-[11px]"
              aria-label="File type"
            >
              <option value="tex">.tex</option>
              <option value="bib">.bib</option>
              <option value="cls">.cls</option>
            </select>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="px-2 py-1 text-[11px] rounded hover:bg-[var(--ol-border)] text-[var(--ol-text-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2 py-1 text-[11px] font-semibold rounded bg-[#47a141] hover:bg-[#138a07] text-white"
              >
                Add
              </button>
            </div>
          </div>
        </form>
      )}

      {/* File list */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {project.files.map((file) => {
          const isActive = file.id === activeFileId;
          const isMain = file.id === project.mainFileId;
          return (
            <div
              key={file.id}
              className={`group flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs transition-colors ${
                isActive
                  ? 'bg-[#47a141]/16 text-[#138a07] dark:text-[#7ee777] font-semibold'
                  : 'text-[var(--ol-text)] hover:bg-[var(--ol-surface-subtle)]'
              }`}
            >
              {fileIcon(file.kind)}

              {renamingId === file.id ? (
                <input
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => commitRename(file.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(file.id);
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  autoFocus
                  className="ol-input flex-1 min-w-0 px-1 py-0.5 text-xs font-mono"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectFile(file.id)}
                  className="flex-1 min-w-0 text-left truncate font-mono text-[12px]"
                  title={file.name}
                >
                  {file.name}
                </button>
              )}

              {isMain && (
                <span
                  title="Main compile document"
                  className="text-[#47a141] shrink-0"
                >
                  <Star className="w-3 h-3 fill-current" />
                </span>
              )}

              <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                {file.kind === 'tex' && !isMain && (
                  <button
                    type="button"
                    onClick={() => onSetMainFile(file.id)}
                    className="p-0.5 rounded hover:bg-[var(--ol-border)] text-[var(--ol-text-soft)]"
                    title="Set as main .tex file"
                    aria-label={`Set ${file.name} as main document`}
                  >
                    <Star className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startRename(file)}
                  className="p-0.5 rounded hover:bg-[var(--ol-border)] text-[var(--ol-text-soft)]"
                  title="Rename file"
                  aria-label={`Rename ${file.name}`}
                >
                  <Pencil className="w-3 h-3" />
                </button>
                {project.files.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteFile(file.id)}
                    className="p-0.5 rounded hover:bg-red-500/15 text-[var(--ol-text-soft)] hover:text-red-500"
                    title="Delete file"
                    aria-label={`Delete ${file.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Collapsible Document Outline */}
      <div className="border-t border-[var(--ol-border)] flex flex-col max-h-[45%]">
        <button
          type="button"
          onClick={() => setOutlineOpen((v) => !v)}
          className="flex items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)] hover:bg-[var(--ol-surface-subtle)]"
        >
          <span className="flex items-center gap-1.5">
            <ListTree className="w-3.5 h-3.5 text-[#47a141]" />
            File Outline
          </span>
          {outlineOpen ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>

        {outlineOpen && (
          <div className="overflow-y-auto px-1.5 pb-2 space-y-0.5">
            {outline.length === 0 ? (
              <div className="px-2 py-2 text-[11px] text-[var(--ol-text-soft)] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 opacity-60" />
                No sections in document yet.
              </div>
            ) : (
              outline.map((item) => (
                <button
                  key={`${item.id}-${item.line}`}
                  type="button"
                  onClick={() => onJumpToLine(item.line)}
                  className="w-full text-left flex items-baseline gap-1.5 rounded px-2 py-1 text-[11px] text-[var(--ol-text-muted)] hover:text-[var(--ol-text)] hover:bg-[var(--ol-surface-subtle)] transition-colors"
                  style={{ paddingLeft: `${0.5 + (item.level - 1) * 0.65}rem` }}
                  title={`Jump to line ${item.line}`}
                >
                  {item.number && (
                    <span className="font-mono text-[10px] text-[#47a141] shrink-0">
                      {item.number}
                    </span>
                  )}
                  <span className="truncate">{item.title}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
