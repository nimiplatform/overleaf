import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider, NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { createDefaultWorkspaceState } from '@/core/templates';
import {
  COPILOT_MAX_TOKENS,
  draftLatexWithAi,
  LATEX_COPILOT_SLOT_ID,
  parseLatexCopilotResponse,
  polishLatexWithAi,
} from './copilot';
import {
  dispatchOverleafIntegrationOperation,
  DOCUMENTS_EXPORT_TEX_OP,
  DOCUMENTS_LIST_OP,
  OVERLEAF_INTEGRATION_ID,
  OVERLEAF_INTEGRATION_OPERATIONS,
  serveOverleafIntegrationScope,
} from './documents-provider';
import {
  attachPassiveNimiLifecycle,
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  registerActiveNimiOperation,
  type NimiShellElement,
  type RequireRuntimeFn,
} from './runtime';

function createMockRuntime(events: readonly NimiLocalAppTextTurnEvent[]): {
  requireRuntimeFn: RequireRuntimeFn;
  capturedTurnInput: { current: unknown };
} {
  const capturedTurnInput: { current: unknown } = { current: null };
  const requireRuntimeFn: RequireRuntimeFn = vi.fn(async () => ({
    ok: true,
    scope: {
      signal: new AbortController().signal,
      client: {
        ai: {
          text: {
            streamTurn: async (input: unknown) => {
              capturedTurnInput.current = input;
              async function* gen() {
                for (const ev of events) {
                  yield ev;
                }
              }
              const iter = gen();
              return {
                cancel: async () => undefined,
                [Symbol.asyncIterator]: () => iter,
              };
            },
          },
        },
      },
    },
  })) as unknown as RequireRuntimeFn;

  return { requireRuntimeFn, capturedTurnInput };
}

describe('AI LaTeX Copilot parser & runtime turns', () => {
  it('parses fenced JSON responses with structured LaTeX and optional BibTeX', () => {
    const raw = `Here is your requested section:
\`\`\`json
{
  "title": "CRDT Strong Eventual Consistency",
  "explanation": "Formalizes SEC with a theorem, proof, equation, and comparison table.",
  "latexSnippet": "\\\\section{CRDT Strong Eventual Consistency}\\n\\\\begin{theorem}\\nAll replicas converge.\\\\end{theorem}",
  "optionalBibEntry": "@article{crdt2026, author={Alice}, title={SEC}, year={2026}}"
}
\`\`\``;

    const parsed = parseLatexCopilotResponse(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.result.title).toBe('CRDT Strong Eventual Consistency');
      expect(parsed.result.latexSnippet).toContain('\\section{CRDT Strong Eventual Consistency}');
      expect(parsed.result.optionalBibEntry).toContain('@article{crdt2026');
    }
  });

  it('recovers unescaped LaTeX backslashes inside LLM JSON payloads', () => {
    const sloppyLlmOutput = `{
      "title": "Convergence",
      "explanation": "Adds a theorem and fraction equation.",
      "latexSnippet": "\\section{Convergence}\\n\\begin{equation}\\frac{1}{n}\\sum_{i=1}^n x_i\\end{equation}",
      "optionalBibEntry": ""
    }`;

    const parsed = parseLatexCopilotResponse(sloppyLlmOutput);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.result.latexSnippet).toContain('\\section{Convergence}');
      expect(parsed.result.latexSnippet).toContain('\\begin{equation}');
      expect(parsed.result.latexSnippet).toContain('\\frac{1}{n}');
    }
  });

  it('returns clean errors for missing JSON or empty latexSnippet', () => {
    expect(parseLatexCopilotResponse('Not JSON at all').ok).toBe(false);
    expect(parseLatexCopilotResponse('{"title":"Empty","latexSnippet":""}').ok).toBe(false);
  });

  it('calls requireNimiRuntime with latex_copilot slot and maxTokens 2400', async () => {
    const payload = JSON.stringify({
      title: 'SEC Section',
      explanation: 'Added section.',
      latexSnippet: '\\section{SEC}\nDone.',
      optionalBibEntry: '',
    });
    const { requireRuntimeFn, capturedTurnInput } = createMockRuntime([
      { type: 'delta', text: '```json\n' + payload } as NimiLocalAppTextTurnEvent,
      { type: 'delta', text: '\n```' } as NimiLocalAppTextTurnEvent,
      { type: 'completed' } as NimiLocalAppTextTurnEvent,
    ]);

    const outcome = await draftLatexWithAi({
      prompt: 'Draft SEC theorem',
      documentTitle: 'Paper',
      documentClass: 'IEEEtran',
      existingSectionTitles: ['Introduction'],
      requireRuntimeFn,
    });

    expect(requireRuntimeFn).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'AI LaTeX Assistant',
        slotId: LATEX_COPILOT_SLOT_ID,
      }),
    );
    expect(capturedTurnInput.current).toMatchObject({
      selection: { slotId: LATEX_COPILOT_SLOT_ID },
      maxTokens: COPILOT_MAX_TOKENS,
    });
    expect(outcome.status).toBe('completed');
    if (outcome.status === 'completed') {
      expect(outcome.data.latexSnippet).toContain('\\section{SEC}');
    }
  });

  it('returns connection-required cleanly when runtime is unavailable', async () => {
    const blockedRuntime: RequireRuntimeFn = vi.fn(async () => ({
      ok: false,
      reason: 'Connect Nimi PC',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    })) as unknown as RequireRuntimeFn;

    const outcome = await polishLatexWithAi({
      instruction: 'Fix errors',
      activeFileName: 'main.tex',
      activeSource: '\\section{Hi}',
      diagnostics: [],
      requireRuntimeFn: blockedRuntime,
    });

    expect(outcome.status).toBe('connection-required');
  });
});

describe('Overleaf cross-app integration provider (overleaf.documents.v1)', () => {
  it('declares documents.list and documents.export_tex with retryPolicy none and supportsCancel false', () => {
    expect(OVERLEAF_INTEGRATION_ID).toBe('io.github.nimiplatform.overleaf.documents.v1');
    expect(OVERLEAF_INTEGRATION_OPERATIONS).toHaveLength(2);
    for (const op of OVERLEAF_INTEGRATION_OPERATIONS) {
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
      expect(op.effect).toBe('read');
    }
    expect(OVERLEAF_INTEGRATION_OPERATIONS.map((o) => o.name)).toEqual([
      DOCUMENTS_LIST_OP,
      DOCUMENTS_EXPORT_TEX_OP,
    ]);
  });

  it('dispatches documents.list and documents.export_tex over local workspace state', () => {
    const state = createDefaultWorkspaceState();
    const store = { readState: () => state };

    const listed = dispatchOverleafIntegrationOperation(
      store,
      DOCUMENTS_LIST_OP,
      JSON.stringify({ search: 'IEEE' }),
    ) as { totalProjects: number; documents: { name: string; documentClass: string }[] };

    expect(listed.totalProjects).toBe(1);
    expect(listed.documents[0].name).toBe('IEEE Double-Column Paper');
    expect(listed.documents[0].documentClass).toBe('IEEEtran');

    const exported = dispatchOverleafIntegrationOperation(
      store,
      DOCUMENTS_EXPORT_TEX_OP,
      JSON.stringify({ projectId: state.activeProjectId }),
    ) as { fileName: string; texSource: string; bibSource: string; sectionCount: number };

    expect(exported.fileName).toBe('main.tex');
    expect(exported.texSource).toContain('\\documentclass[conference,twocolumn]{IEEEtran}');
    expect(exported.bibSource).toContain('@inproceedings{shapiro2011');
    expect(exported.sectionCount).toBeGreaterThan(0);

    expect(() =>
      dispatchOverleafIntegrationOperation(store, 'documents.unknown', '{}'),
    ).toThrow('OVERLEAF_UNSUPPORTED_OPERATION');
  });

  it('registers, polls, completes, and unregisters via scope.client.integration', async () => {
    const state = createDefaultWorkspaceState();
    const controller = new AbortController();
    const completedCalls: { callId: string; resultJson: string; errorCode: string }[] = [];
    let pollCount = 0;

    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn(async () => ({ targetRef: 'target-overleaf-1' })),
      unregisterProvider: vi.fn(async () => undefined),
      pollProvider: vi.fn(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            calls: [
              {
                callId: 'call-1',
                targetRef: 'target-overleaf-1',
                operation: DOCUMENTS_LIST_OP,
                inputJson: '{}',
              },
            ],
          };
        }
        controller.abort();
        return { calls: [] };
      }),
      completeProvider: vi.fn(async (req) => {
        completedCalls.push(req);
      }),
    } as unknown as NimiAppIntegrationProvider;

    await serveOverleafIntegrationScope(provider, { readState: () => state }, controller.signal);

    expect(provider.registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({ integrationId: OVERLEAF_INTEGRATION_ID }),
    );
    expect(completedCalls).toHaveLength(1);
    expect(completedCalls[0].errorCode).toBe('');
    expect(JSON.parse(completedCalls[0].resultJson).totalProjects).toBe(4);
    expect(provider.unregisterProvider).toHaveBeenCalledWith({
      targetRef: 'target-overleaf-1',
    });
  });

  it('aborts in-flight operations on transient disconnect while retaining local state', () => {
    const shell = new EventTarget() as unknown as NimiShellElement;
    const cancelSpy = vi.fn();
    const transientSpy = vi.fn();
    const clearedSpy = vi.fn();

    const unregister = registerActiveNimiOperation(cancelSpy);
    const detach = attachPassiveNimiLifecycle({
      shell,
      onTransientDisconnect: transientSpy,
      onAccountSessionCleared: clearedSpy,
    });

    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(transientSpy).toHaveBeenCalledTimes(1);
    expect(clearedSpy).not.toHaveBeenCalled();

    unregister();
    detach();
  });
});
