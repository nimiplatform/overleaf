> **Independent Nimi adaptation** of [overleaf/overleaf](https://github.com/overleaf/overleaf)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# Overleaf (Nimi Local-First Edition)

Local-first academic LaTeX IDE adapted from AGPL-3.0 [Overleaf](https://www.overleaf.com) (upstream [overleaf/overleaf](https://github.com/overleaf/overleaf), baseline commit `e039ad2`) for Nimi v2 (`managed-web` + `web`).

## Architecture

- **Client-Side LaTeX Parser, Linter & Typeset Engine (`src/core/latex.ts`, `src/core/math.ts`, `src/core/bibtex.ts`)**: Deterministic parser and instant paper renderer for `\documentclass`, `\title`/`\author`/`\date`/`\maketitle`, `abstract`, auto-numbered sections, `theorem`/`lemma`/`proof`, `tabular`, `itemize`/`enumerate`, Beamer `frame` slides, inline/display LaTeX mathematics, `\label`/`\ref` cross-references, `\cite` BibTeX resolution, and real-time diagnostics.
- **Multi-File Academic Projects & Portability (`src/core/templates.ts`, `src/core/storage.ts`, `src/core/portability.ts`)**: IEEE Double-Column Paper, ArXiv Preprint, Beamer Slide Deck, and Academic CV templates persisted in `localStorage` with `.tex`, `.bib`, `.cls`, and Project JSON export/import and Print-to-PDF preview.
- **Nimi v2 Non-Intrusive Integration (`src/nimi/`)**:
  - Sibling `<nimi-shell app-id="io.github.nimiplatform.overleaf"></nimi-shell>` mounted next to `#root`.
  - On-demand `latex_copilot` text slot (`src/nimi/copilot.ts`) with `<nimi-model-pill slot-id="latex_copilot">` mounted strictly inside the AI LaTeX & Equation Assistant drawer.
  - Cross-app provider `io.github.nimiplatform.overleaf.documents.v1` (`src/nimi/documents-provider.ts`) exposing `documents.list` and `documents.export_tex`.

## Development

```bash
pnpm install
pnpm exec nimi-app sync
pnpm run dev:web
pnpm exec tsc --noEmit
pnpm test
pnpm run build
pnpm run build:web
pnpm exec nimi-app check --json
pnpm exec nimi-app pack --target desktop-universal --json
```

## License

Licensed under the GNU Affero General Public License v3.0 or later ([LICENSE](./LICENSE)). Copyright (c) Overleaf contributors; Nimi adaptation contributors.
