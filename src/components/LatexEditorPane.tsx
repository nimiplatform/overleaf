import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bold,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Heading2,
  Italic,
  Link2,
  Sigma,
  Table2,
} from 'lucide-react';
import { MATH_SYMBOL_CATEGORIES } from '@/core/mathSymbols';
import type { BibEntry, LatexDiagnostic, ProjectFile, ResolvedLabel } from '@/core/types';

export interface LatexEditorPaneProps {
  readonly file: ProjectFile;
  readonly diagnostics: readonly LatexDiagnostic[];
  readonly bibEntries: readonly BibEntry[];
  readonly labels: readonly ResolvedLabel[];
  readonly jumpTarget: { readonly line: number; readonly token: number } | null;
  readonly onChangeContent: (nextContent: string) => void;
  readonly onRecompile: () => void;
}

export function LatexEditorPane({
  file,
  diagnostics,
  bibEntries,
  labels,
  jumpTarget,
  onChangeContent,
  onRecompile,
}: LatexEditorPaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const paletteRef = useRef<HTMLDivElement>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteCategory, setPaletteCategory] = useState(MATH_SYMBOL_CATEGORIES[0].id);
  const [citeMenuOpen, setCiteMenuOpen] = useState(false);
  const [refMenuOpen, setRefMenuOpen] = useState(false);
  const [logsExpanded, setLogsExpanded] = useState(false);

  const lines = useMemo(() => file.content.split('\n'), [file.content]);
  const errorCount = useMemo(
    () => diagnostics.filter((d) => d.severity === 'error').length,
    [diagnostics],
  );
  const warningCount = useMemo(
    () => diagnostics.filter((d) => d.severity === 'warning').length,
    [diagnostics],
  );

  const diagByLine = useMemo(() => {
    const map = new Map<number, 'error' | 'warning'>();
    for (const d of diagnostics) {
      const existing = map.get(d.line);
      if (!existing || d.severity === 'error') {
        map.set(d.line, d.severity);
      }
    }
    return map;
  }, [diagnostics]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target as Node)) {
        setPaletteOpen(false);
        setCiteMenuOpen(false);
        setRefMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (!jumpTarget || !textareaRef.current) return;
    const ta = textareaRef.current;
    const allLines = file.content.split('\n');
    const clampedLine = Math.max(1, Math.min(allLines.length, jumpTarget.line));
    let charOffset = 0;
    for (let i = 0; i < clampedLine - 1; i += 1) {
      charOffset += allLines[i].length + 1;
    }
    ta.focus();
    ta.setSelectionRange(charOffset, charOffset + (allLines[clampedLine - 1]?.length ?? 0));
    const approxLineHeight = 20.8;
    ta.scrollTop = Math.max(0, (clampedLine - 5) * approxLineHeight);
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  }, [jumpTarget, file.content]);

  const insertAtCursor = (before: string, after = '', placeholder = '') => {
    const ta = textareaRef.current;
    if (!ta) {
      onChangeContent(`${file.content}${before}${placeholder}${after}`);
      return;
    }
    const start = ta.selectionStart ?? file.content.length;
    const end = ta.selectionEnd ?? file.content.length;
    const selected = file.content.slice(start, end) || placeholder;
    const next =
      file.content.slice(0, start) + before + selected + after + file.content.slice(end);
    onChangeContent(next);
    requestAnimationFrame(() => {
      ta.focus();
      const cursorStart = start + before.length;
      ta.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'Enter')) {
      e.preventDefault();
      onRecompile();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor('  ');
    }
  };

  const activeCategory =
    MATH_SYMBOL_CATEGORIES.find((c) => c.id === paletteCategory) ?? MATH_SYMBOL_CATEGORIES[0];

  return (
    <section className="no-print flex-1 min-w-[280px] flex flex-col border-r border-[var(--ol-border)] bg-[var(--ol-editor-bg)] overflow-hidden">
      {/* Editor Formatting & Symbol Toolbar */}
      <div
        ref={paletteRef}
        className="relative flex items-center flex-wrap gap-1 px-2.5 py-1.5 border-b border-[var(--ol-border)] bg-[var(--ol-surface)] text-xs"
      >
        <span className="font-mono text-[11px] font-semibold text-[var(--ol-text-muted)] mr-1.5 px-1.5 py-0.5 rounded bg-[var(--ol-surface-subtle)]">
          {file.name}
        </span>

        {file.kind === 'tex' && (
          <>
            <button
              type="button"
              onClick={() => insertAtCursor('\\textbf{', '}', 'bold text')}
              className="ol-tool-btn"
              title="Bold (\\textbf{})"
              aria-label="Insert bold text"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertAtCursor('\\textit{', '}', 'italic text')}
              className="ol-tool-btn"
              title="Italic (\\textit{})"
              aria-label="Insert italic text"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertAtCursor('\n\\section{', '}\n', 'New Section')}
              className="ol-tool-btn"
              title="Insert \\section{}"
            >
              <Heading2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Section</span>
            </button>
            <button
              type="button"
              onClick={() =>
                insertAtCursor(
                  '\n\\begin{equation}\n',
                  '\n\\end{equation}\n',
                  'f(x) = \\int_{0}^{\\infty} e^{-tx}\\,dt',
                )
              }
              className="ol-tool-btn"
              title="Insert numbered equation"
            >
              <Sigma className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Eq</span>
            </button>
            <button
              type="button"
              onClick={() =>
                insertAtCursor(
                  '\n\\begin{tabular}{l c r}\n\\toprule\n\\textbf{Method} & \\textbf{Score} & \\textbf{Time} \\\\\n\\midrule\nBaseline & 0.84 & 12 ms \\\\\nProposed & 0.93 & 4 ms \\\\\n\\bottomrule\n\\end{tabular}\n',
                )
              }
              className="ol-tool-btn"
              title="Insert LaTeX table"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Table</span>
            </button>

            <div className="h-4 w-px bg-[var(--ol-border)] mx-0.5" />

            {/* Quick Math Symbol Palette toggle */}
            <button
              type="button"
              onClick={() => {
                setPaletteOpen((v) => !v);
                setCiteMenuOpen(false);
                setRefMenuOpen(false);
              }}
              className={`ol-tool-btn ${paletteOpen ? 'bg-[#47a141]/15 text-[#138a07] dark:text-[#6bd964]' : ''}`}
              title="Quick Math Symbol Palette"
            >
              <span className="font-serif font-semibold">Ω</span>
              <span>Symbols</span>
            </button>

            {/* Quick \cite{} picker */}
            <button
              type="button"
              onClick={() => {
                setCiteMenuOpen((v) => !v);
                setPaletteOpen(false);
                setRefMenuOpen(false);
              }}
              className={`ol-tool-btn ${citeMenuOpen ? 'bg-[#47a141]/15 text-[#138a07] dark:text-[#6bd964]' : ''}`}
              title="Insert BibTeX citation"
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Cite</span>
            </button>

            {/* Quick \ref{} picker */}
            <button
              type="button"
              onClick={() => {
                setRefMenuOpen((v) => !v);
                setPaletteOpen(false);
                setCiteMenuOpen(false);
              }}
              className={`ol-tool-btn ${refMenuOpen ? 'bg-[#47a141]/15 text-[#138a07] dark:text-[#6bd964]' : ''}`}
              title="Insert cross-reference"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Ref</span>
            </button>
          </>
        )}

        {/* Math Symbol Palette Popover */}
        {paletteOpen && (
          <div className="ol-popover left-2 top-full mt-1 w-80 p-2.5 z-30">
            <div className="flex items-center gap-1 mb-2 border-b border-[var(--ol-border)] pb-1.5">
              {MATH_SYMBOL_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setPaletteCategory(cat.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    cat.id === activeCategory.id
                      ? 'bg-[#47a141] text-white'
                      : 'text-[var(--ol-text-muted)] hover:bg-[var(--ol-surface-subtle)]'
                  }`}
                >
                  {cat.title}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {activeCategory.items.map((item) => (
                <button
                  key={item.snippet}
                  type="button"
                  onClick={() => {
                    insertAtCursor(item.snippet);
                    setPaletteOpen(false);
                  }}
                  title={`${item.description} (${item.snippet})`}
                  className="flex flex-col items-center justify-center rounded border border-[var(--ol-border)] bg-[var(--ol-surface)] hover:border-[#47a141] hover:bg-[#47a141]/10 py-1.5 px-1 transition-colors"
                >
                  <span className="font-serif text-sm text-[var(--ol-text)] leading-tight">
                    {item.label}
                  </span>
                  <span className="text-[9px] font-mono text-[var(--ol-text-soft)] truncate max-w-full mt-0.5">
                    {item.description}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Citation Picker Popover */}
        {citeMenuOpen && (
          <div className="ol-popover left-2 top-full mt-1 w-72 p-2 z-30 max-h-60 overflow-y-auto">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)] px-1.5 pb-1">
              Project BibTeX Entries ({bibEntries.length})
            </div>
            {bibEntries.length === 0 ? (
              <div className="px-1.5 py-2 text-xs text-[var(--ol-text-soft)]">
                Add entries to your `.bib` file to insert citations.
              </div>
            ) : (
              bibEntries.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    insertAtCursor(`\\cite{${entry.key}}`);
                    setCiteMenuOpen(false);
                  }}
                  className="w-full text-left rounded px-2 py-1.5 hover:bg-[var(--ol-surface-subtle)] transition-colors"
                >
                  <div className="font-mono text-[11px] font-semibold text-[#138a07] dark:text-[#6bd964]">
                    \cite&#123;{entry.key}&#125;
                  </div>
                  <div className="text-[11px] text-[var(--ol-text-muted)] truncate">
                    {entry.title} ({entry.year})
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {/* Cross-Ref Picker Popover */}
        {refMenuOpen && (
          <div className="ol-popover left-2 top-full mt-1 w-64 p-2 z-30 max-h-60 overflow-y-auto">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ol-text-soft)] px-1.5 pb-1">
              Declared Labels ({labels.length})
            </div>
            {labels.length === 0 ? (
              <div className="px-1.5 py-2 text-xs text-[var(--ol-text-soft)]">
                Add `\label&#123;...&#125;` to sections, equations, or tables.
              </div>
            ) : (
              labels.map((lbl) => (
                <button
                  key={lbl.key}
                  type="button"
                  onClick={() => {
                    const cmd = lbl.kind === 'equation' ? `\\eqref{${lbl.key}}` : `\\ref{${lbl.key}}`;
                    insertAtCursor(cmd);
                    setRefMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--ol-surface-subtle)]"
                >
                  <span className="font-mono text-[11px] text-[var(--ol-text)] truncate">
                    {lbl.key}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--ol-surface-subtle)] text-[var(--ol-text-soft)] shrink-0">
                    {lbl.kind} {lbl.display}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Code Editor with Synced Line Numbers */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="ol-editor-gutter w-11 shrink-0 py-3 pr-2 text-right font-mono text-[12px] leading-[1.6] overflow-hidden select-none border-r border-[var(--ol-border)]"
        >
          {lines.map((_, idx) => {
            const lineNo = idx + 1;
            const diagSev = diagByLine.get(lineNo);
            return (
              <div
                key={lineNo}
                className={`flex items-center justify-end gap-1 h-[20.8px] ${
                  diagSev === 'error'
                    ? 'text-red-500 font-semibold'
                    : diagSev === 'warning'
                      ? 'text-amber-500 font-semibold'
                      : 'text-[var(--ol-text-soft)]'
                }`}
              >
                {diagSev && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      diagSev === 'error' ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                  />
                )}
                <span>{lineNo}</span>
              </div>
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          data-testid="ol-tex-editor"
          aria-label={`LaTeX source editor for ${file.name}`}
          value={file.content}
          onChange={(e) => onChangeContent(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={(e) => {
            if (gutterRef.current) {
              gutterRef.current.scrollTop = e.currentTarget.scrollTop;
            }
          }}
          spellCheck={false}
          className="ol-editor-textarea flex-1 w-full h-full resize-none border-0 outline-none py-3 px-3.5 font-mono text-[13px] leading-[1.6] bg-transparent text-[var(--ol-text)]"
        />
      </div>

      {/* LaTeX Logs & Diagnostics Bar */}
      <div className="border-t border-[var(--ol-border)] bg-[var(--ol-surface)] shrink-0">
        <button
          type="button"
          onClick={() => setLogsExpanded((v) => !v)}
          className="w-full flex items-center justify-between px-3 py-1.5 text-xs hover:bg-[var(--ol-surface-subtle)] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            {errorCount === 0 && warningCount === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[#138a07] dark:text-[#6bd964] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                LaTeX Logs: 0 errors, 0 warnings
              </span>
            ) : (
              <>
                {errorCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {errorCount} {errorCount === 1 ? 'error' : 'errors'}
                  </span>
                )}
                {warningCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {warningCount} {warningCount === 1 ? 'warning' : 'warnings'}
                  </span>
                )}
              </>
            )}
          </div>
          <span className="flex items-center gap-1 text-[11px] text-[var(--ol-text-soft)]">
            {logsExpanded ? 'Hide logs' : 'Logs'}
            {logsExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {logsExpanded && (
          <div className="max-h-36 overflow-y-auto border-t border-[var(--ol-border)] divide-y divide-[var(--ol-border)]">
            {diagnostics.length === 0 ? (
              <div className="px-3 py-2 text-xs text-[var(--ol-text-soft)]">
                All braces, environments, cross-references, and BibTeX citations resolved cleanly.
              </div>
            ) : (
              diagnostics.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    const ta = textareaRef.current;
                    if (!ta) return;
                    const all = file.content.split('\n');
                    let offset = 0;
                    for (let i = 0; i < Math.min(d.line - 1, all.length); i += 1) {
                      offset += all[i].length + 1;
                    }
                    ta.focus();
                    ta.setSelectionRange(offset, offset + (all[d.line - 1]?.length ?? 0));
                    ta.scrollTop = Math.max(0, (d.line - 4) * 20.8);
                  }}
                  className="w-full flex items-start gap-2 px-3 py-1.5 text-left text-xs hover:bg-[var(--ol-surface-subtle)]"
                >
                  {d.severity === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  <span className="font-mono text-[11px] text-[var(--ol-text-soft)] shrink-0">
                    L{d.line}
                  </span>
                  <span className="text-[var(--ol-text)] flex-1">{d.message}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
