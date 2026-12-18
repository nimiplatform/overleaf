import type { LatexProject, OverleafWorkspaceState, ProjectFile, TemplateKind } from './types';

export interface AcademicTemplateMeta {
  readonly id: TemplateKind;
  readonly label: string;
  readonly subtitle: string;
  readonly badge: string;
}

export const ACADEMIC_TEMPLATES: readonly AcademicTemplateMeta[] = [
  {
    id: 'ieee',
    label: 'IEEE Double-Column Paper',
    subtitle: 'IEEEtran two-column conference manuscript with theorems, equations, tables, and BibTeX.',
    badge: 'IEEEtran',
  },
  {
    id: 'arxiv',
    label: 'ArXiv Preprint',
    subtitle: 'Single-column research preprint with lemmas, scaling laws, and citations.',
    badge: 'ArXiv',
  },
  {
    id: 'beamer',
    label: 'Beamer Slide Deck',
    subtitle: '16:9 academic presentation frames with equations, blocks, and slide numbers.',
    badge: 'Beamer',
  },
  {
    id: 'cv',
    label: 'Academic CV',
    subtitle: 'Clean serif curriculum vitae for faculty, postdoc, and PhD applications.',
    badge: 'CV',
  },
];

const IEEE_MAIN_TEX = `\\documentclass[conference,twocolumn]{IEEEtran}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{booktabs}

\\title{Deterministic Local-First Consensus with Bounded-Latency Causal Views}
\\author{Elena Vance \\and Marcus Chen \\and Priya Nair}
\\date{December 2026}

\\begin{document}

\\maketitle

\\begin{abstract}
Local-first collaborative applications require immediate offline responsiveness while preserving strong convergence guarantees across intermittently connected replicas. We present \\textbf{CausalView}, a hybrid state-based replication protocol that combines compact version vectors with bounded-latency delta compression. Across geo-distributed microbenchmarks, CausalView reduces synchronization metadata overhead by $64\\%$ compared to baseline state-based CRDTs while maintaining zero-coordination local writes.
\\end{abstract}

\\section{Introduction}
\\label{sec:intro}

Modern research and authoring environments increasingly operate across laptops, tablets, and edge workstations that disconnect frequently \\cite{kleppmann2019}. Classical consensus protocols such as Paxos \\cite{lamport1998} and Raft \\cite{ongaro2014} guarantee linearizability, yet stall local mutations whenever a quorum is unreachable.

Conflict-free Replicated Data Types (CRDTs) \\cite{shapiro2011} address availability by structuring replica state as a join-semilattice. In Section~\\ref{sec:model}, we formalize our causal join operator and prove convergence in Theorem~\\ref{thm:convergence}.

\\section{System Model and Protocol}
\\label{sec:model}

Let $\\mathcal{R} = \\{r_1, r_2, \\dots, r_n\\}$ denote the set of replicas participating in a workspace. Each replica maintains a state $s_i \\in \\mathbb{S}$ paired with a logical clock vector $v_i \\in \\mathbb{N}^n$.

\\subsection{Delta-State Join Semilattice}
\\label{sec:join}

Replica synchronization merges incoming deltas through a commutative, associative, and idempotent join operator $\\sqcup$. The amortized synchronization cost over $m$ concurrent edits is bounded by Equation~\\ref{eq:overhead}:

\\begin{equation}
\\label{eq:overhead}
C_{\\text{sync}}(m, n) = \\frac{1}{m} \\sum_{k=1}^{m} \\left( \\alpha \\log_2 n + \\beta \\cdot |\\Delta_k| \\right)
\\end{equation}

where $\\alpha$ captures causal header encoding and $|\\Delta_k|$ denotes the compressed byte length of the $k$-th delta mutation.

\\begin{theorem}[Strong Eventual Convergence]
\\label{thm:convergence}
If every replica $r_i \\in \\mathcal{R}$ delivers the same finite multiset of delta mutations $D$ in any causal order, then all replicas converge to the identical lattice state $s^* = \\bigsqcup_{\\delta \\in D} \\delta$.
\\end{theorem}

\\begin{proof}
Because $(\\mathbb{S}, \\sqcup)$ forms a bounded join-semilattice, the binary operator $\\sqcup$ is commutative ($a \\sqcup b = b \\sqcup a$), associative, and idempotent ($a \\sqcup a = a$). By structural induction on $|D|$, duplicate deliveries or reordered message batches leave the least upper bound $s^*$ invariant.
\\end{proof}

\\subsection{Protocol Guarantees}
\\label{sec:guarantees}

CausalView enforces three operational invariants for interactive document editing:
\\begin{itemize}
  \\item \\textbf{Zero-Latency Local Writes}: Mutations commit directly to local storage in $\\mathcal{O}(1)$ without remote round trips.
  \\item \\textbf{Compact Causal Deltas}: Anti-entropy exchanges only unseen operations determined by version-vector dominance.
  \\item \\textbf{Deterministic Tie-Breaking}: Concurrent inserts at identical positions order by replica identifier.
\\end{itemize}

\\section{Evaluation}
\\label{sec:eval}

Table~\\ref{tab:bench} summarizes p99 local commit latency and median synchronization payload across three replication strategies measured over $10{,}000$ synthetic editing operations.

\\begin{table}[t]
\\centering
\\caption{Replication Latency and Payload Comparison ($n = 8$ Replicas)}
\\label{tab:bench}
\\begin{tabular}{l r r c}
\\toprule
\\textbf{Protocol} & \\textbf{Local p99 (ms)} & \\textbf{Sync KB} & \\textbf{Offline Safe} \\\\
\\midrule
Raft Quorum \\cite{ongaro2014} & 84.2 & 11.4 & No \\\\
Full-State CRDT \\cite{shapiro2011} & 1.3 & 42.8 & Yes \\\\
\\textbf{CausalView (Ours)} & \\textbf{0.9} & \\textbf{15.2} & \\textbf{Yes} \\\\
\\bottomrule
\\end{tabular}
\\end{table}

\\section{Conclusion}
\\label{sec:conclusion}

CausalView demonstrates that sub-millisecond local authoring and compact wide-area convergence are simultaneously achievable without sacrificing formal lattice safety.

\\bibliographystyle{IEEEtran}
\\bibliography{references}

\\end{document}
`;

const IEEE_BIB = `@article{lamport1998,
  author  = {Leslie Lamport},
  title   = {The Part-Time Parliament},
  journal = {ACM Transactions on Computer Systems},
  volume  = {16},
  pages   = {133--169},
  year    = {1998},
  doi     = {10.1145/279227.279229}
}

@inproceedings{ongaro2014,
  author    = {Diego Ongaro and John Ousterhout},
  title     = {In Search of an Understandable Consensus Algorithm},
  booktitle = {Proceedings of the USENIX Annual Technical Conference (ATC)},
  pages     = {305--319},
  year      = {2014}
}

@inproceedings{shapiro2011,
  author    = {Marc Shapiro and Nuno Pregui{\\c{c}}a and Carlos Baquero and Marek Zawirski},
  title     = {Conflict-Free Replicated Data Types},
  booktitle = {Stabilization, Safety, and Security of Distributed Systems (SSS)},
  pages     = {386--400},
  year      = {2011},
  doi       = {10.1007/978-3-642-24550-3_29}
}

@inproceedings{kleppmann2019,
  author    = {Martin Kleppmann and Adam Wiggins and Peter van Hardenberg and Mark McGranaghan},
  title     = {Local-First Software: You Own Your Data, in spite of the Cloud},
  booktitle = {ACM SIGPLAN International Symposium on New Ideas, New Paradigms, and Reflections on Programming and Software (Onward!)},
  pages     = {154--178},
  year      = {2019}
}
`;

const IEEE_CLS = `% ieeeconf.cls — Local-first style descriptor for Overleaf preview
% Document class: IEEEtran / two-column conference typography
\\ProvidesClass{IEEEtran}[2026/01/01 Local-First IEEE Conference Layout]
% Margin spec: 0.75in top, 1.0in bottom, 0.625in left/right, 0.25in column sep
`;

const ARXIV_MAIN_TEX = `\\documentclass[11pt]{article}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{booktabs}

\\title{Block-Sparse Attention Kernels for Long-Context Scientific Reasoning}
\\author{Sora Takahashi \\and David K. Miller}
\\date{arXiv:2612.04821v1 [cs.LG]}

\\begin{document}

\\maketitle

\\begin{abstract}
Long-context scientific document synthesis stresses quadratic self-attention memory when sequences exceed $128\\text{k}$ tokens. We introduce \\textbf{HyperBlock}, an adaptive block-sparse kernel that routes attention heads across hierarchical citation neighborhoods while preserving exact dense scoring on local sliding windows.
\\end{abstract}

\\section{Preliminaries}
\\label{sec:prelim}

Standard scaled dot-product attention \\cite{vaswani2017} maps query, key, and value matrices $Q, K, V \\in \\mathbb{R}^{L \\times d}$ via:

\\begin{equation}
\\label{eq:attn}
\\operatorname{Attention}(Q, K, V) = \\operatorname{softmax}\\left(\\frac{Q K^\\top}{\\sqrt{d_k}}\\right) V
\\end{equation}

For sequence length $L$, evaluating Equation~\\eqref{eq:attn} densely requires $\\mathcal{O}(L^2 d)$ floating-point operations and $\\mathcal{O}(L^2)$ activation memory \\cite{dao2022}.

\\section{Hierarchical Block-Sparse Routing}
\\label{sec:routing}

We partition the sequence into $B = L / b$ contiguous blocks and select the top-$k$ semantic centroids per query block using an inner-product router.

\\begin{lemma}[Sub-Quadratic Complexity Bound]
\\label{lem:complexity}
For block size $b = \\sqrt{L}$ and top-$k$ centroid selection with $k = \\mathcal{O}(\\log L)$, the total attention FLOPs scale as $\\mathcal{O}(L^{3/2} d + L d \\log L)$.
\\end{lemma}

\\begin{proof}
Computing block centroids takes $\\mathcal{O}(L d)$ time. Each of the $B = \\sqrt{L}$ query blocks attends to $k$ remote blocks plus its local window of size $w$, yielding $B \\cdot (k + w) \\cdot b^2 d / b = \\mathcal{O}(L^{3/2} d)$ operations.
\\end{proof}

\\begin{align}
\\label{eq:loss}
\\mathcal{L}_{\\text{total}} &= \\mathcal{L}_{\\text{LM}} + \\lambda \\sum_{h=1}^{H} D_{\\mathrm{KL}}\\left(p_h \\parallel \\hat{p}_h\\right) \\\\
\\hat{p}_h(j \\mid i) &= \\frac{\\exp(q_i^\\top k_j / \\sqrt{d_k})}{\\sum_{u \\in \\mathcal{N}(i)} \\exp(q_i^\\top k_u / \\sqrt{d_k})}
\\end{align}

\\section{Empirical Scaling Results}
\\label{sec:results}

Table~\\ref{tab:scaling} compares throughput and perplexity on a $64\\text{k}$-token scientific paper benchmark.

\\begin{table}[h]
\\centering
\\caption{Throughput and Perplexity at $L = 65{,}536$ Tokens}
\\label{tab:scaling}
\\begin{tabular}{l c c r}
\\toprule
\\textbf{Attention Kernel} & \\textbf{Memory (GB)} & \\textbf{PPL ($\\downarrow$)} & \\textbf{Speedup} \\\\
\\midrule
Dense FlashAttention \\cite{dao2022} & 41.6 & 6.42 & $1.0\\times$ \\\\
Sliding Window ($w=4096$) & 14.8 & 7.19 & $2.7\\times$ \\\\
\\textbf{HyperBlock ($k=8$)} & \\textbf{16.2} & \\textbf{6.45} & $\\mathbf{2.4\\times}$ \\\\
\\bottomrule
\\end{tabular}
\\end{table}

\\bibliographystyle{plain}
\\bibliography{references}

\\end{document}
`;

const ARXIV_BIB = `@inproceedings{vaswani2017,
  author    = {Ashish Vaswani and Noam Shazeer and Niki Parmar and Jakob Uszkoreit and Llion Jones and Aidan N. Gomez and Lukasz Kaiser and Illia Polosukhin},
  title     = {Attention Is All You Need},
  booktitle = {Advances in Neural Information Processing Systems (NeurIPS)},
  pages     = {5998--6008},
  year      = {2017}
}

@inproceedings{dao2022,
  author    = {Tri Dao and Daniel Y. Fu and Stefano Ermon and Atri Rudra and Christopher R{\\'e}},
  title     = {FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness},
  booktitle = {Advances in Neural Information Processing Systems (NeurIPS)},
  year      = {2022}
}
`;

const ARXIV_CLS = `% arxiv.cls — Clean single-column preprint styling descriptor
\\ProvidesClass{arxiv}[2026/01/01 ArXiv Preprint Layout]
`;

const BEAMER_SLIDES_TEX = `\\documentclass[aspectratio=169]{beamer}
\\usepackage{amsmath,amssymb}

\\title{Strong Eventual Consistency in Local-First Systems}
\\author{Dr. Elena Vance}
\\institute{Distributed Systems Seminar · Winter 2026}
\\date{December 2026}

\\begin{document}

\\begin{frame}
  \\titlepage
\\end{frame}

\\begin{frame}{Motivation: Why Local-First?}
  \\framesubtitle{Bridging offline responsiveness and multi-device convergence}
  \\begin{itemize}
    \\item \\textbf{Instant Interaction}: Every keystroke commits to local storage without waiting on cloud round trips \\cite{kleppmann2019}.
    \\item \\textbf{Offline Autonomy}: Replicas keep working on flights, trains, and partitioned lab networks.
    \\item \\textbf{Mathematical Convergence}: State-based CRDTs guarantee deterministic merges when replicas reconnect \\cite{shapiro2011}.
  \\end{itemize}
\\end{frame}

\\begin{frame}{Join-Semilattice Formalism}
  \\begin{block}{Lattice Axioms}
    For any replica states $x, y, z \\in \\mathbb{S}$, the merge operator $\\sqcup$ satisfies:
    \\[
      x \\sqcup y = y \\sqcup x, \\quad (x \\sqcup y) \\sqcup z = x \\sqcup (y \\sqcup z), \\quad x \\sqcup x = x
    \\]
  \\end{block}
  \\begin{theorem}[Convergence]
    Any two replicas that have received the same set of updates occupy the exact same state $s^*$.
  \\end{theorem}
\\end{frame}

\\begin{frame}{Takeaways & Benchmark Summary}
  \\begin{enumerate}
    \\item Delta-state encoding cuts network bandwidth by more than $60\\%$.
    \\item Client-side causal clocks avoid central timestamp servers.
    \\item Open problem: compact garbage collection of tombstones under dynamic membership.
  \\end{enumerate}
\\end{frame}

\\end{document}
`;

const BEAMER_CLS = `% beamertheme-nimi.cls — 16:9 Academic Green Beamer Slide Theme
\\ProvidesClass{beamer}[2026/01/01 Overleaf Beamer Presentation Theme]
`;

const CV_MAIN_TEX = `\\documentclass[11pt]{academic-cv}
\\usepackage{hyperref}

\\title{Dr. Elena Vance}
\\author{Associate Professor of Computer Science \\and Distributed Systems Lab \\and \\texttt{evance@example.edu}}
\\date{Curriculum Vitae · Updated December 2026}

\\begin{document}

\\maketitle

\\section{Research Interests}
Local-first software architectures, conflict-free replicated data types (CRDTs), formal verification of distributed consensus protocols, and deterministic scientific authoring systems.

\\section{Education}
\\begin{itemize}
  \\item \\textbf{Ph.D. in Computer Science}, ETH Z\\\"urich (2016--2020). Thesis: \\emph{Formal Bounds on Causal Replication in Disconnected Networks}.
  \\item \\textbf{M.S. in Computer Science}, University of Cambridge (2014--2016). Distinction.
  \\item \\textbf{B.S. in Mathematics & Computer Science}, University of Toronto (2010--2014).
\\end{itemize}

\\section{Academic Appointments}
\\begin{tabular}{l l r}
\\toprule
\\textbf{Role} & \\textbf{Institution} & \\textbf{Period} \\\\
\\midrule
Associate Professor & Institute for Distributed Computing & 2024--Present \\\\
Assistant Professor & Institute for Distributed Computing & 2020--2024 \\\\
Visiting Researcher & Systems Group, Cambridge & Summer 2023 \\\\
\\bottomrule
\\end{tabular}

\\section{Selected Publications}
\\begin{enumerate}
  \\item E. Vance, M. Chen, and P. Nair. \\emph{Deterministic Local-First Consensus with Bounded-Latency Causal Views}, building on \\cite{shapiro2011} and \\cite{kleppmann2019}.
  \\item E. Vance and D. K. Miller. \\emph{Sub-Quadratic Verification of Causal History Graphs}, Symposium on Operating Systems Principles (SOSP), 2024.
\\end{enumerate}

\\section{Honors \\& Grants}
\\begin{itemize}
  \\item \\textbf{ERC Starting Grant} (2024): \\emph{Resilient Local-First Scientific Infrastructure}.
  \\item \\textbf{Best Paper Award}, EuroSys 2023.
\\end{itemize}

\\bibliographystyle{plain}
\\bibliography{publications}

\\end{document}
`;

const CV_CLS = `% academic-cv.cls — Clean serif curriculum vitae class
\\ProvidesClass{academic-cv}[2026/01/01 Academic CV Class]
`;

const BLANK_TEX = `\\documentclass[11pt]{article}
\\usepackage{amsmath,amssymb}

\\title{Untitled Manuscript}
\\author{Author Name}
\\date{\\today}

\\begin{document}

\\maketitle

\\section{Introduction}
\\label{sec:intro}

Start writing your LaTeX manuscript here. Inline math like $E = mc^2$ and display equations compile instantly.

\\begin{equation}
\\label{eq:sample}
\\int_{0}^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
\\end{equation}

\\end{document}
`;

function makeFile(
  id: string,
  name: string,
  kind: ProjectFile['kind'],
  content: string,
  nowIso: string,
): ProjectFile {
  return { id, name, kind, content, updatedAt: nowIso };
}

export function createProjectFromTemplate(
  template: TemplateKind,
  customName?: string,
  now: Date = new Date(),
): LatexProject {
  const nowIso = now.toISOString();
  const suffix = Math.random().toString(36).slice(2, 7);
  const projectId = `proj_${template}_${now.getTime()}_${suffix}`;

  if (template === 'ieee') {
    const mainId = `${projectId}_main`;
    return {
      id: projectId,
      name: customName?.trim() || 'IEEE Double-Column Paper',
      template,
      mainFileId: mainId,
      files: [
        makeFile(mainId, 'main.tex', 'tex', IEEE_MAIN_TEX, nowIso),
        makeFile(`${projectId}_bib`, 'references.bib', 'bib', IEEE_BIB, nowIso),
        makeFile(`${projectId}_cls`, 'ieeeconf.cls', 'cls', IEEE_CLS, nowIso),
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  if (template === 'arxiv') {
    const mainId = `${projectId}_main`;
    return {
      id: projectId,
      name: customName?.trim() || 'ArXiv Preprint',
      template,
      mainFileId: mainId,
      files: [
        makeFile(mainId, 'main.tex', 'tex', ARXIV_MAIN_TEX, nowIso),
        makeFile(`${projectId}_bib`, 'references.bib', 'bib', ARXIV_BIB, nowIso),
        makeFile(`${projectId}_cls`, 'arxiv.cls', 'cls', ARXIV_CLS, nowIso),
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  if (template === 'beamer') {
    const mainId = `${projectId}_slides`;
    return {
      id: projectId,
      name: customName?.trim() || 'Beamer Slide Deck',
      template,
      mainFileId: mainId,
      files: [
        makeFile(mainId, 'slides.tex', 'tex', BEAMER_SLIDES_TEX, nowIso),
        makeFile(`${projectId}_bib`, 'references.bib', 'bib', IEEE_BIB, nowIso),
        makeFile(`${projectId}_cls`, 'beamertheme-nimi.cls', 'cls', BEAMER_CLS, nowIso),
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  if (template === 'cv') {
    const mainId = `${projectId}_cv`;
    return {
      id: projectId,
      name: customName?.trim() || 'Academic CV',
      template,
      mainFileId: mainId,
      files: [
        makeFile(mainId, 'cv.tex', 'tex', CV_MAIN_TEX, nowIso),
        makeFile(`${projectId}_bib`, 'publications.bib', 'bib', IEEE_BIB, nowIso),
        makeFile(`${projectId}_cls`, 'academic-cv.cls', 'cls', CV_CLS, nowIso),
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const mainId = `${projectId}_main`;
  return {
    id: projectId,
    name: customName?.trim() || 'Blank LaTeX Project',
    template: 'blank',
    mainFileId: mainId,
    files: [
      makeFile(mainId, 'main.tex', 'tex', BLANK_TEX, nowIso),
      makeFile(`${projectId}_bib`, 'references.bib', 'bib', '', nowIso),
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createDefaultWorkspaceState(now: Date = new Date()): OverleafWorkspaceState {
  const ieee = createProjectFromTemplate('ieee', 'IEEE Double-Column Paper', now);
  const arxiv = createProjectFromTemplate('arxiv', 'ArXiv Preprint', now);
  const beamer = createProjectFromTemplate('beamer', 'Beamer Slide Deck', now);
  const cv = createProjectFromTemplate('cv', 'Academic CV', now);

  return {
    version: 1,
    activeProjectId: ieee.id,
    activeFileId: ieee.mainFileId,
    theme: 'auto',
    autoCompile: true,
    previewZoom: 100,
    projects: [ieee, arxiv, beamer, cv],
  };
}
