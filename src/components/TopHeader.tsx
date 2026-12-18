import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileCode2,
  FileJson,
  FolderPlus,
  Moon,
  PanelLeft,
  Printer,
  Sparkles,
  Sun,
  SunMoon,
  Trash2,
  Upload,
} from 'lucide-react';
import { ACADEMIC_TEMPLATES } from '@/core/templates';
import type { LatexProject, TemplateKind, ThemePreference } from '@/core/types';
import { OverleafLogo } from './OverleafLogo';

export interface TopHeaderProps {
  readonly projects: readonly LatexProject[];
  readonly activeProject: LatexProject;
  readonly activeFileName: string;
  readonly sectionCount: number;
  readonly wordCount: number;
  readonly sidebarOpen: boolean;
  readonly theme: ThemePreference;
  readonly aiDrawerOpen: boolean;
  readonly onToggleSidebar: () => void;
  readonly onSelectProject: (projectId: string) => void;
  readonly onCreateProjectFromTemplate: (template: TemplateKind) => void;
  readonly onDeleteProject: (projectId: string) => void;
  readonly onExportTex: () => void;
  readonly onExportBib: () => void;
  readonly onExportJson: () => void;
  readonly onImportFiles: (files: FileList) => void;
  readonly onPrintPreview: () => void;
  readonly onCycleTheme: () => void;
  readonly onToggleAiDrawer: () => void;
}

export function TopHeader({
  projects,
  activeProject,
  activeFileName,
  sectionCount,
  wordCount,
  sidebarOpen,
  theme,
  aiDrawerOpen,
  onToggleSidebar,
  onSelectProject,
  onCreateProjectFromTemplate,
  onDeleteProject,
  onExportTex,
  onExportBib,
  onExportJson,
  onImportFiles,
  onPrintPreview,
  onCycleTheme,
  onToggleAiDrawer,
}: TopHeaderProps) {
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (projectMenuRef.current && !projectMenuRef.current.contains(target)) {
        setProjectMenuOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : SunMoon;
  const themeLabel = theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'Auto';

  return (
    <header className="ol-topbar no-print flex items-center justify-between gap-2 px-3 h-12 shrink-0 select-none">
      {/* Left: Sidebar toggle + Overleaf brand + Project Switcher */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="ol-icon-btn"
          title={sidebarOpen ? 'Hide file tree' : 'Show file tree'}
          aria-label={sidebarOpen ? 'Hide file tree' : 'Show file tree'}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 pr-1">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#47a141]/15 text-[#47a141]">
            <OverleafLogo className="w-4 h-4" />
          </span>
          <span className="font-semibold tracking-tight text-sm hidden sm:inline text-[var(--ol-topbar-text)]">
            Overleaf
          </span>
        </div>

        <span className="text-[var(--ol-topbar-muted)] opacity-50 hidden sm:inline">/</span>

        {/* Project Switcher */}
        <div className="relative" ref={projectMenuRef}>
          <button
            type="button"
            onClick={() => setProjectMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-white/8 hover:bg-white/14 text-[var(--ol-topbar-text)] transition-colors max-w-[240px]"
            aria-expanded={projectMenuOpen}
            aria-label="Switch or create LaTeX project"
          >
            <span className="truncate">{activeProject.name}</span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
          </button>

          {projectMenuOpen && (
            <div className="ol-popover left-0 mt-1.5 w-80 p-2 z-40">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)]">
                Local Projects ({projects.length})
              </div>
              <div className="max-h-48 overflow-y-auto space-y-0.5 mb-2">
                {projects.map((proj) => {
                  const isActive = proj.id === activeProject.id;
                  return (
                    <div
                      key={proj.id}
                      className={`flex items-center justify-between gap-1 rounded-md px-2 py-1.5 text-xs ${
                        isActive
                          ? 'bg-[#47a141]/15 text-[#138a07] dark:text-[#6bd964] font-semibold'
                          : 'hover:bg-[var(--ol-surface-subtle)] text-[var(--ol-text)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(proj.id);
                          setProjectMenuOpen(false);
                        }}
                        className="flex-1 text-left truncate"
                      >
                        {proj.name}
                        <span className="ml-1.5 text-[10px] opacity-65">
                          ({proj.files.length} files)
                        </span>
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProject(proj.id);
                          }}
                          className="p-1 rounded hover:bg-red-500/15 text-[var(--ol-text-soft)] hover:text-red-500"
                          title={`Delete ${proj.name}`}
                          aria-label={`Delete ${proj.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-[var(--ol-border)] pt-2">
                <div className="px-2 pb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)]">
                  <FolderPlus className="w-3 h-3 text-[#47a141]" />
                  New Project from Template
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {ACADEMIC_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onCreateProjectFromTemplate(tpl.id);
                        setProjectMenuOpen(false);
                      }}
                      className="flex items-start justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-[var(--ol-surface-subtle)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--ol-text)]">
                          {tpl.label}
                        </div>
                        <div className="text-[11px] text-[var(--ol-text-soft)] line-clamp-1">
                          {tpl.subtitle}
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#47a141]/12 text-[#138a07] dark:text-[#6bd964]">
                        {tpl.badge}
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      onCreateProjectFromTemplate('blank');
                      setProjectMenuOpen(false);
                    }}
                    className="rounded-md px-2 py-1.5 text-left text-xs font-medium text-[var(--ol-text-muted)] hover:bg-[var(--ol-surface-subtle)]"
                  >
                    + Blank Article Project
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-white/8 text-[var(--ol-topbar-muted)]">
          {activeFileName}
        </span>
      </div>

      {/* Right: Metrics + Export/Import + Print + Theme + On-demand AI Assistant */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-2 mr-1 px-2.5 py-1 rounded-md bg-white/8 text-[11px] text-[var(--ol-topbar-muted)]">
          <span className="hidden md:inline">
            <strong className="text-[var(--ol-topbar-text)] font-semibold">{wordCount}</strong>{' '}
            words
          </span>
          <span className="hidden md:inline opacity-40">&middot;</span>
          <span>
            <strong
              data-testid="ol-section-count"
              className="text-[var(--ol-topbar-text)] font-semibold"
            >
              {sectionCount}
            </strong>{' '}
            <span className="hidden sm:inline">sections</span>
            <span className="sm:hidden">sec</span>
          </span>
        </div>

        {/* Export / Import menu */}
        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            onClick={() => setExportMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-white/8 hover:bg-white/14 text-[var(--ol-topbar-text)] transition-colors"
            aria-expanded={exportMenuOpen}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
            <ChevronDown className="w-3 h-3 opacity-75" />
          </button>

          {exportMenuOpen && (
            <div className="ol-popover right-0 mt-1.5 w-56 p-1.5 z-40">
              <button
                type="button"
                onClick={() => {
                  onExportTex();
                  setExportMenuOpen(false);
                }}
                className="ol-menu-item"
              >
                <FileCode2 className="w-3.5 h-3.5 text-[#47a141]" />
                Export Active `.tex`
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportBib();
                  setExportMenuOpen(false);
                }}
                className="ol-menu-item"
              >
                <Download className="w-3.5 h-3.5 text-amber-500" />
                Export Project `.bib`
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  setExportMenuOpen(false);
                }}
                className="ol-menu-item"
              >
                <FileJson className="w-3.5 h-3.5 text-sky-500" />
                Export Project JSON
              </button>
              <div className="my-1 border-t border-[var(--ol-border)]" />
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="ol-menu-item"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--ol-text-muted)]" />
                Import `.tex` / `.bib` / JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  onPrintPreview();
                }}
                className="ol-menu-item"
              >
                <Printer className="w-3.5 h-3.5 text-[var(--ol-text-muted)]" />
                Print-to-PDF Preview
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".tex,.bib,.cls,.sty,.json"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>

        <button
          type="button"
          onClick={onCycleTheme}
          className="ol-icon-btn"
          title={`Surface theme: ${themeLabel} (click to cycle)`}
          aria-label={`Surface theme: ${themeLabel}`}
        >
          <ThemeIcon className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-testid="ol-open-ai-btn"
          onClick={onToggleAiDrawer}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            aiDrawerOpen
              ? 'bg-[#47a141] text-white shadow-sm'
              : 'bg-[#47a141]/20 hover:bg-[#47a141]/30 text-[#86ef80] border border-[#47a141]/40'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI LaTeX</span>
        </button>
      </div>
    </header>
  );
}
