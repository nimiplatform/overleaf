import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { compileLatexDocument } from '@/core/latex';
import { loadOverleafWorkspace } from '@/core/storage';
import type { LatexProject, OverleafWorkspaceState, TemplateKind } from '@/core/types';

export const OVERLEAF_INTEGRATION_ID = 'io.github.nimiplatform.overleaf.documents.v1';
export const OVERLEAF_INTEGRATION_DISPLAY_NAME = 'Overleaf · Academic LaTeX Documents';
export const DOCUMENTS_LIST_OP = 'documents.list';
export const DOCUMENTS_EXPORT_TEX_OP = 'documents.export_tex';

export interface DocumentsListInput {
  readonly search?: string;
  readonly limit?: number;
}

export interface DocumentsListOutput {
  readonly totalProjects: number;
  readonly returnedProjects: number;
  readonly activeProjectId: string;
  readonly documents: readonly {
    readonly projectId: string;
    readonly name: string;
    readonly template: TemplateKind;
    readonly title: string;
    readonly documentClass: string;
    readonly mainFileName: string;
    readonly fileNames: readonly string[];
    readonly sectionCount: number;
    readonly wordCount: number;
    readonly errorCount: number;
    readonly warningCount: number;
    readonly updatedAt: string;
  }[];
}

export interface DocumentsExportTexInput {
  readonly projectId?: string;
  readonly fileName?: string;
}

export interface DocumentsExportTexOutput {
  readonly projectId: string;
  readonly projectName: string;
  readonly fileName: string;
  readonly title: string;
  readonly documentClass: string;
  readonly texSource: string;
  readonly bibSource: string;
  readonly sectionCount: number;
  readonly wordCount: number;
  readonly sections: readonly {
    readonly level: 1 | 2 | 3;
    readonly number: string;
    readonly title: string;
  }[];
}

const DOCUMENTS_LIST_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    search: { type: 'string', maxLength: 128 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const DOCUMENTS_LIST_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalProjects: { type: 'integer' },
    returnedProjects: { type: 'integer' },
    activeProjectId: { type: 'string' },
    documents: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          projectId: { type: 'string' },
          name: { type: 'string' },
          template: { type: 'string' },
          title: { type: 'string' },
          documentClass: { type: 'string' },
          mainFileName: { type: 'string' },
          fileNames: { type: 'array', items: { type: 'string' } },
          sectionCount: { type: 'integer' },
          wordCount: { type: 'integer' },
          errorCount: { type: 'integer' },
          warningCount: { type: 'integer' },
          updatedAt: { type: 'string' },
        },
        required: [
          'projectId',
          'name',
          'template',
          'title',
          'documentClass',
          'mainFileName',
          'fileNames',
          'sectionCount',
          'wordCount',
          'errorCount',
          'warningCount',
          'updatedAt',
        ],
      },
    },
  },
  required: ['totalProjects', 'returnedProjects', 'activeProjectId', 'documents'],
});

const DOCUMENTS_EXPORT_TEX_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    projectId: { type: 'string', maxLength: 128 },
    fileName: { type: 'string', maxLength: 160 },
  },
});

const DOCUMENTS_EXPORT_TEX_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    projectId: { type: 'string' },
    projectName: { type: 'string' },
    fileName: { type: 'string' },
    title: { type: 'string' },
    documentClass: { type: 'string' },
    texSource: { type: 'string' },
    bibSource: { type: 'string' },
    sectionCount: { type: 'integer' },
    wordCount: { type: 'integer' },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          level: { type: 'integer' },
          number: { type: 'string' },
          title: { type: 'string' },
        },
        required: ['level', 'number', 'title'],
      },
    },
  },
  required: [
    'projectId',
    'projectName',
    'fileName',
    'title',
    'documentClass',
    'texSource',
    'bibSource',
    'sectionCount',
    'wordCount',
    'sections',
  ],
});

export const OVERLEAF_INTEGRATION_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: DOCUMENTS_LIST_OP,
      displayName: 'List local Overleaf LaTeX projects',
      description:
        'Return local Overleaf LaTeX projects with manuscript titles, document classes, file names, section counts, word counts, and diagnostic counts.',
      inputSchemaJson: DOCUMENTS_LIST_INPUT_SCHEMA,
      outputSchemaJson: DOCUMENTS_LIST_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: DOCUMENTS_EXPORT_TEX_OP,
      displayName: 'Export LaTeX and BibTeX source for a document',
      description:
        'Return the full LaTeX source, combined project BibTeX entries, document outline, and metadata for a local Overleaf project.',
      inputSchemaJson: DOCUMENTS_EXPORT_TEX_INPUT_SCHEMA,
      outputSchemaJson: DOCUMENTS_EXPORT_TEX_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export interface OverleafWorkspaceStoreAdapter {
  readonly readState: () => OverleafWorkspaceState;
}

function getMainTexFile(project: LatexProject) {
  return (
    project.files.find((f) => f.id === project.mainFileId) ??
    project.files.find((f) => f.kind === 'tex') ??
    project.files[0]
  );
}

export function selectDocumentsListSnapshot(
  state: OverleafWorkspaceState,
  filter: DocumentsListInput = {},
): DocumentsListOutput {
  const searchNeedle = filter.search?.trim().toLowerCase() ?? '';
  const limit =
    typeof filter.limit === 'number' && Number.isFinite(filter.limit) && filter.limit > 0
      ? Math.min(100, Math.floor(filter.limit))
      : 50;

  const summarized = state.projects.map((project) => {
    const mainFile = getMainTexFile(project);
    const compiled = compileLatexDocument(mainFile?.content ?? '', project.files);
    const errorCount = compiled.diagnostics.filter((d) => d.severity === 'error').length;
    const warningCount = compiled.diagnostics.filter((d) => d.severity === 'warning').length;
    return {
      projectId: project.id,
      name: project.name,
      template: project.template,
      title: compiled.title,
      documentClass: compiled.documentClass,
      mainFileName: mainFile?.name ?? 'main.tex',
      fileNames: project.files.map((f) => f.name),
      sectionCount: compiled.sectionCount,
      wordCount: compiled.wordCount,
      errorCount,
      warningCount,
      updatedAt: project.updatedAt,
    };
  });

  const matched = summarized.filter((doc) => {
    if (!searchNeedle) return true;
    const hay = `${doc.name} ${doc.title} ${doc.documentClass} ${doc.fileNames.join(' ')}`.toLowerCase();
    return hay.includes(searchNeedle);
  });

  const sliced = matched.slice(0, limit);
  return {
    totalProjects: matched.length,
    returnedProjects: sliced.length,
    activeProjectId: state.activeProjectId,
    documents: sliced,
  };
}

export function exportDocumentTexSnapshot(
  state: OverleafWorkspaceState,
  input: DocumentsExportTexInput = {},
): DocumentsExportTexOutput {
  const requestedProjectId = input.projectId?.trim();
  const project = requestedProjectId
    ? state.projects.find((p) => p.id === requestedProjectId)
    : (state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0]);

  if (!project) {
    throw new Error('OVERLEAF_PROJECT_NOT_FOUND');
  }

  const requestedFile = input.fileName?.trim().toLowerCase();
  const targetFile = requestedFile
    ? project.files.find((f) => f.name.toLowerCase() === requestedFile)
    : getMainTexFile(project);

  if (!targetFile) {
    throw new Error('OVERLEAF_FILE_NOT_FOUND');
  }

  const compiled = compileLatexDocument(targetFile.content, project.files);
  const bibSource = project.files
    .filter((f) => f.kind === 'bib')
    .map((f) => f.content.trim())
    .filter(Boolean)
    .join('\n\n');

  return {
    projectId: project.id,
    projectName: project.name,
    fileName: targetFile.name,
    title: compiled.title,
    documentClass: compiled.documentClass,
    texSource: targetFile.content,
    bibSource,
    sectionCount: compiled.sectionCount,
    wordCount: compiled.wordCount,
    sections: compiled.outline.map((item) => ({
      level: item.level,
      number: item.number,
      title: item.title,
    })),
  };
}

export function dispatchOverleafIntegrationOperation(
  store: OverleafWorkspaceStoreAdapter,
  operation: string,
  inputJson: string,
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim()) {
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('OVERLEAF_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('OVERLEAF_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === DOCUMENTS_LIST_OP) {
    return selectDocumentsListSnapshot(store.readState(), {
      search: typeof obj.search === 'string' ? obj.search : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    });
  }

  if (operation === DOCUMENTS_EXPORT_TEX_OP) {
    return exportDocumentTexSnapshot(store.readState(), {
      projectId: typeof obj.projectId === 'string' ? obj.projectId : undefined,
      fileName: typeof obj.fileName === 'string' ? obj.fileName : undefined,
    });
  }

  throw new Error('OVERLEAF_UNSUPPORTED_OPERATION');
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * without importing runtime code from `@nimiplatform/sdk`.
 */
export function resolveOverleafIntegrationProvider(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand runtime check helper for integration setup, intentionally omitting `action`
 * (since `NimiRequireRuntimeAction` does not include an integration action).
 */
export async function requireOverleafIntegrationRuntime(options: {
  readonly silent?: boolean;
  readonly signal?: AbortSignal;
} = {}): Promise<NimiRequireRuntimeResult> {
  return requireNimiRuntime({
    feature: 'Overleaf Documents Integration',
    ...(options.silent !== undefined ? { silent: options.silent } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

export async function serveOverleafIntegrationScope(
  provider: NimiAppIntegrationProvider,
  store: OverleafWorkspaceStoreAdapter,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: OVERLEAF_INTEGRATION_ID,
    displayName: OVERLEAF_INTEGRATION_DISPLAY_NAME,
    skill:
      'List local Overleaf LaTeX projects with outline/word counts and export full .tex and .bib source code.',
    operations: [...OVERLEAF_INTEGRATION_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('OVERLEAF_TARGET_MISMATCH');
          }
          const payload = dispatchOverleafIntegrationOperation(
            store,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^OVERLEAF_[A-Z_]+$/u.test(cause.message)
              ? cause.message
              : 'OVERLEAF_OPERATION_FAILED';
        }

        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.overleaf.documents.v1`
 * whenever a connected Runtime scope provides `scope.client.integration`.
 */
export function attachOverleafIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly store?: OverleafWorkspaceStoreAdapter;
  } = {},
): () => void {
  const store: OverleafWorkspaceStoreAdapter = options.store ?? {
    readState: () => loadOverleafWorkspace(),
  };

  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveOverleafIntegrationProvider(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveOverleafIntegrationScope(provider, store, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
