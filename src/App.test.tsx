import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { App } from './App';
import { createDefaultWorkspaceState } from './core/templates';
import { SAMPLE_LATEX_PROMPT } from './nimi/copilot';
import type { NimiShellElement, RequireRuntimeFn } from './nimi/runtime';

function makeStreamingRuntime(jsonPayload: object): RequireRuntimeFn {
  const fenced = '```json\n' + JSON.stringify(jsonPayload) + '\n```';
  return vi.fn(async () => ({
    ok: true,
    scope: {
      signal: new AbortController().signal,
      client: {
        ai: {
          text: {
            streamTurn: async () => {
              async function* gen(): AsyncGenerator<NimiLocalAppTextTurnEvent> {
                yield { type: 'delta', text: fenced } as NimiLocalAppTextTurnEvent;
                yield { type: 'completed' } as NimiLocalAppTextTurnEvent;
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
}

describe('Overleaf App UI workflows & Nimi v2 non-intrusive contract', () => {
  it('mounts 3-pane IDE cleanly without login walls or permanent <nimi-model-pill> and updates preview live', () => {
    render(<App initialState={createDefaultWorkspaceState()} />);

    const editor = screen.getByTestId('ol-tex-editor') as HTMLTextAreaElement;
    const preview = screen.getByTestId('ol-preview-pane');
    const sectionCountEl = screen.getByTestId('ol-section-count');

    expect(editor.value).toContain('\\documentclass[conference,twocolumn]{IEEEtran}');
    expect(preview.textContent).toContain('Deterministic Local-First Consensus');
    expect(document.querySelector('nimi-model-pill')).toBeNull();
    expect(screen.queryByTestId('ol-ai-drawer')).toBeNull();

    const beforeCount = Number.parseInt(sectionCountEl.textContent ?? '0', 10);
    expect(beforeCount).toBeGreaterThanOrEqual(4);

    // Edit LaTeX directly and confirm instant re-typeset & section count update
    const updated = editor.value.replace(
      '\\end{document}',
      '\n\\section{Appendix Notes}\nFresh live paragraph.\n\\end{document}',
    );
    fireEvent.change(editor, { target: { value: updated } });

    expect(Number.parseInt(sectionCountEl.textContent ?? '0', 10)).toBe(beforeCount + 1);
    expect(preview.textContent).toContain('Appendix Notes');
    expect(preview.textContent).toContain('Fresh live paragraph.');
  });

  it('completes the full AI LaTeX Assistant draft -> insert -> live preview & section-count update flow', async () => {
    const mockRuntime = makeStreamingRuntime({
      title: 'CRDT Strong Eventual Consistency',
      explanation:
        'Adds a formal Theorem, Proof, display equation, and protocol comparison table.',
      latexSnippet: [
        '\\section{CRDT Strong Eventual Consistency}',
        '\\label{sec:crdt-sec}',
        '',
        '\\begin{theorem}[Strong Eventual Consistency]',
        'Replicas that deliver the same updates converge to the same state \\cite{baquero2014}.',
        '\\end{theorem}',
        '',
        '\\begin{proof}',
        'Every join operation is commutative, associative, and idempotent.',
        '\\end{proof}',
        '',
        '\\begin{equation}',
        '\\label{eq:crdt-merge}',
        '\\lim_{t \\to \\infty} \\Delta_t = 0',
        '\\end{equation}',
        '',
        '\\begin{tabular}{l c}',
        '\\toprule',
        '\\textbf{Property} & \\textbf{CRDT} \\\\',
        '\\midrule',
        'Availability & Always \\\\',
        '\\bottomrule',
        '\\end{tabular}',
      ].join('\n'),
      optionalBibEntry:
        '@inproceedings{baquero2014, author={Carlos Baquero}, title={Making Operation-Based CRDTs Operation-Based}, booktitle={PaPEC}, year={2014}}',
    });

    render(<App initialState={createDefaultWorkspaceState()} requireRuntimeFn={mockRuntime} />);

    const sectionCountEl = screen.getByTestId('ol-section-count');
    const initialSections = Number.parseInt(sectionCountEl.textContent ?? '0', 10);

    // 1. Open on-demand AI drawer
    fireEvent.click(screen.getByTestId('ol-open-ai-btn'));
    const drawer = screen.getByTestId('ol-ai-drawer');
    expect(drawer).toBeInTheDocument();
    expect(drawer.querySelector('nimi-model-pill[slot-id="latex_copilot"]')).not.toBeNull();

    // 2. Click sample prompt button
    fireEvent.click(screen.getByTestId('ol-ai-sample-btn'));
    const input = screen.getByTestId('ol-ai-input') as HTMLTextAreaElement;
    expect(input.value).toBe(SAMPLE_LATEX_PROMPT);

    // 3. Generate LaTeX
    fireEvent.click(screen.getByTestId('ol-ai-generate-btn'));
    const insertBtn = await screen.findByTestId('ol-ai-insert-btn');

    // 4. One-click Insert into Document
    fireEvent.click(insertBtn);

    await waitFor(() => {
      expect(Number.parseInt(screen.getByTestId('ol-section-count').textContent ?? '0', 10)).toBe(
        initialSections + 1,
      );
    });

    const preview = screen.getByTestId('ol-preview-pane');
    expect(preview.textContent).toContain('CRDT Strong Eventual Consistency');
    expect(preview.textContent).toContain('Strong Eventual Consistency');
    expect(preview.textContent).toContain('Making Operation-Based CRDTs Operation-Based');
  });

  it('displays ol-ai-error when AI returns invalid or failed output', async () => {
    const failingRuntime: RequireRuntimeFn = vi.fn(async () => ({
      ok: true,
      scope: {
        signal: new AbortController().signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => {
                async function* gen(): AsyncGenerator<NimiLocalAppTextTurnEvent> {
                  yield {
                    type: 'failed',
                    reasonCode: 'MODEL_UNAVAILABLE',
                  } as NimiLocalAppTextTurnEvent;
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

    render(<App initialState={createDefaultWorkspaceState()} requireRuntimeFn={failingRuntime} />);

    fireEvent.click(screen.getByTestId('ol-open-ai-btn'));
    fireEvent.click(screen.getByTestId('ol-ai-sample-btn'));
    fireEvent.click(screen.getByTestId('ol-ai-generate-btn'));

    const err = await screen.findByTestId('ol-ai-error');
    expect(err.textContent).toContain('MODEL_UNAVAILABLE');
  });

  it('retains all local .tex edits across transient disconnect (nimi:scope-change retained: true)', () => {
    const mockShell = new EventTarget() as unknown as NimiShellElement;
    render(<App initialState={createDefaultWorkspaceState()} shell={mockShell} />);

    const editor = screen.getByTestId('ol-tex-editor') as HTMLTextAreaElement;
    const customMarker = '% Local unsaved edit retained offline';
    fireEvent.change(editor, { target: { value: `${customMarker}\n${editor.value}` } });

    mockShell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    expect(editor.value).toContain(customMarker);
    expect(window.localStorage.getItem('overleaf.nimi.workspace.v1')).toContain(customMarker);
  });

  it('switches to Beamer Slide Deck template and renders slides, plus inserts math symbols and creates files', () => {
    render(<App initialState={createDefaultWorkspaceState()} />);

    // Switch project to Beamer Slide Deck
    fireEvent.click(screen.getByLabelText('Switch or create LaTeX project'));
    fireEvent.click(screen.getAllByText('Beamer Slide Deck')[0]);

    const preview = screen.getByTestId('ol-preview-pane');
    expect(preview.querySelectorAll('.tex-beamer-slide').length).toBeGreaterThanOrEqual(3);
    expect(preview.textContent).toContain('Join-Semilattice Formalism');

    // Insert a math symbol from the Quick Math Symbol Palette
    fireEvent.click(screen.getByTitle('Quick Math Symbol Palette'));
    fireEvent.click(screen.getByTitle('alpha (\\alpha)'));
    const editor = screen.getByTestId('ol-tex-editor') as HTMLTextAreaElement;
    expect(editor.value).toContain('\\alpha');

    // Add a new .tex file via the Project File Tree
    fireEvent.click(screen.getByTitle('Add .tex, .bib, or .cls file'));
    fireEvent.change(screen.getByPlaceholderText('appendix.tex'), {
      target: { value: 'appendix.tex' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByTitle('appendix.tex')).toBeInTheDocument();
  });
});
