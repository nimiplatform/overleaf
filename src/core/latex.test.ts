import { describe, expect, it } from 'vitest';
import { mergeBibEntryIntoSource, parseBibTex } from './bibtex';
import {
  compileLatexDocument,
  countLatexWords,
  insertLatexSnippetIntoDocument,
  lintLatexDocument,
} from './latex';
import { renderLatexMath } from './math';
import { exportProjectToJson, importProjectFromJson } from './portability';
import { createProjectFromTemplate } from './templates';
import type { ProjectFile } from './types';

function makeTexFile(content: string, name = 'main.tex'): ProjectFile {
  return {
    id: 'f_tex',
    name,
    kind: 'tex',
    content,
    updatedAt: '2026-12-18T00:00:00.000Z',
  };
}

function makeBibFile(content: string, name = 'references.bib'): ProjectFile {
  return {
    id: 'f_bib',
    name,
    kind: 'bib',
    content,
    updatedAt: '2026-12-18T00:00:00.000Z',
  };
}

describe('LaTeX parser, section numbering, math, tables, theorems & citations', () => {
  it('auto-numbers sections, subsections, subsubsections, and preserves starred headings', () => {
    const tex = `\\documentclass{article}
\\title{Test Paper}
\\begin{document}
\\maketitle
\\section{Introduction}\\label{sec:intro}
Hello world.
\\subsection{Motivation}
Details.
\\subsubsection{Scope}
Fine-grained detail.
\\section*{Acknowledgments}
Thanks.
\\section{Conclusion}
See Section~\\ref{sec:intro}.
\\end{document}`;

    const compiled = compileLatexDocument(tex, [makeTexFile(tex)]);
    expect(compiled.sectionCount).toBe(5);
    expect(compiled.topLevelSectionCount).toBe(3);
    expect(compiled.outline.map((o) => `${o.number}:${o.title}`)).toEqual([
      '1:Introduction',
      '1.1:Motivation',
      '1.1.1:Scope',
      ':Acknowledgments',
      '2:Conclusion',
    ]);
    expect(compiled.bodyHtml).toContain('class="tex-sec-num">1.1.1</span>');
    expect(compiled.bodyHtml).toContain('data-ref-key="sec:intro">1</a>');
    expect(compiled.diagnostics).toHaveLength(0);
  });

  it('renders inline/display math with fractions, roots, Greek letters, sums, integrals, and matrices', () => {
    const fracHtml = renderLatexMath('\\frac{\\alpha + \\sqrt{x}}{\\beta^2}', false);
    expect(fracHtml).toContain('tex-frac');
    expect(fracHtml).toContain('α');
    expect(fracHtml).toContain('β');
    expect(fracHtml).toContain('tex-sqrt');

    const bigOpHtml = renderLatexMath('\\sum_{i=1}^{n} \\int_{0}^{\\infty} e^{-x}\\,dx', true);
    expect(bigOpHtml).toContain('∑');
    expect(bigOpHtml).toContain('∫');
    expect(bigOpHtml).toContain('∞');
    expect(bigOpHtml).toContain('tex-bigop-display');

    const matrixHtml = renderLatexMath('\\begin{bmatrix} 1 & 0 \\\\ 0 & \\lambda \\end{bmatrix}', true);
    expect(matrixHtml).toContain('tex-matrix');
    expect(matrixHtml).toContain('λ');
    expect(matrixHtml).toContain('[');
    expect(matrixHtml).toContain(']');
  });

  it('renders theorem, lemma, proof environments, numbered equations, align, lists, and tabular tables', () => {
    const tex = `\\documentclass{article}
\\begin{document}
\\section{Formal Results}
\\begin{theorem}[Convergence]\\label{thm:conv}
Every replica reaches $s^* \\in \\mathbb{S}$.
\\end{theorem}
\\begin{lemma}\\label{lem:mono}
Joins are monotonic.
\\end{lemma}
\\begin{proof}
Immediate from idempotence.
\\end{proof}
\\begin{equation}\\label{eq:one}
E = mc^2
\\end{equation}
\\begin{align}\\label{eq:two}
a &= b + c \\\\
d &= \\frac{a}{2}
\\end{align}
By Theorem~\\ref{thm:conv}, Lemma~\\ref{lem:mono}, and Eq.~\\eqref{eq:one}:
\\begin{itemize}
  \\item \\textbf{Bold} and \\textit{italic} and \\texttt{code}
\\end{itemize}
\\begin{table}
\\caption{Comparison Table}\\label{tab:cmp}
\\begin{tabular}{l c r}
\\toprule
\\textbf{System} & \\textbf{Safe} & \\textbf{Latency} \\\\
\\midrule
Baseline & Yes & 12 ms \\\\
Ours & Yes & 1 ms \\\\
\\bottomrule
\\end{tabular}
\\end{table}
See Table~\\ref{tab:cmp}.
\\end{document}`;

    const compiled = compileLatexDocument(tex, [makeTexFile(tex)]);
    expect(compiled.diagnostics).toHaveLength(0);
    expect(compiled.equationCount).toBe(2);
    expect(compiled.bodyHtml).toContain('Theorem 1 (Convergence).');
    expect(compiled.bodyHtml).toContain('Lemma 1.');
    expect(compiled.bodyHtml).toContain('tex-qed');
    expect(compiled.bodyHtml).toContain('tex-equation-num">(1)</span>');
    expect(compiled.bodyHtml).toContain('tex-align-table');
    expect(compiled.bodyHtml).toContain('data-ref-key="thm:conv">1</a>');
    expect(compiled.bodyHtml).toContain('data-ref-key="eq:one">(1)</a>');
    expect(compiled.bodyHtml).toContain('data-ref-key="tab:cmp">1</a>');
    expect(compiled.bodyHtml).toContain('<strong>Bold</strong>');
    expect(compiled.bodyHtml).toContain('<em>italic</em>');
    expect(compiled.bodyHtml).toContain('<code class="tex-inline-code">code</code>');
    expect(compiled.bodyHtml).toContain('Comparison Table');
    expect(compiled.bodyHtml).toContain('Baseline');
  });

  it('links \\cite{key} citations automatically against references.bib and deduplicates merged BibTeX', () => {
    const bib = `@article{lamport1998,
  author  = {Leslie Lamport},
  title   = {The Part-Time Parliament},
  journal = {ACM TOCS},
  year    = {1998}
}
@inproceedings{shapiro2011,
  author    = {Marc Shapiro and Nuno Preguica},
  title     = {Conflict-Free Replicated Data Types},
  booktitle = {SSS},
  year      = {2011}
}`;
    const tex = `\\documentclass{article}
\\begin{document}
Consensus \\cite{lamport1998} and CRDTs \\cite{shapiro2011,lamport1998}.
\\end{document}`;

    const compiled = compileLatexDocument(tex, [makeTexFile(tex), makeBibFile(bib)]);
    expect(compiled.citationCount).toBe(2);
    expect(compiled.citedKeys).toEqual(['lamport1998', 'shapiro2011']);
    expect(compiled.bodyHtml).toContain('data-cite-key="lamport1998"');
    expect(compiled.bodyHtml).toContain('data-cite-key="shapiro2011"');
    expect(compiled.bibliographyHtml).toContain('The Part-Time Parliament');
    expect(compiled.bibliographyHtml).toContain('Conflict-Free Replicated Data Types');
    expect(compiled.diagnostics).toHaveLength(0);

    // Deduplication check
    const dupMerge = mergeBibEntryIntoSource(bib, `@article{lamport1998, title={Dup}, year={1998}}`);
    expect(dupMerge.addedKey).toBeNull();
    const newMerge = mergeBibEntryIntoSource(
      bib,
      `@inproceedings{ongaro2014, author={Diego Ongaro}, title={Raft}, year={2014}}`,
    );
    expect(newMerge.addedKey).toBe('ongaro2014');
    expect(parseBibTex(newMerge.updated)).toHaveLength(3);
  });

  it('detects unbalanced braces, unclosed environments, unclosed math, and undefined \\cite/\\ref diagnostics', () => {
    const brokenTex = `\\documentclass{article}
\\begin{document}
\\section{Broken {Section}
\\begin{theorem}
Unclosed math $x + y
See Section~\\ref{sec:missing} and \\cite{unknown2099}.
\\end{document}`;

    const diags = lintLatexDocument(brokenTex, []);
    const codes = diags.map((d) => d.code);
    expect(codes).toContain('UNBALANCED_BRACE_OPEN');
    expect(codes).toContain('UNCLOSED_ENVIRONMENT');
    expect(codes).toContain('UNCLOSED_MATH');
    expect(codes).toContain('UNDEFINED_REFERENCE');
    expect(codes).toContain('UNDEFINED_CITATION');
  });

  it('compiles all 4 built-in academic templates with zero errors and zero warnings', () => {
    for (const tpl of ['ieee', 'arxiv', 'beamer', 'cv'] as const) {
      const project = createProjectFromTemplate(tpl);
      const mainFile = project.files.find((f) => f.id === project.mainFileId)!;
      const compiled = compileLatexDocument(mainFile.content, project.files);
      expect(compiled.diagnostics, `Template ${tpl} had diagnostics`).toEqual([]);
      expect(compiled.wordCount).toBeGreaterThan(30);
    }
  });

  it('inserts LaTeX snippets cleanly before \\end{document} and counts manuscript words', () => {
    const base = `\\documentclass{article}\n\\begin{document}\n\\section{Intro}\nHello world.\n\\end{document}\n`;
    const inserted = insertLatexSnippetIntoDocument(base, '\\section{CRDT}\nStrong consistency.');
    expect(inserted.indexOf('\\section{CRDT}')).toBeLessThan(inserted.indexOf('\\end{document}'));
    expect(countLatexWords(inserted)).toBeGreaterThan(countLatexWords(base));
  });

  it('round-trips Project JSON export and import cleanly and rejects malformed JSON', () => {
    const original = createProjectFromTemplate('ieee', 'Distributed Systems Paper');
    const json = exportProjectToJson(original);
    const imported = importProjectFromJson(json);

    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.project.name).toBe('Distributed Systems Paper');
      expect(imported.project.files.map((f) => f.name)).toEqual(
        original.files.map((f) => f.name),
      );
      expect(imported.project.files[0].content).toBe(original.files[0].content);
    }

    const bad = importProjectFromJson('{ not valid json');
    expect(bad.ok).toBe(false);
  });
});
