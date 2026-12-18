import type { LatexProject, ProjectFile, ProjectFileKind, TemplateKind } from './types';

export interface OverleafProjectExportBundle {
  readonly format: 'overleaf-nimi-project-v1';
  readonly exportedAt: string;
  readonly project: {
    readonly name: string;
    readonly template: TemplateKind;
    readonly mainFileName: string;
    readonly files: readonly {
      readonly name: string;
      readonly kind: ProjectFileKind;
      readonly content: string;
    }[];
  };
}

export function inferFileKind(filename: string): ProjectFileKind {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.bib')) return 'bib';
  if (lower.endsWith('.cls') || lower.endsWith('.sty')) return 'cls';
  return 'tex';
}

export function sanitizeFileName(rawName: string, fallbackKind: ProjectFileKind = 'tex'): string {
  const cleaned = rawName
    .trim()
    .replace(/[/\\:*?"<>|]+/gu, '-')
    .replace(/^\.+|\.+$/gu, '');
  if (!cleaned) return `untitled.${fallbackKind}`;
  if (/\.(tex|bib|cls|sty)$/iu.test(cleaned)) return cleaned;
  return `${cleaned}.${fallbackKind}`;
}

export function exportProjectToJson(project: LatexProject, now: Date = new Date()): string {
  const mainFile =
    project.files.find((f) => f.id === project.mainFileId) ?? project.files[0];

  const bundle: OverleafProjectExportBundle = {
    format: 'overleaf-nimi-project-v1',
    exportedAt: now.toISOString(),
    project: {
      name: project.name,
      template: project.template,
      mainFileName: mainFile?.name ?? 'main.tex',
      files: project.files.map((f) => ({
        name: f.name,
        kind: f.kind,
        content: f.content,
      })),
    },
  };

  return JSON.stringify(bundle, null, 2);
}

export function importProjectFromJson(
  rawJson: string,
  now: Date = new Date(),
): { readonly ok: true; readonly project: LatexProject } | { readonly ok: false; readonly error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON file: could not parse project archive.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON project object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const inner =
    obj.project && typeof obj.project === 'object' && !Array.isArray(obj.project)
      ? (obj.project as Record<string, unknown>)
      : obj;

  const name =
    typeof inner.name === 'string' && inner.name.trim()
      ? inner.name.trim()
      : 'Imported LaTeX Project';

  const rawFiles = Array.isArray(inner.files) ? inner.files : [];
  const nowIso = now.toISOString();
  const projectId = `proj_import_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`;

  const files: ProjectFile[] = [];
  const seenNames = new Set<string>();

  for (let idx = 0; idx < rawFiles.length; idx += 1) {
    const item = rawFiles[idx];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const f = item as Record<string, unknown>;
    const rawFileName = typeof f.name === 'string' ? f.name.trim() : '';
    const content = typeof f.content === 'string' ? f.content : '';
    if (!rawFileName) continue;

    const kind: ProjectFileKind =
      f.kind === 'tex' || f.kind === 'bib' || f.kind === 'cls'
        ? f.kind
        : inferFileKind(rawFileName);
    const safeName = sanitizeFileName(rawFileName, kind);
    if (seenNames.has(safeName.toLowerCase())) continue;
    seenNames.add(safeName.toLowerCase());

    files.push({
      id: `${projectId}_file_${idx}`,
      name: safeName,
      kind,
      content,
      updatedAt: nowIso,
    });
  }

  if (files.length === 0) {
    return {
      ok: false,
      error: 'No valid .tex, .bib, or .cls files were found in the project JSON.',
    };
  }

  const mainFileName =
    typeof inner.mainFileName === 'string' ? inner.mainFileName.trim().toLowerCase() : '';
  const mainFile =
    files.find((f) => f.name.toLowerCase() === mainFileName) ??
    files.find((f) => f.kind === 'tex') ??
    files[0];

  const rawTemplate = inner.template;
  const template: TemplateKind =
    rawTemplate === 'ieee' ||
    rawTemplate === 'arxiv' ||
    rawTemplate === 'beamer' ||
    rawTemplate === 'cv' ||
    rawTemplate === 'blank'
      ? rawTemplate
      : 'blank';

  return {
    ok: true,
    project: {
      id: projectId,
      name,
      template,
      mainFileId: mainFile.id,
      files,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
