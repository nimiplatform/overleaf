import { createDefaultWorkspaceState } from './templates';
import type { LatexProject, OverleafWorkspaceState, ProjectFile } from './types';

export const OVERLEAF_STORAGE_KEY = 'overleaf.nimi.workspace.v1';

function isValidFile(raw: unknown): raw is ProjectFile {
  if (!raw || typeof raw !== 'object') return false;
  const f = raw as Record<string, unknown>;
  return (
    typeof f.id === 'string' &&
    typeof f.name === 'string' &&
    (f.kind === 'tex' || f.kind === 'bib' || f.kind === 'cls') &&
    typeof f.content === 'string'
  );
}

function isValidProject(raw: unknown): raw is LatexProject {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.mainFileId === 'string' &&
    Array.isArray(p.files) &&
    p.files.length > 0 &&
    p.files.every(isValidFile)
  );
}

export function loadOverleafWorkspace(): OverleafWorkspaceState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultWorkspaceState();
  }
  try {
    const raw = window.localStorage.getItem(OVERLEAF_STORAGE_KEY);
    if (!raw) {
      const defaults = createDefaultWorkspaceState();
      saveOverleafWorkspace(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.projects)) {
      return createDefaultWorkspaceState();
    }
    const validProjects = parsed.projects.filter(isValidProject);
    if (validProjects.length === 0) {
      return createDefaultWorkspaceState();
    }

    const activeProject =
      validProjects.find((p) => p.id === parsed.activeProjectId) ?? validProjects[0];
    const activeFile =
      activeProject.files.find((f) => f.id === parsed.activeFileId) ??
      activeProject.files.find((f) => f.id === activeProject.mainFileId) ??
      activeProject.files[0];

    const theme =
      parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'auto'
        ? parsed.theme
        : 'auto';
    const previewZoom =
      typeof parsed.previewZoom === 'number' &&
      Number.isFinite(parsed.previewZoom) &&
      parsed.previewZoom >= 60 &&
      parsed.previewZoom <= 180
        ? parsed.previewZoom
        : 100;

    return {
      version: 1,
      activeProjectId: activeProject.id,
      activeFileId: activeFile.id,
      theme,
      autoCompile: typeof parsed.autoCompile === 'boolean' ? parsed.autoCompile : true,
      previewZoom,
      projects: validProjects,
    };
  } catch {
    return createDefaultWorkspaceState();
  }
}

export function saveOverleafWorkspace(state: OverleafWorkspaceState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OVERLEAF_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted preview contexts.
  }
}
