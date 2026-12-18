# Overleaf

Write, typeset, and proof academic papers, preprints, Beamer presentations, and CVs in a fast, local-first 3-pane LaTeX IDE—ready immediately in your browser with no account wall or TeXLive server required.

## What you can do today

- **Author Multi-File LaTeX Projects Immediately**: Open directly into four pre-loaded academic templates—**IEEE Double-Column Paper**, **ArXiv Preprint**, **Beamer Slide Deck**, and **Academic CV**—or create new projects and manage `.tex`, `.bib`, and `.cls` files from the left Project File Tree and Document Outline.
- **Live Client-Side Typesetting & Mathematical Equations**: Edit LaTeX source on the left and inspect instant typeset paper output on the right, supporting `\title`, `\author`, `\date`, `\maketitle`, `abstract`, auto-numbered `\section`/`\subsection`/`\subsubsection`, `\textbf`/`\textit`/`\texttt`, `itemize`/`enumerate`, `tabular` tables, `theorem`/`lemma`/`proof` environments, inline `$...$` and display `\[...\]`/`equation`/`align` math (fractions, roots, Greek symbols, sums, integrals, matrices, superscripts/subscripts), `\label`/`\ref` cross-references, and `\cite{key}` links automatically resolved against project `.bib` files.
- **Catch Syntax & Reference Errors in Real Time**: Inspect live unbalanced braces, unclosed `\begin{...}` environments, unclosed math delimiters, undefined `\cite{}` keys, and undefined `\ref{}` labels in the collapsible LaTeX Logs & Diagnostics bar and click any diagnostic to jump directly to its line.
- **Insert Math Symbols, Count Words & Export Anywhere**: Use the Quick Math Symbol Palette to insert Greek letters, operators, equations, and matrices, monitor live word and section counts, print directly to PDF via Print-to-PDF Preview, and export or import `.tex`, `.bib`, or full Project JSON archives.
- **Use Nimi AI on Demand (`AI LaTeX & Equation Assistant`)**:
  - **Draft LaTeX Sections, Theorems, Equations & Tables**: Describe a section, proof, equation, or comparison table (or try the built-in CRDT Strong Eventual Consistency sample prompt) to generate structured LaTeX and optional BibTeX, then insert it into your active `.tex` document in one click.
  - **Polish Academic Prose & Fix LaTeX Errors**: Submit the active `.tex` file and current syntax diagnostics to tighten academic phrasing or repair broken LaTeX environments and equations.
- **Expose Documents Across Nimi Apps (`io.github.nimiplatform.overleaf.documents.v1`)**: When enabled in Nimi Home Integrations, authorized local Nimi apps can list your local Overleaf projects (`documents.list`) and export LaTeX and BibTeX source (`documents.export_tex`).

## Setup and sign-in

- No sign-in or Nimi PC connection is required to create projects, edit `.tex`/`.bib`/`.cls` files, render live typeset previews and math, check syntax diagnostics, print to PDF, or import and export files.
- Connecting to Nimi PC is requested only on demand when you invoke the **AI LaTeX & Equation Assistant** (`latex_copilot` text slot). Model selection is managed in Nimi Center, and cross-app integration permissions are managed under Nimi Home Integrations.

## Data and storage

- All projects, `.tex` manuscripts, `.bib` bibliographies, `.cls` style notes, and editor preferences are stored locally in your browser's `localStorage` and remain private on your device.
- This app does not connect to Overleaf cloud servers or send telemetry to external publishers.
- When you use the **AI LaTeX & Equation Assistant**, only the prompt or document excerpt you explicitly submit is sent through your selected Nimi Runtime model.

## Limits and help

- This local-first web adaptation performs fast client-side LaTeX parsing, math typesetting, BibTeX resolution, and browser Print-to-PDF rendering rather than executing full server-side TeXLive/XeLaTeX/TikZ compilers or custom shell-escape macros.
- AI-generated LaTeX sections, proofs, equations, and BibTeX citations are created by your configured Nimi model—verify mathematical derivations, theorem statements, and bibliographic metadata before submission or publication.
- Adapted under the GNU Affero General Public License v3.0 (AGPL-3.0) from [Overleaf](https://www.overleaf.com) ([overleaf/overleaf](https://github.com/overleaf/overleaf)). Report Nimi adaptation issues at [nimiplatform/overleaf](https://github.com/nimiplatform/overleaf/issues).
