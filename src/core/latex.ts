import { formatBibEntryHtml, parseBibTex } from './bibtex';
import { renderAlignMath, renderLatexMath } from './math';
import type {
  BibEntry,
  CompiledLatexDocument,
  LatexDiagnostic,
  LatexOutlineItem,
  ProjectFile,
  ResolvedLabel,
} from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

function sanitizeHref(url: string): string {
  const trimmed = url.trim();
  if (/^https?:\/\//iu.test(trimmed) || /^mailto:/iu.test(trimmed)) {
    return escapeHtml(trimmed);
  }
  return '#';
}

/**
 * Strips unescaped `%` comments from each line while preserving line breaks so line numbers stay exact.
 */
export function stripLatexCommentsPreserveLines(source: string): string {
  return source
    .split(/\r?\n/u)
    .map((line) => {
      for (let i = 0; i < line.length; i += 1) {
        if (line[i] === '%') {
          // Count consecutive backslashes before %
          let bs = 0;
          let j = i - 1;
          while (j >= 0 && line[j] === '\\') {
            bs += 1;
            j -= 1;
          }
          if (bs % 2 === 0) {
            return line.slice(0, i);
          }
        }
      }
      return line;
    })
    .join('\n');
}

function readBalancedAt(
  source: string,
  openIndex: number,
  openChar = '{',
  closeChar = '}',
): { value: string; endIndex: number } | null {
  if (source[openIndex] !== openChar) return null;
  let depth = 0;
  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return {
          value: source.slice(openIndex + 1, i),
          endIndex: i + 1,
        };
      }
    }
  }
  return null;
}

function readCommandArg(
  source: string,
  cmdPattern: RegExp,
): string {
  const match = cmdPattern.exec(source);
  if (!match) return '';
  let idx = match.index + match[0].length;
  while (idx < source.length && /\s/u.test(source[idx])) idx += 1;
  if (source[idx] === '[') {
    const opt = readBalancedAt(source, idx, '[', ']');
    if (opt) idx = opt.endIndex;
    while (idx < source.length && /\s/u.test(source[idx])) idx += 1;
  }
  const arg = readBalancedAt(source, idx, '{', '}');
  return arg ? arg.value.trim() : '';
}

function lineNumberAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source[i] === '\n') line += 1;
  }
  return line;
}

/**
 * Expands `\input{file}` and `\include{file}` directives against sibling `.tex` project files.
 */
function expandProjectInputs(
  texSource: string,
  files: readonly ProjectFile[],
  depth = 0,
): string {
  if (depth > 8) return texSource;
  const texFiles = new Map<string, string>();
  for (const f of files) {
    if (f.kind === 'tex') {
      texFiles.set(f.name.toLowerCase(), f.content);
      texFiles.set(f.name.replace(/\.tex$/iu, '').toLowerCase(), f.content);
    }
  }

  return texSource.replace(/\\(?:input|include)\{([^{}]+)\}/gu, (full, rawTarget: string) => {
    const key = rawTarget.trim().toLowerCase();
    const resolved = texFiles.get(key) ?? texFiles.get(`${key}.tex`);
    if (resolved === undefined) return full;
    return expandProjectInputs(resolved, files, depth + 1);
  });
}

/**
 * Real-time LaTeX syntax & cross-reference linter reporting line-accurate errors and warnings.
 */
export function lintLatexDocument(
  texSource: string,
  bibEntries: readonly BibEntry[] = [],
): LatexDiagnostic[] {
  const diagnostics: LatexDiagnostic[] = [];
  const cleaned = stripLatexCommentsPreserveLines(texSource);
  const lines = cleaned.split('\n');
  let diagCounter = 0;
  const pushDiag = (
    severity: LatexDiagnostic['severity'],
    code: LatexDiagnostic['code'],
    line: number,
    message: string,
  ) => {
    diagCounter += 1;
    diagnostics.push({ id: `diag-${diagCounter}`, severity, code, line, message });
  };

  // 1. Brace balance, environment stack, and inline/display math tracking
  const braceStack: number[] = [];
  const envStack: { name: string; line: number }[] = [];
  let inVerbatim = false;
  let verbatimEndName = '';
  let inlineMathOpenLine: number | null = null;
  let displayMathBracketLine: number | null = null;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const lineNo = lineIdx + 1;
    const line = lines[lineIdx];

    if (inVerbatim) {
      const endMatch = new RegExp(`\\\\end\\{${verbatimEndName}\\}`, 'u').exec(line);
      if (endMatch) {
        inVerbatim = false;
        const popped = envStack.pop();
        if (popped && popped.name !== verbatimEndName) {
          pushDiag(
            'error',
            'MISMATCHED_ENVIRONMENT',
            lineNo,
            `Mismatched \\end{${verbatimEndName}} (expected \\end{${popped.name}} opened on line ${popped.line}).`,
          );
        }
      }
      continue;
    }

    // Track \begin{...} and \end{...}
    const envRegex = /\\(begin|end)\{([A-Za-z0-9*_-]+)\}/gu;
    let envMatch: RegExpExecArray | null;
    while ((envMatch = envRegex.exec(line)) !== null) {
      const kind = envMatch[1];
      const name = envMatch[2];
      if (kind === 'begin') {
        envStack.push({ name, line: lineNo });
        if (name === 'verbatim' || name === 'lstlisting') {
          inVerbatim = true;
          verbatimEndName = name;
          break;
        }
      } else {
        if (envStack.length === 0) {
          pushDiag(
            'error',
            'UNEXPECTED_END',
            lineNo,
            `Unexpected \\end{${name}} without matching \\begin{${name}}.`,
          );
        } else {
          const top = envStack[envStack.length - 1];
          if (top.name === name) {
            envStack.pop();
          } else {
            // Check if name exists deeper in stack
            const matchIdx = envStack.map((e) => e.name).lastIndexOf(name);
            if (matchIdx >= 0) {
              while (envStack.length - 1 > matchIdx) {
                const unclosed = envStack.pop()!;
                pushDiag(
                  'error',
                  'UNCLOSED_ENVIRONMENT',
                  unclosed.line,
                  `Unclosed \\begin{${unclosed.name}} opened on line ${unclosed.line} before \\end{${name}} on line ${lineNo}.`,
                );
              }
              envStack.pop();
            } else {
              pushDiag(
                'error',
                'MISMATCHED_ENVIRONMENT',
                lineNo,
                `Mismatched \\end{${name}} (expected \\end{${top.name}} opened on line ${top.line}).`,
              );
            }
          }
        }
      }
    }
    if (inVerbatim) continue;

    // Scan characters for braces and math delimiters
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '\\') {
        const next = line[i + 1];
        if (next === '[') {
          if (displayMathBracketLine === null) {
            displayMathBracketLine = lineNo;
          }
          i += 1;
          continue;
        }
        if (next === ']') {
          if (displayMathBracketLine === null) {
            pushDiag('error', 'UNCLOSED_DISPLAY_MATH', lineNo, 'Unexpected \\] without matching \\[');
          } else {
            displayMathBracketLine = null;
          }
          i += 1;
          continue;
        }
        // Skip escaped char (\{, \}, \$, \\, etc.)
        if (next !== undefined && !/[A-Za-z]/u.test(next)) {
          i += 1;
        }
        continue;
      }

      if (ch === '{') {
        braceStack.push(lineNo);
      } else if (ch === '}') {
        if (braceStack.length === 0) {
          pushDiag('error', 'UNBALANCED_BRACE_CLOSE', lineNo, 'Unexpected closing brace `}` without matching `{`.');
        } else {
          braceStack.pop();
        }
      } else if (ch === '$') {
        if (line[i + 1] === '$') {
          // Display $$ ... $$
          if (displayMathBracketLine === null) {
            displayMathBracketLine = lineNo;
          } else {
            displayMathBracketLine = null;
          }
          i += 1;
        } else {
          if (inlineMathOpenLine === null) {
            inlineMathOpenLine = lineNo;
          } else {
            inlineMathOpenLine = null;
          }
        }
      }
    }

    // Inline math shouldn't cross blank paragraph lines
    if (line.trim() === '' && inlineMathOpenLine !== null) {
      pushDiag(
        'error',
        'UNCLOSED_MATH',
        inlineMathOpenLine,
        `Unclosed inline math delimiter \`$\` opened on line ${inlineMathOpenLine}.`,
      );
      inlineMathOpenLine = null;
    }
  }

  for (const openLine of braceStack) {
    pushDiag(
      'error',
      'UNBALANCED_BRACE_OPEN',
      openLine,
      `Unclosed opening brace \`{\` on line ${openLine}.`,
    );
  }
  for (const env of envStack) {
    pushDiag(
      'error',
      'UNCLOSED_ENVIRONMENT',
      env.line,
      `Unclosed \\begin{${env.name}} opened on line ${env.line}.`,
    );
  }
  if (inlineMathOpenLine !== null) {
    pushDiag(
      'error',
      'UNCLOSED_MATH',
      inlineMathOpenLine,
      `Unclosed inline math delimiter \`$\` opened on line ${inlineMathOpenLine}.`,
    );
  }
  if (displayMathBracketLine !== null) {
    pushDiag(
      'error',
      'UNCLOSED_DISPLAY_MATH',
      displayMathBracketLine,
      `Unclosed display math block opened on line ${displayMathBracketLine}.`,
    );
  }

  // 2. Collect \label{...} and detect duplicates
  const declaredLabels = new Set<string>();
  const labelRegex = /\\label\{([^{}]+)\}/gu;
  let labelMatch: RegExpExecArray | null;
  while ((labelMatch = labelRegex.exec(cleaned)) !== null) {
    const key = labelMatch[1].trim();
    if (!key) continue;
    const lineNo = lineNumberAt(cleaned, labelMatch.index);
    if (declaredLabels.has(key)) {
      pushDiag('warning', 'DUPLICATE_LABEL', lineNo, `Duplicate label \`\\label{${key}}\`.`);
    } else {
      declaredLabels.add(key);
    }
  }

  // 3. Validate \ref{...} and \eqref{...}
  const refRegex = /\\(?:eq)?ref\{([^{}]+)\}/gu;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = refRegex.exec(cleaned)) !== null) {
    const key = refMatch[1].trim();
    if (!key) continue;
    if (!declaredLabels.has(key)) {
      const lineNo = lineNumberAt(cleaned, refMatch.index);
      pushDiag(
        'warning',
        'UNDEFINED_REFERENCE',
        lineNo,
        `Reference \`${key}\` is undefined (no matching \\label{${key}}).`,
      );
    }
  }

  // 4. Validate \cite{...}, \citep{...}, \citet{...}
  const bibKeySet = new Set(bibEntries.map((e) => e.key));
  const citeRegex = /\\cite[pt]?(?:\[[^\]]*\])*\{([^{}]+)\}/gu;
  let citeMatch: RegExpExecArray | null;
  while ((citeMatch = citeRegex.exec(cleaned)) !== null) {
    const lineNo = lineNumberAt(cleaned, citeMatch.index);
    const keys = citeMatch[1]
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    for (const key of keys) {
      if (!bibKeySet.has(key)) {
        pushDiag(
          'warning',
          'UNDEFINED_CITATION',
          lineNo,
          `Citation \`${key}\` not found in project .bib files.`,
        );
      }
    }
  }

  diagnostics.sort((a, b) => a.line - b.line || (a.severity === 'error' ? -1 : 1));
  return diagnostics;
}

interface RenderContext {
  readonly labelMap: Record<string, ResolvedLabel>;
  readonly citeNumberMap: Record<string, number>;
  readonly bibByKey: Map<string, BibEntry>;
  readonly outline: readonly LatexOutlineItem[];
  readonly metadata: {
    readonly title: string;
    readonly authors: string;
    readonly date: string;
    readonly institute: string;
  };
  readonly isBeamer: boolean;
  counters: {
    section: number;
    subsection: number;
    subsubsection: number;
    equation: number;
    table: number;
    figure: number;
    frame: number;
    theorems: Record<string, number>;
  };
}

const THEOREM_LABELS: Record<string, string> = {
  theorem: 'Theorem',
  lemma: 'Lemma',
  proposition: 'Proposition',
  corollary: 'Corollary',
  definition: 'Definition',
  remark: 'Remark',
  example: 'Example',
};

function renderInlineLatex(text: string, ctx: RenderContext): string {
  let out = '';
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    // Inline math $...$
    if (ch === '$' && text[i - 1] !== '\\') {
      if (text[i + 1] === '$') {
        const end = text.indexOf('$$', i + 2);
        if (end > i + 1) {
          out += renderLatexMath(text.slice(i + 2, end), true);
          i = end + 2;
          continue;
        }
      } else {
        let end = i + 1;
        while (end < text.length) {
          if (text[end] === '\\') {
            end += 2;
            continue;
          }
          if (text[end] === '$') break;
          end += 1;
        }
        if (end < text.length && text[end] === '$') {
          out += renderLatexMath(text.slice(i + 1, end), false);
          i = end + 1;
          continue;
        }
      }
    }

    // Inline math \( ... \)
    if (ch === '\\' && text[i + 1] === '(') {
      const end = text.indexOf('\\)', i + 2);
      if (end > i + 1) {
        out += renderLatexMath(text.slice(i + 2, end), false);
        i = end + 2;
        continue;
      }
    }

    // LaTeX commands
    if (ch === '\\') {
      const next = text[i + 1];
      if (next === '\\') {
        out += '<br />';
        i += 2;
        if (text[i] === '[') {
          const opt = readBalancedAt(text, i, '[', ']');
          if (opt) i = opt.endIndex;
        }
        continue;
      }
      if (next && /[%$&#_{}]/u.test(next)) {
        out += escapeHtml(next);
        i += 2;
        continue;
      }
      if (next === ',' || next === ' ') {
        out += '&thinsp;';
        i += 2;
        continue;
      }
      if (next === '-') {
        // Optional hyphenation hint
        i += 2;
        continue;
      }

      const cmdMatch = /^\\([A-Za-z]+\*?)/u.exec(text.slice(i));
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        let cursor = i + cmdMatch[0].length;

        const consumeOptional = (): string | null => {
          let c = cursor;
          while (c < text.length && /\s/u.test(text[c])) c += 1;
          if (text[c] === '[') {
            const opt = readBalancedAt(text, c, '[', ']');
            if (opt) {
              cursor = opt.endIndex;
              return opt.value;
            }
          }
          return null;
        };

        const consumeRequired = (): string | null => {
          let c = cursor;
          while (c < text.length && /\s/u.test(text[c])) c += 1;
          if (text[c] === '{') {
            const arg = readBalancedAt(text, c, '{', '}');
            if (arg) {
              cursor = arg.endIndex;
              return arg.value;
            }
          }
          return null;
        };

        if (cmd === 'textbf' || cmd === 'bf') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += `<strong>${renderInlineLatex(arg, ctx)}</strong>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'textit' || cmd === 'emph' || cmd === 'it') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += `<em>${renderInlineLatex(arg, ctx)}</em>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'texttt' || cmd === 'verb') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += `<code class="tex-inline-code">${escapeHtml(arg)}</code>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'underline') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += `<span class="tex-underline-inline">${renderInlineLatex(arg, ctx)}</span>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'textsc') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += `<span class="tex-smallcaps">${renderInlineLatex(arg, ctx)}</span>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'textsuperscript') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += `<sup>${renderInlineLatex(arg, ctx)}</sup>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'textsubscript') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += `<sub>${renderInlineLatex(arg, ctx)}</sub>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'textcolor') {
          const col = consumeRequired();
          const body = consumeRequired();
          if (col !== null && body !== null) {
            const safeColor = /^[a-zA-Z0-9#(),.\s-]+$/u.test(col) ? col : 'inherit';
            out += `<span style="color:${escapeHtml(safeColor)}">${renderInlineLatex(body, ctx)}</span>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'href') {
          const url = consumeRequired();
          const label = consumeRequired();
          if (url !== null && label !== null) {
            out += `<a class="tex-link" href="${sanitizeHref(url)}" target="_blank" rel="noreferrer">${renderInlineLatex(label, ctx)}</a>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'url') {
          const url = consumeRequired();
          if (url !== null) {
            out += `<a class="tex-link tex-inline-code" href="${sanitizeHref(url)}" target="_blank" rel="noreferrer">${escapeHtml(url)}</a>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'cite' || cmd === 'citep' || cmd === 'citet') {
          const optNote = consumeOptional();
          const keysArg = consumeRequired();
          if (keysArg !== null) {
            const keys = keysArg
              .split(',')
              .map((k) => k.trim())
              .filter(Boolean);
            const renderedParts = keys.map((key) => {
              const num = ctx.citeNumberMap[key];
              if (num !== undefined) {
                const entry = ctx.bibByKey.get(key);
                const tooltip = entry ? `${entry.author} (${entry.year}) — ${entry.title}` : key;
                return `<a class="tex-cite-link" href="#bib-${escapeHtml(key)}" data-cite-key="${escapeHtml(key)}" title="${escapeHtml(tooltip)}">${num}</a>`;
              }
              return `<span class="tex-cite-missing" title="Undefined citation: ${escapeHtml(key)}">?</span>`;
            });
            const suffix = optNote ? `, ${escapeHtml(optNote)}` : '';
            out += `<span class="tex-cite">[${renderedParts.join(', ')}${suffix}]</span>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'ref' || cmd === 'eqref') {
          const key = consumeRequired();
          if (key !== null) {
            const resolved = ctx.labelMap[key.trim()];
            if (resolved) {
              const labelText =
                cmd === 'eqref' ? `(${escapeHtml(resolved.display)})` : escapeHtml(resolved.display);
              out += `<a class="tex-ref-link" href="#${escapeHtml(resolved.anchorId)}" data-ref-key="${escapeHtml(key.trim())}">${labelText}</a>`;
            } else {
              const missing = cmd === 'eqref' ? '(??)' : '[??]';
              out += `<span class="tex-ref-missing" title="Undefined reference: ${escapeHtml(key.trim())}">${missing}</span>`;
            }
            i = cursor;
            continue;
          }
        }
        if (cmd === 'label') {
          const key = consumeRequired();
          if (key !== null) {
            const resolved = ctx.labelMap[key.trim()];
            if (resolved) {
              out += `<span id="${escapeHtml(resolved.anchorId)}" class="tex-label-anchor"></span>`;
            }
            i = cursor;
            continue;
          }
        }
        if (cmd === 'footnote') {
          const note = consumeRequired();
          if (note !== null) {
            out += `<sup class="tex-footnote" title="${escapeHtml(note.trim())}">[*]</sup>`;
            i = cursor;
            continue;
          }
        }
        if (cmd === 'LaTeX') {
          out += '<span class="tex-logo">L<sup>A</sup>T<sub>E</sub>X</span>';
          i = cursor;
          continue;
        }
        if (cmd === 'TeX') {
          out += '<span class="tex-logo">T<sub>E</sub>X</span>';
          i = cursor;
          continue;
        }
        if (cmd === 'today') {
          out += escapeHtml(
            new Date().toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            }),
          );
          i = cursor;
          continue;
        }
        if (cmd === 'and') {
          out += '<span class="tex-author-sep"> &middot; </span>';
          i = cursor;
          continue;
        }
        if (cmd === 'quad' || cmd === 'qquad' || cmd === 'hfill') {
          out += '<span class="tex-quad"></span>';
          i = cursor;
          continue;
        }
        if (cmd === 'newline' || cmd === 'par') {
          out += '<br />';
          i = cursor;
          continue;
        }
        if (
          cmd === 'centering' ||
          cmd === 'noindent' ||
          cmd === 'smallskip' ||
          cmd === 'medskip' ||
          cmd === 'bigskip' ||
          cmd === 'vspace' ||
          cmd === 'hspace' ||
          cmd === 'bibliographystyle' ||
          cmd === 'bibliography' ||
          cmd === 'nocite' ||
          cmd === 'thispagestyle' ||
          cmd === 'pagestyle' ||
          cmd === 'clearpage' ||
          cmd === 'newpage' ||
          cmd === 'titlepage'
        ) {
          if (
            cmd === 'vspace' ||
            cmd === 'hspace' ||
            cmd === 'bibliographystyle' ||
            cmd === 'bibliography' ||
            cmd === 'nocite' ||
            cmd === 'thispagestyle' ||
            cmd === 'pagestyle'
          ) {
            consumeRequired();
          }
          i = cursor;
          continue;
        }

        // Unknown inline command with single brace group -> render inner text cleanly
        if (text[cursor] === '{') {
          const arg = consumeRequired();
          if (arg !== null) {
            out += renderInlineLatex(arg, ctx);
            i = cursor;
            continue;
          }
        }
        i = cursor;
        continue;
      }
    }

    // Smart typography
    if (ch === '~') {
      out += '&nbsp;';
      i += 1;
      continue;
    }
    if (text.startsWith('---', i)) {
      out += '&mdash;';
      i += 3;
      continue;
    }
    if (text.startsWith('--', i)) {
      out += '&ndash;';
      i += 2;
      continue;
    }
    if (text.startsWith('``', i)) {
      out += '&ldquo;';
      i += 2;
      continue;
    }
    if (text.startsWith("''", i)) {
      out += '&rdquo;';
      i += 2;
      continue;
    }

    // Bare brace groups in text mode (e.g. {\em foo} or {CRDT})
    if (ch === '{') {
      const grp = readBalancedAt(text, i, '{', '}');
      if (grp) {
        const inner = grp.value.trimStart();
        if (inner.startsWith('\\em ') || inner.startsWith('\\it ')) {
          out += `<em>${renderInlineLatex(inner.slice(4), ctx)}</em>`;
        } else if (inner.startsWith('\\bf ')) {
          out += `<strong>${renderInlineLatex(inner.slice(4), ctx)}</strong>`;
        } else {
          out += renderInlineLatex(grp.value, ctx);
        }
        i = grp.endIndex;
        continue;
      }
    }

    out += escapeHtml(ch);
    i += 1;
  }

  return out;
}

function parseTabularColumnSpec(spec: string): ('left' | 'center' | 'right')[] {
  const cols: ('left' | 'center' | 'right')[] = [];
  for (let i = 0; i < spec.length; i += 1) {
    const ch = spec[i];
    if (ch === 'l') cols.push('left');
    else if (ch === 'c') cols.push('center');
    else if (ch === 'r') cols.push('right');
    else if (ch === 'p' || ch === 'm' || ch === 'b') {
      cols.push('left');
      if (spec[i + 1] === '{') {
        const grp = readBalancedAt(spec, i + 1, '{', '}');
        if (grp) i = grp.endIndex - 1;
      }
    }
  }
  return cols;
}

function splitTabularRows(body: string): string[] {
  const rows: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '{' && body[i - 1] !== '\\') depth += 1;
    else if (ch === '}' && body[i - 1] !== '\\') depth = Math.max(0, depth - 1);

    if (depth === 0 && ch === '\\' && body[i + 1] === '\\') {
      rows.push(current.trim());
      current = '';
      i += 1;
      if (body[i + 1] === '[') {
        const opt = readBalancedAt(body, i + 1, '[', ']');
        if (opt) i = opt.endIndex - 1;
      }
      continue;
    }
    current += ch;
  }
  if (current.trim()) rows.push(current.trim());
  return rows;
}

function splitTabularCells(row: string): string[] {
  const cells: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === '{' && row[i - 1] !== '\\') depth += 1;
    else if (ch === '}' && row[i - 1] !== '\\') depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === '&' && row[i - 1] !== '\\') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function renderTabular(rawBody: string, ctx: RenderContext): string {
  let body = rawBody.trim();
  let colAligns: ('left' | 'center' | 'right')[] = [];
  let hasVerticalRules = false;

  if (body.startsWith('{')) {
    const spec = readBalancedAt(body, 0, '{', '}');
    if (spec) {
      hasVerticalRules = spec.value.includes('|');
      colAligns = parseTabularColumnSpec(spec.value);
      body = body.slice(spec.endIndex).trim();
    }
  }

  const rawRows = splitTabularRows(body);
  const trHtml: string[] = [];
  let seenHeaderRule = false;
  let rowIndex = 0;

  for (const rawRow of rawRows) {
    let row = rawRow.trim();
    const hasTopBorder = /\\(?:hline|toprule|midrule)/u.test(row);
    const hasMidRule = /\\midrule/u.test(row);
    row = row
      .replace(/\\(?:hline|toprule|midrule|bottomrule)\b/gu, '')
      .replace(/\\cline\{[^{}]*\}/gu, '')
      .trim();

    if (!row) {
      if (hasMidRule) seenHeaderRule = true;
      continue;
    }

    const cells = splitTabularCells(row);
    const isHeaderRow = rowIndex === 0 && (!seenHeaderRule || hasTopBorder);
    const tag = isHeaderRow ? 'th' : 'td';

    const cellsHtml = cells
      .map((cell, colIdx) => {
        const mcMatch = /^\\multicolumn\{(\d+)\}\{([^{}]*)\}\{([\s\S]*)\}$/u.exec(cell.trim());
        if (mcMatch) {
          const span = Math.max(1, Number.parseInt(mcMatch[1], 10));
          const mcAlign = parseTabularColumnSpec(mcMatch[2])[0] ?? 'center';
          return `<${tag} colspan="${span}" class="tex-td-${mcAlign}">${renderInlineLatex(mcMatch[3], ctx)}</${tag}>`;
        }
        const align = colAligns[colIdx] ?? 'left';
        return `<${tag} class="tex-td-${align}">${renderInlineLatex(cell, ctx)}</${tag}>`;
      })
      .join('');

    const rowCls = isHeaderRow ? 'tex-tr-head' : hasTopBorder ? 'tex-tr-ruled' : '';
    trHtml.push(`<tr class="${rowCls}">${cellsHtml}</tr>`);
    rowIndex += 1;
  }

  const tableCls = hasVerticalRules ? 'tex-tabular tex-tabular-bordered' : 'tex-tabular';
  return `<div class="tex-table-wrap"><table class="${tableCls}"><tbody>${trHtml.join('')}</tbody></table></div>`;
}

function renderListEnvironment(
  envName: 'itemize' | 'enumerate',
  body: string,
  ctx: RenderContext,
): string {
  const tag = envName === 'enumerate' ? 'ol' : 'ul';
  const items: { customLabel: string | null; content: string }[] = [];

  // Split top-level \item occurrences (respecting nested lists)
  let depth = 0;
  let i = 0;
  let currentLabel: string | null = null;
  let currentBuf = '';
  let started = false;

  while (i < body.length) {
    if (body.startsWith('\\begin{itemize}', i) || body.startsWith('\\begin{enumerate}', i)) {
      depth += 1;
    } else if (body.startsWith('\\end{itemize}', i) || body.startsWith('\\end{enumerate}', i)) {
      depth = Math.max(0, depth - 1);
    }

    if (depth === 0 && /^\\item(?![A-Za-z])/u.test(body.slice(i))) {
      if (started) {
        items.push({ customLabel: currentLabel, content: currentBuf.trim() });
      }
      started = true;
      currentBuf = '';
      currentLabel = null;
      i += 5; // length of \item
      while (i < body.length && /[ \t]/u.test(body[i])) i += 1;
      if (body[i] === '[') {
        const opt = readBalancedAt(body, i, '[', ']');
        if (opt) {
          currentLabel = opt.value;
          i = opt.endIndex;
        }
      }
      continue;
    }

    if (started) {
      currentBuf += body[i];
    }
    i += 1;
  }

  if (started) {
    items.push({ customLabel: currentLabel, content: currentBuf.trim() });
  }

  const itemsHtml = items
    .map((item) => {
      const labelPrefix = item.customLabel
        ? `<strong class="tex-item-label">${renderInlineLatex(item.customLabel, ctx)}</strong> `
        : '';
      return `<li>${labelPrefix}${renderBlocks(item.content, ctx, true)}</li>`;
    })
    .join('');

  return `<${tag} class="tex-list tex-${envName}">${itemsHtml}</${tag}>`;
}

function findMatchingEnvEnd(source: string, envName: string, searchFrom: number): { body: string; endIndex: number } | null {
  const beginTag = `\\begin{${envName}}`;
  const endTag = `\\end{${envName}}`;
  let depth = 1;
  let pos = searchFrom;

  while (pos < source.length) {
    const nextBegin = source.indexOf(beginTag, pos);
    const nextEnd = source.indexOf(endTag, pos);
    if (nextEnd < 0) {
      return { body: source.slice(searchFrom), endIndex: source.length };
    }
    if (nextBegin >= 0 && nextBegin < nextEnd) {
      depth += 1;
      pos = nextBegin + beginTag.length;
    } else {
      depth -= 1;
      if (depth === 0) {
        return {
          body: source.slice(searchFrom, nextEnd),
          endIndex: nextEnd + endTag.length,
        };
      }
      pos = nextEnd + endTag.length;
    }
  }
  return null;
}

function renderTitleHeader(ctx: RenderContext): string {
  const titleHtml = ctx.metadata.title
    ? `<h1 class="tex-doc-title">${renderInlineLatex(ctx.metadata.title, ctx)}</h1>`
    : '';
  const authorsHtml = ctx.metadata.authors
    ? `<div class="tex-doc-authors">${renderInlineLatex(ctx.metadata.authors, ctx)}</div>`
    : '';
  const instituteHtml = ctx.metadata.institute
    ? `<div class="tex-doc-institute">${renderInlineLatex(ctx.metadata.institute, ctx)}</div>`
    : '';
  const dateHtml = ctx.metadata.date
    ? `<div class="tex-doc-date">${renderInlineLatex(ctx.metadata.date, ctx)}</div>`
    : '';

  if (!titleHtml && !authorsHtml && !dateHtml) return '';
  return `<header class="tex-maketitle">${titleHtml}${authorsHtml}${instituteHtml}${dateHtml}</header>`;
}

function renderBlocks(source: string, ctx: RenderContext, inlineParagraphMode = false): string {
  const blocks: string[] = [];
  let pos = 0;
  let paragraphBuf = '';

  const flushParagraph = () => {
    const trimmed = paragraphBuf.trim();
    paragraphBuf = '';
    if (!trimmed) return;
    // Split on double newlines into clean paragraphs
    const paras = trimmed
      .split(/\n\s*\n/u)
      .map((p) => p.trim())
      .filter(Boolean);
    for (const para of paras) {
      const rendered = renderInlineLatex(para.replace(/\n+/gu, ' '), ctx).trim();
      if (!rendered) continue;
      if (inlineParagraphMode && paras.length === 1 && blocks.length === 0) {
        blocks.push(rendered);
      } else {
        blocks.push(`<p class="tex-p">${rendered}</p>`);
      }
    }
  };

  while (pos < source.length) {
    // Display math \[ ... \]
    if (source[pos] === '\\' && source[pos + 1] === '[') {
      const end = source.indexOf('\\]', pos + 2);
      if (end > pos + 1) {
        flushParagraph();
        const mathExpr = source.slice(pos + 2, end);
        blocks.push(
          `<div class="tex-equation-row"><div class="tex-equation-body">${renderLatexMath(mathExpr, true)}</div></div>`,
        );
        pos = end + 2;
        continue;
      }
    }

    // Display math $$ ... $$
    if (source[pos] === '$' && source[pos + 1] === '$' && source[pos - 1] !== '\\') {
      const end = source.indexOf('$$', pos + 2);
      if (end > pos + 1) {
        flushParagraph();
        const mathExpr = source.slice(pos + 2, end);
        blocks.push(
          `<div class="tex-equation-row"><div class="tex-equation-body">${renderLatexMath(mathExpr, true)}</div></div>`,
        );
        pos = end + 2;
        continue;
      }
    }

    // Environments \begin{...}
    if (source.startsWith('\\begin{', pos)) {
      const nameArg = readBalancedAt(source, pos + 6, '{', '}');
      if (nameArg) {
        const envName = nameArg.value.trim();
        const matched = findMatchingEnvEnd(source, envName, nameArg.endIndex);
        if (matched) {
          flushParagraph();
          const envBody = matched.body;
          pos = matched.endIndex;

          if (envName === 'abstract') {
            blocks.push(
              `<section class="tex-abstract"><div class="tex-abstract-title">Abstract</div><div class="tex-abstract-body">${renderBlocks(envBody, ctx)}</div></section>`,
            );
            continue;
          }

          if (envName === 'frame') {
            ctx.counters.frame += 1;
            let inner = envBody.trimStart();
            let frameTitle = '';
            let frameSubtitle = '';

            if (inner.startsWith('[')) {
              const opt = readBalancedAt(inner, 0, '[', ']');
              if (opt) inner = inner.slice(opt.endIndex).trimStart();
            }
            if (inner.startsWith('{')) {
              const t = readBalancedAt(inner, 0, '{', '}');
              if (t) {
                frameTitle = t.value.trim();
                inner = inner.slice(t.endIndex).trimStart();
              }
            }
            const ftMatch = /\\frametitle\{([^{}]*)\}/u.exec(inner);
            if (ftMatch) {
              frameTitle = ftMatch[1].trim();
              inner = inner.replace(ftMatch[0], '');
            }
            const fstMatch = /\\framesubtitle\{([^{}]*)\}/u.exec(inner);
            if (fstMatch) {
              frameSubtitle = fstMatch[1].trim();
              inner = inner.replace(fstMatch[0], '');
            }

            const isTitleSlide = /\\titlepage\b/u.test(inner);
            if (isTitleSlide) {
              blocks.push(
                `<section class="tex-beamer-slide tex-beamer-title-slide" data-slide="${ctx.counters.frame}">` +
                  `<div class="tex-beamer-slide-inner">${renderTitleHeader(ctx)}</div>` +
                  `<footer class="tex-beamer-footer"><span>${escapeHtml(ctx.metadata.title || 'Presentation')}</span><span>${ctx.counters.frame}</span></footer>` +
                  `</section>`,
              );
            } else {
              const headerHtml = frameTitle
                ? `<div class="tex-beamer-header"><h2>${renderInlineLatex(frameTitle, ctx)}</h2>${frameSubtitle ? `<p class="tex-beamer-subtitle">${renderInlineLatex(frameSubtitle, ctx)}</p>` : ''}</div>`
                : '';
              blocks.push(
                `<section class="tex-beamer-slide" data-slide="${ctx.counters.frame}">` +
                  `${headerHtml}` +
                  `<div class="tex-beamer-body">${renderBlocks(inner, ctx)}</div>` +
                  `<footer class="tex-beamer-footer"><span>${escapeHtml(ctx.metadata.title || 'Beamer Deck')}</span><span>Slide ${ctx.counters.frame}</span></footer>` +
                  `</section>`,
              );
            }
            continue;
          }

          if (envName === 'itemize' || envName === 'enumerate') {
            blocks.push(renderListEnvironment(envName, envBody, ctx));
            continue;
          }

          if (envName === 'tabular') {
            blocks.push(renderTabular(envBody, ctx));
            continue;
          }

          if (envName === 'table' || envName === 'table*' || envName === 'figure' || envName === 'figure*') {
            const isTable = envName.startsWith('table');
            if (isTable) ctx.counters.table += 1;
            else ctx.counters.figure += 1;
            const num = isTable ? ctx.counters.table : ctx.counters.figure;
            const kindLabel = isTable ? 'Table' : 'Figure';
            let inner = envBody.trimStart();
            if (inner.startsWith('[')) {
              const opt = readBalancedAt(inner, 0, '[', ']');
              if (opt) inner = inner.slice(opt.endIndex);
            }

            const labelMatch = /\\label\{([^{}]+)\}/u.exec(inner);
            const anchorId = labelMatch
              ? (ctx.labelMap[labelMatch[1].trim()]?.anchorId ?? `${kindLabel.toLowerCase()}-${num}`)
              : `${kindLabel.toLowerCase()}-${num}`;

            let captionHtml = '';
            const capIdx = inner.indexOf('\\caption');
            if (capIdx >= 0) {
              const braceIdx = inner.indexOf('{', capIdx + 8);
              if (braceIdx >= 0) {
                const capArg = readBalancedAt(inner, braceIdx, '{', '}');
                if (capArg) {
                  captionHtml = `<figcaption class="tex-caption"><strong>${kindLabel} ${num}:</strong> ${renderInlineLatex(capArg.value, ctx)}</figcaption>`;
                  inner = inner.slice(0, capIdx) + inner.slice(capArg.endIndex);
                }
              }
            }
            inner = inner.replace(/\\label\{[^{}]+\}/gu, '');

            blocks.push(
              `<figure id="${escapeHtml(anchorId)}" class="tex-float tex-float-${kindLabel.toLowerCase()}">` +
                `${isTable ? captionHtml : ''}` +
                `<div class="tex-float-content">${renderBlocks(inner, ctx)}</div>` +
                `${isTable ? '' : captionHtml}` +
                `</figure>`,
            );
            continue;
          }

          if (envName === 'equation' || envName === 'equation*') {
            const numbered = envName === 'equation';
            let numTag = '';
            let anchorId = '';
            if (numbered) {
              ctx.counters.equation += 1;
              numTag = `<span class="tex-equation-num">(${ctx.counters.equation})</span>`;
              const labelMatch = /\\label\{([^{}]+)\}/u.exec(envBody);
              anchorId = labelMatch
                ? (ctx.labelMap[labelMatch[1].trim()]?.anchorId ?? `eq-${ctx.counters.equation}`)
                : `eq-${ctx.counters.equation}`;
            }
            const idAttr = anchorId ? ` id="${escapeHtml(anchorId)}"` : '';
            blocks.push(
              `<div${idAttr} class="tex-equation-row" data-equation="true">` +
                `<div class="tex-equation-body">${renderLatexMath(envBody, true)}</div>${numTag}</div>`,
            );
            continue;
          }

          if (envName === 'align' || envName === 'align*' || envName === 'gather' || envName === 'gather*') {
            const numbered = !envName.endsWith('*');
            let numTag = '';
            let anchorId = '';
            if (numbered) {
              ctx.counters.equation += 1;
              numTag = `<span class="tex-equation-num">(${ctx.counters.equation})</span>`;
              const labelMatch = /\\label\{([^{}]+)\}/u.exec(envBody);
              anchorId = labelMatch
                ? (ctx.labelMap[labelMatch[1].trim()]?.anchorId ?? `eq-${ctx.counters.equation}`)
                : `eq-${ctx.counters.equation}`;
            }
            const idAttr = anchorId ? ` id="${escapeHtml(anchorId)}"` : '';
            blocks.push(
              `<div${idAttr} class="tex-equation-row" data-equation="true">` +
                `<div class="tex-equation-body">${renderAlignMath(envBody)}</div>${numTag}</div>`,
            );
            continue;
          }

          if (THEOREM_LABELS[envName]) {
            const titleWord = THEOREM_LABELS[envName];
            ctx.counters.theorems[envName] = (ctx.counters.theorems[envName] ?? 0) + 1;
            const num = ctx.counters.theorems[envName];

            let inner = envBody.trimStart();
            let optTitle = '';
            if (inner.startsWith('[')) {
              const opt = readBalancedAt(inner, 0, '[', ']');
              if (opt) {
                optTitle = opt.value.trim();
                inner = inner.slice(opt.endIndex);
              }
            }
            const labelMatch = /\\label\{([^{}]+)\}/u.exec(inner);
            const anchorId = labelMatch
              ? (ctx.labelMap[labelMatch[1].trim()]?.anchorId ?? `${envName}-${num}`)
              : `${envName}-${num}`;
            inner = inner.replace(/\\label\{[^{}]+\}/gu, '');

            const heading = optTitle
              ? `${titleWord} ${num} (${renderInlineLatex(optTitle, ctx)}).`
              : `${titleWord} ${num}.`;
            const bodyCls = envName === 'definition' || envName === 'remark' || envName === 'example'
              ? 'tex-theorem-body tex-theorem-upright'
              : 'tex-theorem-body';

            blocks.push(
              `<div id="${escapeHtml(anchorId)}" class="tex-theorem tex-env-${envName}" data-theorem="${envName}">` +
                `<span class="tex-theorem-head">${heading}</span> ` +
                `<span class="${bodyCls}">${renderBlocks(inner, ctx, true)}</span>` +
                `</div>`,
            );
            continue;
          }

          if (envName === 'proof') {
            let inner = envBody.trimStart();
            let optTitle = 'Proof';
            if (inner.startsWith('[')) {
              const opt = readBalancedAt(inner, 0, '[', ']');
              if (opt) {
                optTitle = opt.value.trim();
                inner = inner.slice(opt.endIndex);
              }
            }
            blocks.push(
              `<div class="tex-proof" data-proof="true">` +
                `<em class="tex-proof-head">${renderInlineLatex(optTitle, ctx)}.</em> ` +
                `<span class="tex-proof-body">${renderBlocks(inner, ctx, true)}</span>` +
                `<span class="tex-qed" aria-label="QED">&#9633;</span>` +
                `</div>`,
            );
            continue;
          }

          if (envName === 'verbatim' || envName === 'lstlisting') {
            let inner = envBody;
            if (inner.trimStart().startsWith('[')) {
              const trimmed = inner.trimStart();
              const opt = readBalancedAt(trimmed, 0, '[', ']');
              if (opt) inner = trimmed.slice(opt.endIndex);
            }
            blocks.push(`<pre class="tex-verbatim"><code>${escapeHtml(inner.replace(/^\n|\n$/gu, ''))}</code></pre>`);
            continue;
          }

          if (envName === 'quote' || envName === 'quotation') {
            blocks.push(`<blockquote class="tex-quote">${renderBlocks(envBody, ctx)}</blockquote>`);
            continue;
          }

          if (envName === 'center') {
            blocks.push(`<div class="tex-center">${renderBlocks(envBody, ctx)}</div>`);
            continue;
          }

          if (envName === 'block' || envName === 'alertblock' || envName === 'exampleblock') {
            let inner = envBody.trimStart();
            let blockTitle = '';
            if (inner.startsWith('{')) {
              const t = readBalancedAt(inner, 0, '{', '}');
              if (t) {
                blockTitle = t.value.trim();
                inner = inner.slice(t.endIndex);
              }
            }
            blocks.push(
              `<div class="tex-beamer-block tex-${envName}">` +
                `${blockTitle ? `<div class="tex-beamer-block-title">${renderInlineLatex(blockTitle, ctx)}</div>` : ''}` +
                `<div class="tex-beamer-block-body">${renderBlocks(inner, ctx)}</div>` +
                `</div>`,
            );
            continue;
          }

          if (envName === 'thebibliography') {
            // Skip raw manual bibliography wrapper and render items cleanly
            blocks.push(`<div class="tex-env-generic">${renderBlocks(envBody, ctx)}</div>`);
            continue;
          }

          // Fallback generic environment
          blocks.push(`<div class="tex-env-generic">${renderBlocks(envBody, ctx)}</div>`);
          continue;
        }
      }
    }

    // \maketitle
    if (/^\\maketitle(?![A-Za-z])/u.test(source.slice(pos))) {
      flushParagraph();
      blocks.push(renderTitleHeader(ctx));
      pos += '\\maketitle'.length;
      continue;
    }

    // \tableofcontents
    if (/^\\tableofcontents(?![A-Za-z])/u.test(source.slice(pos))) {
      flushParagraph();
      const tocItems = ctx.outline
        .map(
          (item) =>
            `<li class="tex-toc-l${item.level}"><a href="#${escapeHtml(item.id)}">` +
            `${item.number ? `<span class="tex-toc-num">${escapeHtml(item.number)}</span> ` : ''}` +
            `${escapeHtml(item.title)}</a></li>`,
        )
        .join('');
      blocks.push(
        `<nav class="tex-toc"><div class="tex-toc-title">Contents</div><ul>${tocItems}</ul></nav>`,
      );
      pos += '\\tableofcontents'.length;
      continue;
    }

    // \section, \subsection, \subsubsection (and starred variants)
    const secMatch = /^\\(sub){0,2}section(\*)?\s*/u.exec(source.slice(pos));
    if (secMatch) {
      const cmdFull = secMatch[0];
      const starred = Boolean(secMatch[2]);
      let cursor = pos + cmdFull.length;
      if (source[cursor] === '[') {
        const opt = readBalancedAt(source, cursor, '[', ']');
        if (opt) {
          cursor = opt.endIndex;
          while (cursor < source.length && /\s/u.test(source[cursor])) cursor += 1;
        }
      }
      const titleArg = readBalancedAt(source, cursor, '{', '}');
      if (titleArg) {
        flushParagraph();
        const isSubSub = cmdFull.startsWith('\\subsubsection');
        const isSub = !isSubSub && cmdFull.startsWith('\\subsection');
        const level: 1 | 2 | 3 = isSubSub ? 3 : isSub ? 2 : 1;

        let numberStr = '';
        if (!starred) {
          if (level === 1) {
            ctx.counters.section += 1;
            ctx.counters.subsection = 0;
            ctx.counters.subsubsection = 0;
            numberStr = `${ctx.counters.section}`;
          } else if (level === 2) {
            ctx.counters.subsection += 1;
            ctx.counters.subsubsection = 0;
            numberStr = `${ctx.counters.section}.${ctx.counters.subsection}`;
          } else {
            ctx.counters.subsubsection += 1;
            numberStr = `${ctx.counters.section}.${ctx.counters.subsection}.${ctx.counters.subsubsection}`;
          }
        }

        const anchorId = `sec-${numberStr ? numberStr.replace(/\./gu, '-') : `unnum-${blocks.length + 1}`}`;
        const tag = level === 1 ? 'h2' : level === 2 ? 'h3' : 'h4';
        const numSpan = numberStr ? `<span class="tex-sec-num">${escapeHtml(numberStr)}</span> ` : '';
        blocks.push(
          `<${tag} id="${escapeHtml(anchorId)}" class="tex-h${level}" data-section-level="${level}">` +
            `${numSpan}${renderInlineLatex(titleArg.value, ctx)}</${tag}>`,
        );
        pos = titleArg.endIndex;
        continue;
      }
    }

    // \hrule / \rule
    if (/^\\hrule(?![A-Za-z])/u.test(source.slice(pos))) {
      flushParagraph();
      blocks.push('<hr class="tex-rule" />');
      pos += '\\hrule'.length;
      continue;
    }

    paragraphBuf += source[pos];
    pos += 1;
  }

  flushParagraph();
  return blocks.join('\n');
}

function stripInlineTexToPlainText(text: string): string {
  return text
    .replace(/\\(?:textbf|textit|emph|texttt|textsc|underline)\{([^{}]*)\}/gu, '$1')
    .replace(/\\(?:cite|ref|eqref|label)\{[^{}]*\}/gu, '')
    .replace(/\$[^$]*\$/gu, '')
    .replace(/\\[A-Za-z]+\*?(?:\[[^\]]*\])?/gu, '')
    .replace(/[{}]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

/**
 * Counts academic manuscript words in the LaTeX document body (excluding preamble, commands, and comments).
 */
export function countLatexWords(texSource: string): number {
  const cleaned = stripLatexCommentsPreserveLines(texSource);
  const docMatch = /\\begin\{document\}([\s\S]*?)\\end\{document\}/u.exec(cleaned);
  const body = docMatch ? docMatch[1] : cleaned;
  const stripped = body
    .replace(/\\begin\{(?:equation|align|gather|verbatim|lstlisting)\*?\}[\s\S]*?\\end\{(?:equation|align|gather|verbatim|lstlisting)\*?\}/gu, ' ')
    .replace(/\\\[[\s\S]*?\\\]/gu, ' ')
    .replace(/\$\$[\s\S]*?\$\$/gu, ' ')
    .replace(/\$[^$\n]+\$/gu, ' x ')
    .replace(/\\(?:label|ref|eqref|cite[pt]?|bibliography|bibliographystyle|usepackage|documentclass|input|include)\*?(?:\[[^\]]*\])?\{[^{}]*\}/gu, ' ')
    .replace(/\\(?:begin|end)\{[^{}]*\}(?:\[[^\]]*\])?/gu, ' ')
    .replace(/\\[A-Za-z]+\*?/gu, ' ')
    .replace(/[{}[\]\\&~^_]/gu, ' ');

  const words = stripped.match(/[A-Za-z0-9\u4e00-\u9fff]+(?:['’-][A-Za-z0-9]+)*/gu);
  return words ? words.length : 0;
}

/**
 * Compiles a LaTeX `.tex` document together with sibling project `.bib` / `.tex` files
 * into structured typeset HTML, outline, cross-references, bibliography, counts, and diagnostics.
 */
export function compileLatexDocument(
  texSource: string,
  projectFiles: readonly ProjectFile[] = [],
): CompiledLatexDocument {
  // Parse all project .bib files
  const bibEntries: BibEntry[] = [];
  const bibByKey = new Map<string, BibEntry>();
  for (const file of projectFiles) {
    if (file.kind === 'bib') {
      for (const entry of parseBibTex(file.content)) {
        if (!bibByKey.has(entry.key)) {
          bibByKey.set(entry.key, entry);
          bibEntries.push(entry);
        }
      }
    }
  }

  const expandedSource = expandProjectInputs(texSource, projectFiles);
  const diagnostics = lintLatexDocument(expandedSource, bibEntries);
  const cleaned = stripLatexCommentsPreserveLines(expandedSource);

  // Extract documentclass
  const docClassMatch = /\\documentclass(?:\[([^\]]*)\])?\{([^{}]+)\}/u.exec(cleaned);
  const documentClassOptions = docClassMatch?.[1]
    ? docClassMatch[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const documentClass = docClassMatch?.[2]?.trim() || 'article';
  const lowerClass = documentClass.toLowerCase();
  const isBeamer = lowerClass === 'beamer';
  const isCv =
    lowerClass.includes('cv') ||
    lowerClass.includes('resume') ||
    /\\usepackage(?:\[[^\]]*\])?\{[^}]*cv[^}]*\}/iu.test(cleaned);
  const isTwoColumn =
    !isBeamer &&
    !isCv &&
    (lowerClass.includes('ieeetran') ||
      lowerClass.includes('ieeeconf') ||
      documentClassOptions.some((o) => o.toLowerCase() === 'twocolumn'));

  const title = readCommandArg(cleaned, /\\title\b/u);
  const authors = readCommandArg(cleaned, /\\author\b/u);
  const date = readCommandArg(cleaned, /\\date\b/u);
  const institute = readCommandArg(cleaned, /\\institute\b/u);

  // Extract body between \begin{document} and \end{document}
  const beginDocIdx = cleaned.indexOf('\\begin{document}');
  const endDocIdx = cleaned.lastIndexOf('\\end{document}');
  const bodyStartOffset = beginDocIdx >= 0 ? beginDocIdx + '\\begin{document}'.length : 0;
  const body =
    beginDocIdx >= 0
      ? cleaned.slice(bodyStartOffset, endDocIdx > beginDocIdx ? endDocIdx : cleaned.length)
      : cleaned;

  // PASS 1: Outline, section/equation/theorem/table/figure labels, and citation order
  const outline: LatexOutlineItem[] = [];
  const labelMap: Record<string, ResolvedLabel> = {};
  const citeNumberMap: Record<string, number> = {};
  const citedKeys: string[] = [];

  let sec = 0;
  let subsec = 0;
  let subsubsec = 0;
  let eqCount = 0;
  let tabCount = 0;
  let figCount = 0;
  let topLevelSectionCount = 0;
  const thmCounts: Record<string, number> = {};

  let lastAnchor: { display: string; kind: ResolvedLabel['kind']; anchorId: string } | null = null;

  // Scan structural tokens in document order
  const structRegex =
    /\\(sub){0,2}section(\*)?(?:\[[^\]]*\])?\{|\\begin\{(equation|align|gather|table\*?|figure\*?|theorem|lemma|proposition|corollary|definition|remark|example)\}|\\label\{([^{}]+)\}|\\cite[pt]?(?:\[[^\]]*\])*\{([^{}]+)\}/gu;

  let m: RegExpExecArray | null;
  while ((m = structRegex.exec(body)) !== null) {
    const token = m[0];
    if (token.startsWith('\\section') || token.startsWith('\\subsection') || token.startsWith('\\subsubsection')) {
      const starred = Boolean(m[2]);
      const bracePos = m.index + token.length - 1;
      const arg = readBalancedAt(body, bracePos, '{', '}');
      if (!arg) continue;
      const isSubSub = token.startsWith('\\subsubsection');
      const isSub = !isSubSub && token.startsWith('\\subsection');
      const level: 1 | 2 | 3 = isSubSub ? 3 : isSub ? 2 : 1;

      let numStr = '';
      if (!starred) {
        if (level === 1) {
          sec += 1;
          subsec = 0;
          subsubsec = 0;
          numStr = `${sec}`;
        } else if (level === 2) {
          subsec += 1;
          subsubsec = 0;
          numStr = `${sec}.${subsec}`;
        } else {
          subsubsec += 1;
          numStr = `${sec}.${subsec}.${subsubsec}`;
        }
      }
      if (level === 1) topLevelSectionCount += 1;

      const anchorId = `sec-${numStr ? numStr.replace(/\./gu, '-') : `unnum-${outline.length + 1}`}`;
      outline.push({
        id: anchorId,
        level,
        number: numStr,
        title: stripInlineTexToPlainText(arg.value),
        line: lineNumberAt(cleaned, bodyStartOffset + m.index),
      });
      lastAnchor = {
        display: numStr || stripInlineTexToPlainText(arg.value),
        kind: 'section',
        anchorId,
      };
    } else if (m[3]) {
      const env = m[3];
      if (env === 'equation' || env === 'align' || env === 'gather') {
        eqCount += 1;
        lastAnchor = { display: `${eqCount}`, kind: 'equation', anchorId: `eq-${eqCount}` };
      } else if (env === 'table' || env === 'table*') {
        tabCount += 1;
        lastAnchor = { display: `${tabCount}`, kind: 'table', anchorId: `table-${tabCount}` };
      } else if (env === 'figure' || env === 'figure*') {
        figCount += 1;
        lastAnchor = { display: `${figCount}`, kind: 'figure', anchorId: `figure-${figCount}` };
      } else if (THEOREM_LABELS[env]) {
        thmCounts[env] = (thmCounts[env] ?? 0) + 1;
        const n = thmCounts[env];
        lastAnchor = { display: `${n}`, kind: 'theorem', anchorId: `${env}-${n}` };
      }
    } else if (m[4]) {
      const labelKey = m[4].trim();
      if (labelKey && !labelMap[labelKey] && lastAnchor) {
        labelMap[labelKey] = {
          key: labelKey,
          display: lastAnchor.display,
          kind: lastAnchor.kind,
          anchorId: lastAnchor.anchorId,
        };
      }
    } else if (m[5]) {
      const keys = m[5]
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      for (const key of keys) {
        if (bibByKey.has(key) && citeNumberMap[key] === undefined) {
          citedKeys.push(key);
          citeNumberMap[key] = citedKeys.length;
        }
      }
    }
  }

  // If \nocite{*} appears, include all remaining bib entries
  if (/\\nocite\{\*\}/u.test(cleaned)) {
    for (const entry of bibEntries) {
      if (citeNumberMap[entry.key] === undefined) {
        citedKeys.push(entry.key);
        citeNumberMap[entry.key] = citedKeys.length;
      }
    }
  }

  // PASS 2: Render body HTML
  const ctx: RenderContext = {
    labelMap,
    citeNumberMap,
    bibByKey,
    outline,
    metadata: { title, authors, date, institute },
    isBeamer,
    counters: {
      section: 0,
      subsection: 0,
      subsubsection: 0,
      equation: 0,
      table: 0,
      figure: 0,
      frame: 0,
      theorems: {},
    },
  };

  let bodyHtml = renderBlocks(body, ctx);
  // If user omitted \maketitle but defined \title (and not Beamer), show title header automatically
  if (!isBeamer && title && !/\\maketitle(?![A-Za-z])/u.test(body)) {
    bodyHtml = `${renderTitleHeader(ctx)}\n${bodyHtml}`;
  }

  // Render auto-linked References section from cited BibTeX entries
  let bibliographyHtml = '';
  if (citedKeys.length > 0) {
    const items = citedKeys
      .map((key) => {
        const entry = bibByKey.get(key);
        if (!entry) return '';
        return formatBibEntryHtml(entry, citeNumberMap[key]);
      })
      .filter(Boolean)
      .join('\n');

    bibliographyHtml =
      `<section class="tex-bibliography" data-bibliography="true">` +
      `<h2 class="tex-h1 tex-bib-heading">References</h2>` +
      `<ol class="tex-bib-list">${items}</ol>` +
      `</section>`;
  }

  // Extract abstract text separately for consumers that need it
  const abstractMatch = /\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/u.exec(body);
  const abstractHtml = abstractMatch ? renderBlocks(abstractMatch[1], ctx) : '';

  return {
    title: stripInlineTexToPlainText(title) || 'Untitled Manuscript',
    authors: stripInlineTexToPlainText(authors),
    date: stripInlineTexToPlainText(date),
    documentClass,
    documentClassOptions,
    isTwoColumn,
    isBeamer,
    isCv,
    abstractHtml,
    bodyHtml,
    bibliographyHtml,
    outline,
    diagnostics,
    sectionCount: outline.length,
    topLevelSectionCount,
    wordCount: countLatexWords(expandedSource),
    equationCount: eqCount,
    citationCount: citedKeys.length,
    labelMap,
    citedKeys,
  };
}

/**
 * Inserts a LaTeX snippet cleanly before `\end{document}` (or appends it if absent).
 */
export function insertLatexSnippetIntoDocument(source: string, snippet: string): string {
  const cleanSnippet = snippet.trim();
  if (!cleanSnippet) return source;

  const endIdx = source.lastIndexOf('\\end{document}');
  if (endIdx >= 0) {
    const before = source.slice(0, endIdx).trimEnd();
    const after = source.slice(endIdx);
    return `${before}\n\n${cleanSnippet}\n\n${after}`;
  }

  const trimmed = source.trimEnd();
  return trimmed ? `${trimmed}\n\n${cleanSnippet}\n` : `${cleanSnippet}\n`;
}
