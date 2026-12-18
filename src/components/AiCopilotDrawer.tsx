import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  PlusCircle,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { LatexDiagnostic } from '@/core/types';
import {
  draftLatexWithAi,
  LATEX_COPILOT_SLOT_ID,
  polishLatexWithAi,
  SAMPLE_LATEX_PROMPT,
  type CopilotMode,
  type LatexCopilotResult,
} from '@/nimi/copilot';
import type { RequireRuntimeFn } from '@/nimi/runtime';

export interface AiCopilotDrawerProps {
  readonly open: boolean;
  readonly documentTitle: string;
  readonly documentClass: string;
  readonly existingSectionTitles: readonly string[];
  readonly activeFileName: string;
  readonly activeSource: string;
  readonly diagnostics: readonly LatexDiagnostic[];
  readonly requireRuntimeFn?: RequireRuntimeFn;
  readonly onClose: () => void;
  readonly onInsertLatex: (result: LatexCopilotResult) => void;
}

export function AiCopilotDrawer({
  open,
  documentTitle,
  documentClass,
  existingSectionTitles,
  activeFileName,
  activeSource,
  diagnostics,
  requireRuntimeFn,
  onClose,
  onInsertLatex,
}: AiCopilotDrawerProps) {
  const [mode, setMode] = useState<CopilotMode>('draft');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [streamPreview, setStreamPreview] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<LatexCopilotResult | null>(null);
  const [insertedFeedback, setInsertedFeedback] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const handleGenerate = async () => {
    const trimmedPrompt = prompt.trim();
    if (mode === 'draft' && !trimmedPrompt) {
      setErrorMessage('Enter a prompt or click the sample prompt button to draft LaTeX.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setGenerating(true);
    setErrorMessage(null);
    setResult(null);
    setInsertedFeedback(false);
    setStreamPreview('');

    const outcome =
      mode === 'draft'
        ? await draftLatexWithAi({
            prompt: trimmedPrompt,
            documentTitle,
            documentClass,
            existingSectionTitles,
            signal: controller.signal,
            onDelta: (_delta, acc) => setStreamPreview(acc),
            requireRuntimeFn,
          })
        : await polishLatexWithAi({
            instruction:
              trimmedPrompt || 'Fix any LaTeX syntax errors and polish the academic prose.',
            activeFileName,
            activeSource,
            diagnostics,
            signal: controller.signal,
            onDelta: (_delta, acc) => setStreamPreview(acc),
            requireRuntimeFn,
          });

    setGenerating(false);
    if (abortRef.current === controller) {
      abortRef.current = null;
    }

    if (outcome.status === 'connection-required' || outcome.status === 'cancelled') {
      return;
    }

    if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
      return;
    }

    setResult(outcome.data);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setGenerating(false);
  };

  const handleInsert = () => {
    if (!result) return;
    onInsertLatex(result);
    setInsertedFeedback(true);
  };

  return (
    <aside
      data-testid="ol-ai-drawer"
      aria-label="AI LaTeX and Equation Assistant"
      className="no-print fixed inset-y-0 right-0 z-50 w-full max-w-[440px] flex flex-col border-l border-[var(--ol-border)] bg-[var(--ol-surface)] shadow-2xl"
    >
      {/* Drawer Header with on-demand <nimi-model-pill> */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--ol-border)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#47a141]/15 text-[#47a141] shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--ol-text)] truncate">
              AI LaTeX &amp; Equation Assistant
            </h2>
            <p className="text-[11px] text-[var(--ol-text-soft)] truncate">
              On-demand typesetting copilot for {activeFileName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-md hover:bg-[var(--ol-surface-subtle)] text-[var(--ol-text-muted)]"
          aria-label="Close AI LaTeX Assistant"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Model Slot Selector — strictly inside this on-demand drawer */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-[var(--ol-border)] bg-[var(--ol-surface-subtle)]">
        <span className="text-[11px] font-medium text-[var(--ol-text-muted)]">
          Nimi Model Slot
        </span>
        <nimi-model-pill slot-id={LATEX_COPILOT_SLOT_ID}></nimi-model-pill>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-3 border-b border-[var(--ol-border)]">
        <button
          type="button"
          onClick={() => {
            setMode('draft');
            setErrorMessage(null);
          }}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            mode === 'draft'
              ? 'bg-[#47a141] text-white shadow-xs'
              : 'bg-[var(--ol-surface-subtle)] text-[var(--ol-text-muted)] hover:text-[var(--ol-text)]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Draft Section / Math
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('polish');
            setErrorMessage(null);
          }}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            mode === 'polish'
              ? 'bg-[#47a141] text-white shadow-xs'
              : 'bg-[var(--ol-surface-subtle)] text-[var(--ol-text-muted)] hover:text-[var(--ol-text)]'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5" />
          Polish / Fix Errors
          {diagnostics.length > 0 && (
            <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/20 text-amber-600 dark:text-amber-300">
              {diagnostics.length}
            </span>
          )}
        </button>
      </div>

      {/* Prompt & Output Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="ol-ai-prompt-input"
              className="text-xs font-medium text-[var(--ol-text)]"
            >
              {mode === 'draft'
                ? 'Describe the LaTeX section, theorem, equation, or table'
                : 'Polishing or LaTeX repair instruction'}
            </label>
            {mode === 'draft' && (
              <button
                type="button"
                data-testid="ol-ai-sample-btn"
                onClick={() => {
                  setPrompt(SAMPLE_LATEX_PROMPT);
                  setErrorMessage(null);
                }}
                className="text-[11px] font-medium text-[#138a07] dark:text-[#6bd964] hover:underline shrink-0"
              >
                Use Sample Prompt
              </button>
            )}
          </div>

          <textarea
            id="ol-ai-prompt-input"
            data-testid="ol-ai-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            placeholder={
              mode === 'draft'
                ? 'e.g. Draft a Theorem & Proof section on CRDT Strong Eventual Consistency with a display equation and a comparison table...'
                : 'e.g. Fix unbalanced environments, tighten the abstract prose, and verify equation labels...'
            }
            className="ol-input w-full p-2.5 text-xs leading-relaxed resize-y"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="ol-ai-generate-btn"
              disabled={generating}
              onClick={() => void handleGenerate()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#47a141] hover:bg-[#138a07] disabled:opacity-60 text-white shadow-xs transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Generating LaTeX...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {mode === 'draft' ? 'Generate LaTeX' : 'Polish & Repair LaTeX'}
                </>
              )}
            </button>

            {generating && (
              <button
                type="button"
                onClick={handleCancel}
                className="px-3 py-2 rounded-md text-xs font-medium border border-[var(--ol-border)] hover:bg-[var(--ol-surface-subtle)] text-[var(--ol-text-muted)]"
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div
            data-testid="ol-ai-error"
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Live streaming progress */}
        {generating && streamPreview && (
          <div className="rounded-md border border-[var(--ol-border)] bg-[var(--ol-surface-subtle)] p-3 space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)]">
              Streaming Response
            </div>
            <pre className="text-[11px] font-mono whitespace-pre-wrap break-words text-[var(--ol-text-muted)] max-h-44 overflow-y-auto">
              {streamPreview}
            </pre>
          </div>
        )}

        {/* Structured Generated LaTeX Result */}
        {result && (
          <div className="rounded-lg border border-[#47a141]/40 bg-[var(--ol-surface-subtle)] p-3.5 space-y-3">
            <div>
              <div className="text-xs font-semibold text-[var(--ol-text)]">{result.title}</div>
              <p className="text-[11px] text-[var(--ol-text-muted)] mt-1 leading-relaxed">
                {result.explanation}
              </p>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)]">
                LaTeX Snippet Preview
              </div>
              <pre className="rounded border border-[var(--ol-border)] bg-[var(--ol-editor-bg)] p-2.5 text-[11px] font-mono text-[var(--ol-text)] whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                {result.latexSnippet}
              </pre>
            </div>

            {result.optionalBibEntry && (
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)]">
                  Companion BibTeX Entry (auto-merged on insert)
                </div>
                <pre className="rounded border border-[var(--ol-border)] bg-[var(--ol-editor-bg)] p-2 text-[10px] font-mono text-[var(--ol-text-muted)] whitespace-pre-wrap break-words max-h-28 overflow-y-auto">
                  {result.optionalBibEntry}
                </pre>
              </div>
            )}

            <button
              type="button"
              data-testid="ol-ai-insert-btn"
              onClick={handleInsert}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#138a07] hover:bg-[#0e6b05] text-white shadow-xs transition-colors"
            >
              {insertedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Inserted into {activeFileName}
                </>
              ) : (
                <>
                  <PlusCircle className="w-3.5 h-3.5" />
                  Insert LaTeX into Document
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="px-4 py-2 border-t border-[var(--ol-border)] text-[10px] text-[var(--ol-text-soft)]">
        AI-generated LaTeX and equations come from your configured Nimi model—verify proofs and references before submission.
      </div>
    </aside>
  );
}
