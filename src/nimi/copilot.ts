import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import type { LatexDiagnostic } from '@/core/types';
import {
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
  type RequireRuntimeFn,
} from './runtime';

export const LATEX_COPILOT_SLOT_ID = 'latex_copilot';
export const COPILOT_MAX_TOKENS = 2400;

export const SAMPLE_LATEX_PROMPT =
  'Draft a Theorem & Proof section on CRDT Strong Eventual Consistency with a display equation and a comparison table';

export type CopilotMode = 'draft' | 'polish';

export interface LatexCopilotResult {
  readonly title: string;
  readonly explanation: string;
  readonly latexSnippet: string;
  readonly optionalBibEntry: string;
}

export type CopilotStreamOutcome =
  | { readonly status: 'completed'; readonly data: LatexCopilotResult; readonly rawText: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

type RawTurnResult =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

/**
 * Extracts a JSON payload from fenced ```json ... ``` blocks or balanced JSON braces.
 */
export function extractJsonFromText(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/giu;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(trimmed)) !== null) {
    const candidate = match[1]?.trim();
    if (candidate && candidate.startsWith('{')) {
      return candidate;
    }
  }

  const start = trimmed.indexOf('{');
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return trimmed.slice(start, i + 1).trim();
      }
    }
  }

  const lastBrace = trimmed.lastIndexOf('}');
  if (lastBrace > start) {
    return trimmed.slice(start, lastBrace + 1).trim();
  }
  return null;
}

/**
 * Repairs unescaped single LaTeX backslashes inside JSON string values when an LLM
 * emits `\section` or `\alpha` instead of `\\section` or `\\alpha`.
 */
function repairUnescapedLatexBackslashes(jsonText: string): string {
  let out = '';
  let inString = false;
  let i = 0;

  while (i < jsonText.length) {
    const ch = jsonText[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '\\') {
      const next = jsonText[i + 1];
      if (next === undefined) {
        out += '\\\\';
        i += 1;
        continue;
      }
      if (next === '"' || next === '\\' || next === '/' || next === 'n' || next === 'r') {
        out += ch + next;
        i += 2;
        continue;
      }
      if (next === 'u' && /^[0-9a-fA-F]{4}$/u.test(jsonText.slice(i + 2, i + 6))) {
        out += jsonText.slice(i, i + 6);
        i += 6;
        continue;
      }
      // Escape unescaped LaTeX backslashes (\section, \begin, \frac, \textbf, etc.)
      out += '\\\\';
      i += 1;
      continue;
    }

    if (ch === '\n') {
      out += '\\n';
      i += 1;
      continue;
    }
    if (ch === '\r') {
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Restores accidental control characters (`\b`, `\f`, `\t`) decoded from unescaped
 * LaTeX macros such as `\begin`, `\frac`, `\textbf`, `\tabular`, `\theorem`.
 */
function restoreControlCharLatexMacros(snippet: string): string {
  return snippet
    .replace(/\x08(?=(?:egin|f|ib|ig|inom|lock|ottomrule|eta|ar|mod|ullet|ot)\b)/gu, '\\b')
    .replace(/\x0c(?=(?:rac|rame|ootnote|orall|loor|igure)\b)/gu, '\\f')
    .replace(/\t(?=(?:ext|abular|able|heorem|oprule|ilde|heta|au|imes|o|riangle|frac)\b)/gu, '\\t');
}

function tryParseLatexJson(jsonText: string): unknown {
  try {
    return JSON.parse(jsonText);
  } catch {
    const noTrailing = jsonText.replace(/,\s*([}\]])/gu, '$1');
    try {
      return JSON.parse(noTrailing);
    } catch {
      const repaired = repairUnescapedLatexBackslashes(noTrailing);
      return JSON.parse(repaired);
    }
  }
}

/**
 * Parses AI LaTeX Assistant JSON into `{ title, explanation, latexSnippet, optionalBibEntry }`.
 */
export function parseLatexCopilotResponse(
  rawText: string,
):
  | { readonly ok: true; readonly result: LatexCopilotResult }
  | { readonly ok: false; readonly error: string } {
  const jsonText = extractJsonFromText(rawText);
  if (!jsonText) {
    return {
      ok: false,
      error:
        'Could not locate a JSON LaTeX payload in the AI response. Please try generating again.',
    };
  }

  let parsed: unknown;
  try {
    parsed = tryParseLatexJson(jsonText);
  } catch {
    return {
      ok: false,
      error:
        'The AI response contained malformed JSON. Please retry to generate clean LaTeX.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Unexpected JSON structure: expected an object with a latexSnippet field.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const rawSnippet =
    typeof obj.latexSnippet === 'string'
      ? obj.latexSnippet
      : typeof obj.latex === 'string'
        ? obj.latex
        : '';
  const latexSnippet = restoreControlCharLatexMacros(rawSnippet).trim();

  if (!latexSnippet) {
    return {
      ok: false,
      error: 'The AI response did not include a non-empty `latexSnippet` field.',
    };
  }

  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim()
      : 'Generated LaTeX Section';
  const explanation =
    typeof obj.explanation === 'string' && obj.explanation.trim()
      ? obj.explanation.trim()
      : 'Ready to insert into your active LaTeX document.';
  const optionalBibEntry =
    typeof obj.optionalBibEntry === 'string'
      ? restoreControlCharLatexMacros(obj.optionalBibEntry).trim()
      : '';

  return {
    ok: true,
    result: {
      title,
      explanation,
      latexSnippet,
      optionalBibEntry,
    },
  };
}

export function buildDraftLatexMessages(options: {
  readonly prompt: string;
  readonly documentTitle: string;
  readonly documentClass: string;
  readonly existingSectionTitles: readonly string[];
}): readonly NimiLocalAppTextMessage[] {
  const example = {
    title: 'CRDT Strong Eventual Consistency Section',
    explanation:
      'Adds a numbered section formalizing Strong Eventual Consistency with a Theorem, Proof, display equation, comparison table, and supporting BibTeX entry.',
    latexSnippet:
      '\\section{Strong Eventual Consistency}\n\\label{sec:sec-crdt}\n\n\\begin{theorem}[Strong Eventual Consistency]\nIf replicas deliver identical updates, they converge deterministically.\n\\end{theorem}\n\n\\begin{proof}\nFollows from join-semilattice commutativity, associativity, and idempotence.\n\\end{proof}\n\n\\begin{equation}\n\\label{eq:sec-join}\ns^* = \\bigsqcup_{\\delta \\in D} \\delta\n\\end{equation}',
    optionalBibEntry:
      '@inproceedings{shapiro2011crdt,\n  author = {Marc Shapiro and Nuno Preguica and Carlos Baquero and Marek Zawirski},\n  title = {A Comprehensive Study of Convergent and Commutative Replicated Data Types},\n  booktitle = {INRIA Research Report 7506},\n  year = {2011}\n}',
  };

  return [
    {
      role: 'system',
      text: [
        'You are Overleaf AI LaTeX & Equation Assistant, an expert academic typesetter and mathematician.',
        'Draft clean, publication-ready LaTeX snippets compatible with standard amsmath/amsthm/booktabs environments (\\section, \\subsection, theorem, lemma, proof, equation, align, tabular, itemize, enumerate, \\label, \\ref, \\cite).',
        'Rules:',
        '- Do NOT include \\documentclass or \\begin{document}...\\end{document} wrappers when drafting a section/equation/table snippet.',
        '- Escape all backslashes properly in JSON (e.g. `\\\\section{...}`, `\\\\frac{a}{b}`).',
        '- Provide an optional BibTeX entry in `optionalBibEntry` if you introduce a new `\\cite{...}` key, otherwise set `optionalBibEntry` to "".',
        '- Output ONLY a single fenced ```json code block matching this exact schema:',
        JSON.stringify(example),
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `Active manuscript: "${options.documentTitle}" (class: ${options.documentClass})`,
        `Existing sections: ${options.existingSectionTitles.join(', ') || 'None yet'}`,
        '',
        `Request:\n${options.prompt.trim()}`,
      ].join('\n'),
    },
  ];
}

export function buildPolishLatexMessages(options: {
  readonly instruction: string;
  readonly activeFileName: string;
  readonly activeSource: string;
  readonly diagnostics: readonly LatexDiagnostic[];
}): readonly NimiLocalAppTextMessage[] {
  const diagSummary =
    options.diagnostics.length > 0
      ? options.diagnostics
          .slice(0, 12)
          .map((d) => `- Line ${d.line} [${d.severity.toUpperCase()}]: ${d.message}`)
          .join('\n')
      : 'No syntax errors detected; focus on academic prose clarity and LaTeX typesetting polish.';

  const excerpt =
    options.activeSource.length > 6000
      ? `${options.activeSource.slice(0, 6000)}\n% ... [truncated]`
      : options.activeSource;

  return [
    {
      role: 'system',
      text: [
        'You are Overleaf AI Academic Editor & LaTeX Debugger.',
        'Given a LaTeX document and optional compiler diagnostics, return a polished or repaired LaTeX snippet (either the repaired section or improved academic passage) ready for insertion.',
        'Escape all backslashes properly inside JSON strings.',
        'Output ONLY a single fenced ```json code block with fields: {"title": string, "explanation": string, "latexSnippet": string, "optionalBibEntry": string}.',
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `File: ${options.activeFileName}`,
        `Instruction: ${options.instruction.trim() || 'Fix any LaTeX syntax errors and polish the academic prose.'}`,
        '',
        'Diagnostics:',
        diagSummary,
        '',
        'Current LaTeX source:',
        excerpt,
      ].join('\n'),
    },
  ];
}

async function runCopilotTextTurn(options: {
  readonly messages: readonly NimiLocalAppTextMessage[];
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<RawTurnResult> {
  const requireFn = options.requireRuntimeFn ?? requireNimiRuntime;
  const runtime = await requireFn({
    feature: 'AI LaTeX Assistant',
    slotId: LATEX_COPILOT_SLOT_ID,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required', blocked: runtime };
  }

  const { scope } = runtime;
  if (scope.signal.aborted || options.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  options.signal?.addEventListener('abort', triggerCancel, { once: true });
  scope.signal.addEventListener('abort', triggerCancel, { once: true });

  let accumulated = '';
  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: LATEX_COPILOT_SLOT_ID },
      messages: [...options.messages],
      maxTokens: options.maxTokens ?? COPILOT_MAX_TOKENS,
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => stream.cancel();

    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || options.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }

      if (event.type === 'delta' && event.text) {
        accumulated += event.text;
        options.onDelta?.(event.text, accumulated);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI LaTeX generation failed'}${hint}`,
          partialText: accumulated,
        };
      } else if (event.type === 'completed') {
        return { status: 'completed', text: accumulated };
      }
    }

    return cancelled
      ? { status: 'cancelled', partialText: accumulated }
      : { status: 'completed', text: accumulated };
  } catch (error) {
    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', triggerCancel);
    scope.signal.removeEventListener('abort', triggerCancel);
  }
}

export async function draftLatexWithAi(options: {
  readonly prompt: string;
  readonly documentTitle: string;
  readonly documentClass: string;
  readonly existingSectionTitles: readonly string[];
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<CopilotStreamOutcome> {
  const turn = await runCopilotTextTurn({
    messages: buildDraftLatexMessages({
      prompt: options.prompt,
      documentTitle: options.documentTitle,
      documentClass: options.documentClass,
      existingSectionTitles: options.existingSectionTitles,
    }),
    maxTokens: COPILOT_MAX_TOKENS,
    temperature: 0.3,
    signal: options.signal,
    onDelta: options.onDelta,
    requireRuntimeFn: options.requireRuntimeFn,
  });

  if (turn.status !== 'completed') return turn;

  const parsed = parseLatexCopilotResponse(turn.text);
  if (!parsed.ok) {
    return {
      status: 'failed',
      message: parsed.error,
      partialText: turn.text,
    };
  }

  return {
    status: 'completed',
    data: parsed.result,
    rawText: turn.text,
  };
}

export async function polishLatexWithAi(options: {
  readonly instruction: string;
  readonly activeFileName: string;
  readonly activeSource: string;
  readonly diagnostics: readonly LatexDiagnostic[];
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<CopilotStreamOutcome> {
  const turn = await runCopilotTextTurn({
    messages: buildPolishLatexMessages({
      instruction: options.instruction,
      activeFileName: options.activeFileName,
      activeSource: options.activeSource,
      diagnostics: options.diagnostics,
    }),
    maxTokens: COPILOT_MAX_TOKENS,
    temperature: 0.25,
    signal: options.signal,
    onDelta: options.onDelta,
    requireRuntimeFn: options.requireRuntimeFn,
  });

  if (turn.status !== 'completed') return turn;

  const parsed = parseLatexCopilotResponse(turn.text);
  if (!parsed.ok) {
    return {
      status: 'failed',
      message: parsed.error,
      partialText: turn.text,
    };
  }

  return {
    status: 'completed',
    data: parsed.result,
    rawText: turn.text,
  };
}
