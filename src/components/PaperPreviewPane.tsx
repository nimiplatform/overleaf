import { Printer, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';
import type { CompiledLatexDocument } from '@/core/types';

export interface PaperPreviewPaneProps {
  readonly compiled: CompiledLatexDocument;
  readonly autoCompile: boolean;
  readonly previewZoom: number;
  readonly hasUncompiledEdits: boolean;
  readonly onRecompile: () => void;
  readonly onToggleAutoCompile: (enabled: boolean) => void;
  readonly onZoomChange: (nextZoom: number) => void;
  readonly onPrintPreview: () => void;
}

export function PaperPreviewPane({
  compiled,
  autoCompile,
  previewZoom,
  hasUncompiledEdits,
  onRecompile,
  onToggleAutoCompile,
  onZoomChange,
  onPrintPreview,
}: PaperPreviewPaneProps) {
  const handlePreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
    if (!anchor) return;
    e.preventDefault();
    const targetId = anchor.getAttribute('href')?.slice(1);
    if (!targetId) return;
    const targetEl = e.currentTarget.querySelector(`#${CSS.escape(targetId)}`);
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const paperModeClass = compiled.isBeamer
    ? 'tex-paper-beamer'
    : compiled.isTwoColumn
      ? 'tex-paper-sheet tex-paper-twocol'
      : compiled.isCv
        ? 'tex-paper-sheet tex-paper-cv'
        : 'tex-paper-sheet';

  return (
    <section className="flex-1 min-w-[300px] flex flex-col bg-[var(--ol-preview-canvas)] overflow-hidden">
      {/* Classic Overleaf Recompile & Zoom Toolbar */}
      <div className="no-print flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--ol-border)] bg-[var(--ol-surface)] shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRecompile}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-[#47a141] hover:bg-[#138a07] text-white shadow-xs transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Recompile</span>
            {hasUncompiledEdits && !autoCompile && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-200" />
            )}
          </button>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ol-text-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoCompile}
              onChange={(e) => onToggleAutoCompile(e.target.checked)}
              className="accent-[#47a141] rounded"
            />
            Auto
          </label>
        </div>

        <div className="flex items-center gap-1">
          <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--ol-surface-subtle)] text-[var(--ol-text-soft)] mr-1">
            {compiled.documentClass}
            {compiled.isTwoColumn ? ' · 2-col' : ''}
          </span>

          <button
            type="button"
            onClick={() => onZoomChange(Math.max(70, previewZoom - 10))}
            className="ol-tool-btn"
            title="Zoom out"
            aria-label="Zoom out preview"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono w-10 text-center text-[var(--ol-text-muted)]">
            {previewZoom}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(150, previewZoom + 10))}
            className="ol-tool-btn"
            title="Zoom in"
            aria-label="Zoom in preview"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-[var(--ol-border)] mx-1" />

          <button
            type="button"
            onClick={onPrintPreview}
            className="ol-tool-btn"
            title="Print-to-PDF Preview"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PDF</span>
          </button>
        </div>
      </div>

      {/* Live Typeset Paper Viewport */}
      <div
        data-testid="ol-preview-pane"
        onClick={handlePreviewClick}
        className="flex-1 overflow-auto p-4 md:p-6 flex justify-center items-start print-only-target"
      >
        <article
          className={paperModeClass}
          style={{
            fontSize: `${(previewZoom / 100) * 14}px`,
          }}
        >
          <div
            className="tex-document-body"
            dangerouslySetInnerHTML={{ __html: compiled.bodyHtml }}
          />
          {compiled.bibliographyHtml && (
            <div
              className="tex-document-bib"
              dangerouslySetInnerHTML={{ __html: compiled.bibliographyHtml }}
            />
          )}
        </article>
      </div>
    </section>
  );
}
