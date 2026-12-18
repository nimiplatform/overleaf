export type ProjectFileKind = 'tex' | 'bib' | 'cls';

export interface ProjectFile {
  readonly id: string;
  readonly name: string;
  readonly kind: ProjectFileKind;
  readonly content: string;
  readonly updatedAt: string;
}

export type TemplateKind = 'ieee' | 'arxiv' | 'beamer' | 'cv' | 'blank';

export interface LatexProject {
  readonly id: string;
  readonly name: string;
  readonly template: TemplateKind;
  readonly mainFileId: string;
  readonly files: readonly ProjectFile[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type ThemePreference = 'auto' | 'light' | 'dark';

export interface OverleafWorkspaceState {
  readonly version: 1;
  readonly activeProjectId: string;
  readonly activeFileId: string;
  readonly theme: ThemePreference;
  readonly autoCompile: boolean;
  readonly previewZoom: number;
  readonly projects: readonly LatexProject[];
}

export interface BibEntry {
  readonly key: string;
  readonly type: string;
  readonly title: string;
  readonly author: string;
  readonly year: string;
  readonly venue: string;
  readonly volume: string;
  readonly pages: string;
  readonly doi: string;
  readonly url: string;
  readonly raw: string;
}

export type DiagnosticSeverity = 'error' | 'warning';

export interface LatexDiagnostic {
  readonly id: string;
  readonly severity: DiagnosticSeverity;
  readonly code:
    | 'UNBALANCED_BRACE_OPEN'
    | 'UNBALANCED_BRACE_CLOSE'
    | 'UNCLOSED_ENVIRONMENT'
    | 'MISMATCHED_ENVIRONMENT'
    | 'UNEXPECTED_END'
    | 'UNCLOSED_MATH'
    | 'UNCLOSED_DISPLAY_MATH'
    | 'UNDEFINED_CITATION'
    | 'UNDEFINED_REFERENCE'
    | 'DUPLICATE_LABEL';
  readonly line: number;
  readonly message: string;
}

export interface LatexOutlineItem {
  readonly id: string;
  readonly level: 1 | 2 | 3;
  readonly number: string;
  readonly title: string;
  readonly line: number;
}

export interface ResolvedLabel {
  readonly key: string;
  readonly display: string;
  readonly kind: 'section' | 'equation' | 'theorem' | 'table' | 'figure';
  readonly anchorId: string;
}

export interface CompiledLatexDocument {
  readonly title: string;
  readonly authors: string;
  readonly date: string;
  readonly documentClass: string;
  readonly documentClassOptions: readonly string[];
  readonly isTwoColumn: boolean;
  readonly isBeamer: boolean;
  readonly isCv: boolean;
  readonly abstractHtml: string;
  readonly bodyHtml: string;
  readonly bibliographyHtml: string;
  readonly outline: readonly LatexOutlineItem[];
  readonly diagnostics: readonly LatexDiagnostic[];
  readonly sectionCount: number;
  readonly topLevelSectionCount: number;
  readonly wordCount: number;
  readonly equationCount: number;
  readonly citationCount: number;
  readonly labelMap: Readonly<Record<string, ResolvedLabel>>;
  readonly citedKeys: readonly string[];
}
