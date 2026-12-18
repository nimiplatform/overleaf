import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiCopilotDrawer } from '@/components/AiCopilotDrawer';
import { FileTreeSidebar } from '@/components/FileTreeSidebar';
import { LatexEditorPane } from '@/components/LatexEditorPane';
import { PaperPreviewPane } from '@/components/PaperPreviewPane';
import { TopHeader } from '@/components/TopHeader';
import { mergeBibEntryIntoSource, parseBibTex } from '@/core/bibtex';
import { compileLatexDocument, insertLatexSnippetIntoDocument } from '@/core/latex';
import {
  exportProjectToJson,
  importProjectFromJson,
  inferFileKind,
  sanitizeFileName,
  triggerTextDownload,
} from '@/core/portability';
import { loadOverleafWorkspace, saveOverleafWorkspace } from '@/core/storage';
import { createProjectFromTemplate } from '@/core/templates';
import type {
  CompiledLatexDocument,
  LatexProject,
  OverleafWorkspaceState,
  ProjectFile,
  ProjectFileKind,
  TemplateKind,
  ThemePreference,
} from '@/core/types';
import type { LatexCopilotResult } from '@/nimi/copilot';
import { attachOverleafIntegrationProvider } from '@/nimi/documents-provider';
import {
  attachPassiveNimiLifecycle,
  type NimiShellElement,
  type RequireRuntimeFn,
} from '@/nimi/runtime';

export interface AppProps {
  readonly initialState?: OverleafWorkspaceState;
  readonly requireRuntimeFn?: RequireRuntimeFn;
  readonly shell?: NimiShellElement | null;
}

function resolveTargetTexFile(project: LatexProject, activeFile: ProjectFile): ProjectFile {
  if (activeFile.kind === 'tex') return activeFile;
  return (
    project.files.find((f) => f.id === project.mainFileId) ??
    project.files.find((f) => f.kind === 'tex') ??
    activeFile
  );
}

export function App({ initialState, requireRuntimeFn, shell }: AppProps = {}) {
  const [workspace, setWorkspace] = useState<OverleafWorkspaceState>(
    () => initialState ?? loadOverleafWorkspace(),
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [jumpTarget, setJumpTarget] = useState<{ readonly line: number; readonly token: number } | null>(
    null,
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const activeProject = useMemo(
    () =>
      workspace.projects.find((p) => p.id === workspace.activeProjectId) ??
      workspace.projects[0],
    [workspace.projects, workspace.activeProjectId],
  );

  const activeFile = useMemo(
    () =>
      activeProject.files.find((f) => f.id === workspace.activeFileId) ??
      activeProject.files.find((f) => f.id === activeProject.mainFileId) ??
      activeProject.files[0],
    [activeProject, workspace.activeFileId],
  );

  const targetTexFile = useMemo(
    () => resolveTargetTexFile(activeProject, activeFile),
    [activeProject, activeFile],
  );

  // Live compilation snapshot
  const liveCompiled = useMemo(
    () => compileLatexDocument(targetTexFile.content, activeProject.files),
    [targetTexFile.content, activeProject.files],
  );

  const [manualSnapshot, setManualSnapshot] = useState<{
    readonly key: string;
    readonly compiled: CompiledLatexDocument;
  } | null>(null);

  const currentSourceKey = useMemo(
    () =>
      `${activeProject.id}:${targetTexFile.id}:${activeProject.files.map((f) => f.content).join('\u0000')}`,
    [activeProject.id, targetTexFile.id, activeProject.files],
  );

  const displayedCompiled = workspace.autoCompile
    ? liveCompiled
    : (manualSnapshot?.compiled ?? liveCompiled);
  const hasUncompiledEdits =
    !workspace.autoCompile &&
    manualSnapshot !== null &&
    manualSnapshot.key !== currentSourceKey;

  const bibEntries = useMemo(
    () =>
      activeProject.files
        .filter((f) => f.kind === 'bib')
        .flatMap((f) => parseBibTex(f.content)),
    [activeProject.files],
  );

  const resolvedLabels = useMemo(
    () => Object.values(displayedCompiled.labelMap),
    [displayedCompiled.labelMap],
  );

  // Persist workspace to localStorage
  useEffect(() => {
    saveOverleafWorkspace(workspace);
  }, [workspace]);

  // Apply surface_tone preference
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (workspace.theme === 'auto') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = workspace.theme;
    }
  }, [workspace.theme]);

  // Passive Nimi v2 lifecycle & cross-app documents integration
  useEffect(() => {
    const detachLifecycle = attachPassiveNimiLifecycle({
      shell,
      // Explicitly retain all local .tex/.bib/.cls edits on transient disconnect!
      onTransientDisconnect: () => undefined,
      onAccountSessionCleared: () => undefined,
    });
    const detachProvider = attachOverleafIntegrationProvider({
      shell,
      store: {
        readState: () => workspaceRef.current,
      },
    });
    return () => {
      detachLifecycle();
      detachProvider();
    };
  }, [shell]);

  // Ephemeral status toast auto-clear
  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  const mutateActiveProject = useCallback(
    (updater: (proj: LatexProject) => LatexProject, nextActiveFileId?: string) => {
      const nowIso = new Date().toISOString();
      setWorkspace((prev) => {
        const updatedProjects = prev.projects.map((proj) =>
          proj.id === prev.activeProjectId ? { ...updater(proj), updatedAt: nowIso } : proj,
        );
        return {
          ...prev,
          activeFileId: nextActiveFileId ?? prev.activeFileId,
          projects: updatedProjects,
        };
      });
    },
    [],
  );

  const handleSelectProject = useCallback((projectId: string) => {
    setWorkspace((prev) => {
      const nextProj = prev.projects.find((p) => p.id === projectId);
      if (!nextProj) return prev;
      return {
        ...prev,
        activeProjectId: nextProj.id,
        activeFileId: nextProj.mainFileId,
      };
    });
    setManualSnapshot(null);
  }, []);

  const handleCreateProjectFromTemplate = useCallback((template: TemplateKind) => {
    const created = createProjectFromTemplate(template);
    setWorkspace((prev) => ({
      ...prev,
      activeProjectId: created.id,
      activeFileId: created.mainFileId,
      projects: [created, ...prev.projects],
    }));
    setManualSnapshot(null);
    setStatusNotice(`Created "${created.name}" from template.`);
  }, []);

  const handleDeleteProject = useCallback((projectId: string) => {
    setWorkspace((prev) => {
      if (prev.projects.length <= 1) return prev;
      const remaining = prev.projects.filter((p) => p.id !== projectId);
      const nextActive =
        prev.activeProjectId === projectId
          ? remaining[0]
          : (remaining.find((p) => p.id === prev.activeProjectId) ?? remaining[0]);
      return {
        ...prev,
        activeProjectId: nextActive.id,
        activeFileId:
          prev.activeProjectId === projectId ? nextActive.mainFileId : prev.activeFileId,
        projects: remaining,
      };
    });
    setManualSnapshot(null);
  }, []);

  const handleSelectFile = useCallback((fileId: string) => {
    setWorkspace((prev) => ({ ...prev, activeFileId: fileId }));
  }, []);

  const handleCreateFile = useCallback(
    (rawName: string, kind: ProjectFileKind) => {
      const safeName = sanitizeFileName(rawName, kind);
      const nowIso = new Date().toISOString();
      const newFile: ProjectFile = {
        id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: safeName,
        kind,
        content:
          kind === 'tex'
            ? `% ${safeName}\n\\section{New Section}\n\\label{sec:${safeName.replace(/[^a-z0-9]/giu, '')}}\n\nWrite LaTeX content here.\n`
            : kind === 'bib'
              ? `@article{example2026,\n  author  = {Author Name},\n  title   = {Sample Reference},\n  journal = {Journal of Examples},\n  year    = {2026}\n}\n`
              : `% ${safeName} — Custom LaTeX class notes\n`,
        updatedAt: nowIso,
      };
      mutateActiveProject(
        (proj) => ({ ...proj, files: [...proj.files, newFile] }),
        newFile.id,
      );
    },
    [mutateActiveProject],
  );

  const handleRenameFile = useCallback(
    (fileId: string, rawNewName: string) => {
      mutateActiveProject((proj) => ({
        ...proj,
        files: proj.files.map((f) => {
          if (f.id !== fileId) return f;
          const kind = inferFileKind(rawNewName);
          return {
            ...f,
            name: sanitizeFileName(rawNewName, kind),
            kind,
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [mutateActiveProject],
  );

  const handleDeleteFile = useCallback(
    (fileId: string) => {
      setWorkspace((prev) => {
        const proj = prev.projects.find((p) => p.id === prev.activeProjectId);
        if (!proj || proj.files.length <= 1) return prev;
        const remaining = proj.files.filter((f) => f.id !== fileId);
        const nextMainId =
          proj.mainFileId === fileId
            ? (remaining.find((f) => f.kind === 'tex')?.id ?? remaining[0].id)
            : proj.mainFileId;
        const nextActiveFileId =
          prev.activeFileId === fileId ? nextMainId : prev.activeFileId;
        return {
          ...prev,
          activeFileId: nextActiveFileId,
          projects: prev.projects.map((p) =>
            p.id === proj.id
              ? { ...p, mainFileId: nextMainId, files: remaining, updatedAt: new Date().toISOString() }
              : p,
          ),
        };
      });
    },
    [],
  );

  const handleSetMainFile = useCallback(
    (fileId: string) => {
      mutateActiveProject((proj) => ({ ...proj, mainFileId: fileId }));
    },
    [mutateActiveProject],
  );

  const handleChangeFileContent = useCallback(
    (nextContent: string) => {
      const nowIso = new Date().toISOString();
      setWorkspace((prev) => ({
        ...prev,
        projects: prev.projects.map((proj) =>
          proj.id === prev.activeProjectId
            ? {
                ...proj,
                updatedAt: nowIso,
                files: proj.files.map((f) =>
                  f.id === prev.activeFileId ? { ...f, content: nextContent, updatedAt: nowIso } : f,
                ),
              }
            : proj,
        ),
      }));
    },
    [],
  );

  const handleRecompile = useCallback(() => {
    setManualSnapshot({
      key: currentSourceKey,
      compiled: compileLatexDocument(targetTexFile.content, activeProject.files),
    });
  }, [currentSourceKey, targetTexFile.content, activeProject.files]);

  const handleToggleAutoCompile = useCallback(
    (enabled: boolean) => {
      setWorkspace((prev) => ({ ...prev, autoCompile: enabled }));
      if (!enabled) {
        setManualSnapshot({ key: currentSourceKey, compiled: liveCompiled });
      } else {
        setManualSnapshot(null);
      }
    },
    [currentSourceKey, liveCompiled],
  );

  const handleZoomChange = useCallback((nextZoom: number) => {
    setWorkspace((prev) => ({ ...prev, previewZoom: nextZoom }));
  }, []);

  const handleCycleTheme = useCallback(() => {
    const order: readonly ThemePreference[] = ['auto', 'light', 'dark'];
    setWorkspace((prev) => {
      const idx = order.indexOf(prev.theme);
      return { ...prev, theme: order[(idx + 1) % order.length] };
    });
  }, []);

  const handleExportTex = useCallback(() => {
    triggerTextDownload(targetTexFile.name, targetTexFile.content, 'application/x-tex;charset=utf-8');
    setStatusNotice(`Exported ${targetTexFile.name}`);
  }, [targetTexFile]);

  const handleExportBib = useCallback(() => {
    const bibFiles = activeProject.files.filter((f) => f.kind === 'bib');
    const combined = bibFiles.map((f) => f.content.trim()).filter(Boolean).join('\n\n');
    const filename = bibFiles[0]?.name ?? 'references.bib';
    triggerTextDownload(filename, combined || '% Empty BibTeX file\n', 'application/x-bibtex;charset=utf-8');
    setStatusNotice(`Exported ${filename}`);
  }, [activeProject.files]);

  const handleExportJson = useCallback(() => {
    const json = exportProjectToJson(activeProject);
    const slug = activeProject.name.toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '') || 'project';
    triggerTextDownload(`${slug}.overleaf-project.json`, json, 'application/json;charset=utf-8');
    setStatusNotice(`Exported ${slug}.overleaf-project.json`);
  }, [activeProject]);

  const handleImportFiles = useCallback(
    (fileList: FileList) => {
      const filesArray = Array.from(fileList);
      void Promise.all(
        filesArray.map(async (f) => ({ name: f.name, text: await f.text() })),
      ).then((loaded) => {
        for (const item of loaded) {
          if (item.name.toLowerCase().endsWith('.json')) {
            const parsed = importProjectFromJson(item.text);
            if (parsed.ok) {
              setWorkspace((prev) => ({
                ...prev,
                activeProjectId: parsed.project.id,
                activeFileId: parsed.project.mainFileId,
                projects: [parsed.project, ...prev.projects],
              }));
              setManualSnapshot(null);
              setStatusNotice(`Imported project "${parsed.project.name}".`);
            } else {
              setStatusNotice(parsed.error);
            }
          } else {
            const kind = inferFileKind(item.name);
            const safeName = sanitizeFileName(item.name, kind);
            const nowIso = new Date().toISOString();
            mutateActiveProject((proj) => {
              const existing = proj.files.find(
                (f) => f.name.toLowerCase() === safeName.toLowerCase(),
              );
              if (existing) {
                return {
                  ...proj,
                  files: proj.files.map((f) =>
                    f.id === existing.id ? { ...f, content: item.text, updatedAt: nowIso } : f,
                  ),
                };
              }
              return {
                ...proj,
                files: [
                  ...proj.files,
                  {
                    id: `file_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    name: safeName,
                    kind,
                    content: item.text,
                    updatedAt: nowIso,
                  },
                ],
              };
            });
            setStatusNotice(`Imported ${safeName} into "${activeProject.name}".`);
          }
        }
      });
    },
    [activeProject.name, mutateActiveProject],
  );

  const handlePrintPreview = useCallback(() => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }, []);

  const handleInsertAiLatex = useCallback(
    (result: LatexCopilotResult) => {
      const nowIso = new Date().toISOString();
      setWorkspace((prev) => {
        const proj =
          prev.projects.find((p) => p.id === prev.activeProjectId) ?? prev.projects[0];
        const currFile =
          proj.files.find((f) => f.id === prev.activeFileId) ?? proj.files[0];
        const texFile = resolveTargetTexFile(proj, currFile);
        const updatedTex = insertLatexSnippetIntoDocument(texFile.content, result.latexSnippet);

        let updatedFiles = proj.files.map((f) =>
          f.id === texFile.id ? { ...f, content: updatedTex, updatedAt: nowIso } : f,
        );

        // Optionally merge companion BibTeX entry if provided
        if (result.optionalBibEntry.trim()) {
          const bibIdx = updatedFiles.findIndex((f) => f.kind === 'bib');
          if (bibIdx >= 0) {
            const merged = mergeBibEntryIntoSource(
              updatedFiles[bibIdx].content,
              result.optionalBibEntry,
            );
            if (merged.addedKey) {
              updatedFiles = updatedFiles.map((f, idx) =>
                idx === bibIdx ? { ...f, content: merged.updated, updatedAt: nowIso } : f,
              );
            }
          } else {
            const merged = mergeBibEntryIntoSource('', result.optionalBibEntry);
            if (merged.addedKey) {
              updatedFiles = [
                ...updatedFiles,
                {
                  id: `file_bib_${Date.now()}`,
                  name: 'references.bib',
                  kind: 'bib',
                  content: merged.updated,
                  updatedAt: nowIso,
                },
              ];
            }
          }
        }

        return {
          ...prev,
          activeFileId: texFile.id,
          projects: prev.projects.map((p) =>
            p.id === proj.id ? { ...p, files: updatedFiles, updatedAt: nowIso } : p,
          ),
        };
      });

      // Force immediate preview sync even if auto-compile was toggled off
      setManualSnapshot(null);
      setStatusNotice(`Inserted "${result.title}" into ${targetTexFile.name}.`);
    },
    [targetTexFile.name],
  );

  const handleJumpToLine = useCallback((line: number) => {
    setJumpTarget((prev) => ({ line, token: (prev?.token ?? 0) + 1 }));
  }, []);

  return (
    <div className="ol-shell h-screen w-screen flex flex-col overflow-hidden bg-[var(--ol-bg)] text-[var(--ol-text)]">
      <TopHeader
        projects={workspace.projects}
        activeProject={activeProject}
        activeFileName={activeFile.name}
        sectionCount={displayedCompiled.sectionCount}
        wordCount={displayedCompiled.wordCount}
        sidebarOpen={sidebarOpen}
        theme={workspace.theme}
        aiDrawerOpen={aiDrawerOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onSelectProject={handleSelectProject}
        onCreateProjectFromTemplate={handleCreateProjectFromTemplate}
        onDeleteProject={handleDeleteProject}
        onExportTex={handleExportTex}
        onExportBib={handleExportBib}
        onExportJson={handleExportJson}
        onImportFiles={handleImportFiles}
        onPrintPreview={handlePrintPreview}
        onCycleTheme={handleCycleTheme}
        onToggleAiDrawer={() => setAiDrawerOpen((v) => !v)}
      />

      {/* 3-Pane Overleaf Academic IDE */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {sidebarOpen && (
          <FileTreeSidebar
            project={activeProject}
            activeFileId={activeFile.id}
            outline={displayedCompiled.outline}
            onSelectFile={handleSelectFile}
            onCreateFile={handleCreateFile}
            onRenameFile={handleRenameFile}
            onDeleteFile={handleDeleteFile}
            onSetMainFile={handleSetMainFile}
            onJumpToLine={handleJumpToLine}
          />
        )}

        <LatexEditorPane
          file={activeFile}
          diagnostics={liveCompiled.diagnostics}
          bibEntries={bibEntries}
          labels={resolvedLabels}
          jumpTarget={jumpTarget}
          onChangeContent={handleChangeFileContent}
          onRecompile={handleRecompile}
        />

        <PaperPreviewPane
          compiled={displayedCompiled}
          autoCompile={workspace.autoCompile}
          previewZoom={workspace.previewZoom}
          hasUncompiledEdits={hasUncompiledEdits}
          onRecompile={handleRecompile}
          onToggleAutoCompile={handleToggleAutoCompile}
          onZoomChange={handleZoomChange}
          onPrintPreview={handlePrintPreview}
        />
      </main>

      {/* Ephemeral non-intrusive feedback toast */}
      {statusNotice && (
        <div
          role="status"
          className="no-print fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#1e293b] text-white shadow-lg border border-white/10"
        >
          {statusNotice}
        </div>
      )}

      {/* On-demand AI LaTeX & Equation Assistant Drawer */}
      <AiCopilotDrawer
        open={aiDrawerOpen}
        documentTitle={displayedCompiled.title}
        documentClass={displayedCompiled.documentClass}
        existingSectionTitles={displayedCompiled.outline.map((o) => o.title)}
        activeFileName={activeFile.name}
        activeSource={targetTexFile.content}
        diagnostics={liveCompiled.diagnostics}
        requireRuntimeFn={requireRuntimeFn}
        onClose={() => setAiDrawerOpen(false)}
        onInsertLatex={handleInsertAiLatex}
      />
    </div>
  );
}
export default App;
