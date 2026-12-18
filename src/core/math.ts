function escapeHtml(text: string): string {
  return text
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

const GREEK_AND_SYMBOLS: Record<string, string> = {
  // Lowercase Greek
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ϵ',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  varpi: 'ϖ',
  rho: 'ρ',
  varrho: 'ϱ',
  sigma: 'σ',
  varsigma: 'ς',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'ϕ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',

  // Uppercase Greek
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Upsilon: 'Υ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',

  // Relations & comparisons
  le: '≤',
  leq: '≤',
  leqslant: '≤',
  ge: '≥',
  geq: '≥',
  geqslant: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  simeq: '≃',
  cong: '≅',
  propto: '∝',
  ll: '≪',
  gg: '≫',
  prec: '≺',
  preceq: '⪯',
  succ: '≻',
  succeq: '⪰',
  perp: '⊥',
  parallel: '∥',
  mid: '∣',
  vdash: '⊢',
  models: '⊨',

  // Set & logic operators
  in: '∈',
  notin: '∉',
  ni: '∋',
  subset: '⊂',
  subseteq: '⊆',
  supset: '⊃',
  supseteq: '⊇',
  cup: '∪',
  cap: '∩',
  sqcup: '⊔',
  sqcap: '⊓',
  setminus: '∖',
  emptyset: '∅',
  varnothing: '∅',
  forall: '∀',
  exists: '∃',
  nexists: '∄',
  neg: '¬',
  lnot: '¬',
  land: '∧',
  wedge: '∧',
  lor: '∨',
  vee: '∨',
  top: '⊤',
  bot: '⊥',

  // Arrows
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  gets: '←',
  leftrightarrow: '↔',
  longrightarrow: '⟶',
  longleftarrow: '⟵',
  longleftrightarrow: '⟷',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  Leftrightarrow: '⇔',
  implies: '⟹',
  iff: '⟺',
  mapsto: '↦',
  longmapsto: '⟼',
  hookrightarrow: '↪',
  uparrow: '↑',
  downarrow: '↓',
  nearrow: '↗',
  searrow: '↘',

  // Arithmetic & binary operators
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  circ: '∘',
  bullet: '•',
  star: '⋆',
  ast: '∗',
  oplus: '⊕',
  otimes: '⊗',
  odot: '⊙',
  ominus: '⊖',
  dagger: '†',
  ddagger: '‡',

  // Calculus, geometry & misc
  nabla: '∇',
  partial: '∂',
  infty: '∞',
  ell: 'ℓ',
  hbar: 'ℏ',
  Re: 'ℜ',
  Im: 'ℑ',
  aleph: 'ℵ',
  wp: '℘',
  angle: '∠',
  triangle: '△',
  square: '□',
  Box: '□',
  blacksquare: '■',
  diamond: '◇',
  prime: '′',
  ldots: '…',
  dots: '…',
  cdots: '⋯',
  vdots: '⋮',
  ddots: '⋱',

  // Delimiters
  langle: '⟨',
  rangle: '⟩',
  lfloor: '⌊',
  rfloor: '⌋',
  lceil: '⌈',
  rceil: '⌉',
  vert: '|',
  Vert: '‖',
  backslash: '\\',
};

const BIG_OPERATORS: Record<string, { readonly glyph: string; readonly text?: boolean }> = {
  sum: { glyph: '∑' },
  prod: { glyph: '∏' },
  coprod: { glyph: '∐' },
  int: { glyph: '∫' },
  iint: { glyph: '∬' },
  iiint: { glyph: '∭' },
  oint: { glyph: '∮' },
  bigcup: { glyph: '⋃' },
  bigcap: { glyph: '⋂' },
  bigsqcup: { glyph: '⨆' },
  bigoplus: { glyph: '⨁' },
  bigotimes: { glyph: '⨂' },
  bigvee: { glyph: '⋁' },
  bigwedge: { glyph: '⋀' },
  lim: { glyph: 'lim', text: true },
  limsup: { glyph: 'lim sup', text: true },
  liminf: { glyph: 'lim inf', text: true },
  sup: { glyph: 'sup', text: true },
  inf: { glyph: 'inf', text: true },
  max: { glyph: 'max', text: true },
  min: { glyph: 'min', text: true },
  argmin: { glyph: 'arg min', text: true },
  argmax: { glyph: 'arg max', text: true },
};

const UPRIGHT_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'lg',
  'exp',
  'det',
  'dim',
  'ker',
  'hom',
  'deg',
  'gcd',
  'lcm',
  'Pr',
  'mod',
  'bmod',
  'arg',
  'rank',
  'tr',
  'diag',
  'softmax',
]);

const BLACKBOARD_BOLD: Record<string, string> = {
  A: '𝔸',
  B: '𝔹',
  C: 'ℂ',
  D: '𝔻',
  E: '𝔼',
  F: '𝔽',
  G: '𝔾',
  H: 'ℍ',
  I: '𝕀',
  J: '𝕁',
  K: '𝕂',
  L: '𝕃',
  M: '𝕄',
  N: 'ℕ',
  O: '𝕆',
  P: 'ℙ',
  Q: 'ℚ',
  R: 'ℝ',
  S: '𝕊',
  T: '𝕋',
  U: '𝕌',
  V: '𝕍',
  W: '𝕎',
  X: '𝕏',
  Y: '𝕐',
  Z: 'ℤ',
  '1': '𝟙',
};

const MATRIX_DELIMITERS: Record<string, readonly [string, string]> = {
  pmatrix: ['(', ')'],
  bmatrix: ['[', ']'],
  Bmatrix: ['{', '}'],
  vmatrix: ['|', '|'],
  Vmatrix: ['‖', '‖'],
  matrix: ['', ''],
  smallmatrix: ['', ''],
  cases: ['{', ''],
  dcases: ['{', ''],
};

interface ParserState {
  readonly src: string;
  pos: number;
}

function skipSpaces(st: ParserState): void {
  while (st.pos < st.src.length && /\s/u.test(st.src[st.pos])) {
    st.pos += 1;
  }
}

function readBalancedGroup(st: ParserState, open = '{', close = '}'): string {
  skipSpaces(st);
  if (st.pos >= st.src.length) return '';
  if (st.src[st.pos] !== open) {
    // Read single token (command or single char)
    if (st.src[st.pos] === '\\') {
      const start = st.pos;
      st.pos += 1;
      if (st.pos < st.src.length && /[A-Za-z]/u.test(st.src[st.pos])) {
        while (st.pos < st.src.length && /[A-Za-z]/u.test(st.src[st.pos])) st.pos += 1;
      } else if (st.pos < st.src.length) {
        st.pos += 1;
      }
      return st.src.slice(start, st.pos);
    }
    const ch = st.src[st.pos];
    st.pos += 1;
    return ch;
  }

  let depth = 0;
  const start = st.pos + 1;
  while (st.pos < st.src.length) {
    const ch = st.src[st.pos];
    if (ch === '\\') {
      st.pos += 2;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        const content = st.src.slice(start, st.pos);
        st.pos += 1;
        return content;
      }
    }
    st.pos += 1;
  }
  return st.src.slice(start);
}

function readOptionalBracket(st: ParserState): string | null {
  skipSpaces(st);
  if (st.src[st.pos] !== '[') return null;
  return readBalancedGroup(st, '[', ']');
}

function readCommandName(st: ParserState): string {
  // Assumes st.src[st.pos] === '\\'
  st.pos += 1;
  if (st.pos >= st.src.length) return '';
  if (/[A-Za-z]/u.test(st.src[st.pos])) {
    const start = st.pos;
    while (st.pos < st.src.length && /[A-Za-z]/u.test(st.src[st.pos])) {
      st.pos += 1;
    }
    return st.src.slice(start, st.pos);
  }
  const sym = st.src[st.pos];
  st.pos += 1;
  return sym;
}

function readEnvironmentBody(
  st: ParserState,
  envName: string,
): string {
  const beginTag = `\\begin{${envName}}`;
  const endTag = `\\end{${envName}}`;
  let depth = 1;
  const start = st.pos;

  while (st.pos < st.src.length) {
    if (st.src.startsWith(beginTag, st.pos)) {
      depth += 1;
      st.pos += beginTag.length;
    } else if (st.src.startsWith(endTag, st.pos)) {
      depth -= 1;
      if (depth === 0) {
        const body = st.src.slice(start, st.pos);
        st.pos += endTag.length;
        return body;
      }
      st.pos += endTag.length;
    } else {
      st.pos += 1;
    }
  }
  return st.src.slice(start);
}

function splitTopLevelRows(body: string): string[] {
  const rows: string[] = [];
  let depth = 0;
  let envDepth = 0;
  let current = '';

  for (let i = 0; i < body.length; i += 1) {
    if (body.startsWith('\\begin{', i)) {
      envDepth += 1;
    } else if (body.startsWith('\\end{', i)) {
      envDepth = Math.max(0, envDepth - 1);
    }

    const ch = body[i];
    if (ch === '{' && body[i - 1] !== '\\') depth += 1;
    else if (ch === '}' && body[i - 1] !== '\\') depth = Math.max(0, depth - 1);

    if (depth === 0 && envDepth === 0 && ch === '\\' && body[i + 1] === '\\') {
      rows.push(current.trim());
      current = '';
      i += 1;
      // Optional vertical spacing like \\[4pt]
      if (body[i + 1] === '[') {
        const closeBracket = body.indexOf(']', i + 1);
        if (closeBracket > i) i = closeBracket;
      }
      continue;
    }

    current += ch;
  }

  if (current.trim().length > 0) {
    rows.push(current.trim());
  }
  return rows;
}

function splitTopLevelCells(row: string): string[] {
  const cells: string[] = [];
  let depth = 0;
  let envDepth = 0;
  let current = '';

  for (let i = 0; i < row.length; i += 1) {
    if (row.startsWith('\\begin{', i)) envDepth += 1;
    else if (row.startsWith('\\end{', i)) envDepth = Math.max(0, envDepth - 1);

    const ch = row[i];
    if (ch === '{' && row[i - 1] !== '\\') depth += 1;
    else if (ch === '}' && row[i - 1] !== '\\') depth = Math.max(0, depth - 1);

    if (depth === 0 && envDepth === 0 && ch === '&' && row[i - 1] !== '\\') {
      cells.push(current.trim());
      current = '';
      continue;
    }

    current += ch;
  }

  cells.push(current.trim());
  return cells;
}

function renderMatrixEnvironment(envName: string, body: string): string {
  let cleanBody = body.trim();
  if (envName === 'array') {
    // Strip leading column spec like {cc}
    const specMatch = /^\{[^}]*\}/u.exec(cleanBody);
    if (specMatch) {
      cleanBody = cleanBody.slice(specMatch[0].length).trim();
    }
  }

  const rows = splitTopLevelRows(cleanBody);
  const delims = MATRIX_DELIMITERS[envName] ?? ['', ''];
  const isCases = envName === 'cases' || envName === 'dcases';
  const isAligned = envName === 'aligned' || envName === 'split' || envName === 'gathered';

  const rowHtml = rows
    .map((row) => {
      const cells = splitTopLevelCells(row);
      const cellHtml = cells
        .map((cell, idx) => {
          const alignClass = isCases
            ? 'tex-matrix-cell-left'
            : isAligned
              ? idx % 2 === 0
                ? 'tex-matrix-cell-right'
                : 'tex-matrix-cell-left'
              : 'tex-matrix-cell';
          return `<td class="${alignClass}">${renderMathSequence(cell, false)}</td>`;
        })
        .join('');
      return `<tr>${cellHtml}</tr>`;
    })
    .join('');

  const leftDelim = delims[0]
    ? `<span class="tex-delim tex-delim-left" aria-hidden="true">${escapeHtml(delims[0])}</span>`
    : '';
  const rightDelim = delims[1]
    ? `<span class="tex-delim tex-delim-right" aria-hidden="true">${escapeHtml(delims[1])}</span>`
    : '';

  return `<span class="tex-matrix-wrap">${leftDelim}<table class="tex-matrix"><tbody>${rowHtml}</tbody></table>${rightDelim}</span>`;
}

function renderAccent(accent: string, inner: string): string {
  const rendered = renderMathSequence(inner, false);
  if (accent === 'overline' || accent === 'bar') {
    return `<span class="tex-overline">${rendered}</span>`;
  }
  if (accent === 'underline') {
    return `<span class="tex-underline">${rendered}</span>`;
  }
  const markMap: Record<string, string> = {
    hat: '̂',
    widehat: '̂',
    tilde: '̃',
    widetilde: '̃',
    vec: '→',
    dot: '˙',
    ddot: '¨',
  };
  const mark = markMap[accent] ?? '̂';
  return `<span class="tex-accent"><span class="tex-accent-mark" aria-hidden="true">${mark}</span><span class="tex-accent-base">${rendered}</span></span>`;
}

function renderAtom(st: ParserState, displayMode: boolean): { html: string; isBigOp: boolean } {
  skipSpaces(st);
  if (st.pos >= st.src.length) return { html: '', isBigOp: false };

  const ch = st.src[st.pos];

  // Brace group
  if (ch === '{') {
    const group = readBalancedGroup(st);
    return { html: `<span class="tex-group">${renderMathSequence(group, displayMode)}</span>`, isBigOp: false };
  }

  // Command
  if (ch === '\\') {
    const cmd = readCommandName(st);
    if (!cmd) return { html: '', isBigOp: false };

    // Escaped punctuation & spacing
    if (cmd === ',' || cmd === '!' || cmd === ':') {
      return { html: '<span class="tex-thin-space"></span>', isBigOp: false };
    }
    if (cmd === ';' || cmd === ' ') {
      return { html: '<span class="tex-med-space"></span>', isBigOp: false };
    }
    if (cmd === 'quad') return { html: '<span class="tex-quad"></span>', isBigOp: false };
    if (cmd === 'qquad') return { html: '<span class="tex-qquad"></span>', isBigOp: false };
    if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '&' || cmd === '#' || cmd === '_' || cmd === '$') {
      return { html: `<span class="tex-op">${escapeHtml(cmd)}</span>`, isBigOp: false };
    }
    if (cmd === '|') return { html: '<span class="tex-op">‖</span>', isBigOp: false };
    if (cmd === '\\') return { html: '<br />', isBigOp: false };
    if (cmd === 'displaystyle' || cmd === 'textstyle' || cmd === 'limits' || cmd === 'nolimits') {
      return { html: '', isBigOp: false };
    }

    // \left and \right delimiters
    if (cmd === 'left' || cmd === 'right' || cmd === 'big' || cmd === 'Big' || cmd === 'bigg' || cmd === 'Bigg') {
      skipSpaces(st);
      if (st.pos >= st.src.length) return { html: '', isBigOp: false };
      if (st.src[st.pos] === '.') {
        st.pos += 1;
        return { html: '', isBigOp: false };
      }
      if (st.src[st.pos] === '\\') {
        const dCmd = readCommandName(st);
        const sym = dCmd === '{' || dCmd === '}' ? dCmd : dCmd === '|' ? '‖' : (GREEK_AND_SYMBOLS[dCmd] ?? dCmd);
        return { html: `<span class="tex-stretchy">${escapeHtml(sym)}</span>`, isBigOp: false };
      }
      const dChar = st.src[st.pos];
      st.pos += 1;
      return { html: `<span class="tex-stretchy">${escapeHtml(dChar)}</span>`, isBigOp: false };
    }

    // Environments inside math (\begin{pmatrix}, \begin{cases}, \begin{aligned}, etc.)
    if (cmd === 'begin') {
      const envName = readBalancedGroup(st).trim();
      const body = readEnvironmentBody(st, envName);
      return { html: renderMatrixEnvironment(envName, body), isBigOp: false };
    }

    // Fractions & binomials
    if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
      const num = readBalancedGroup(st);
      const den = readBalancedGroup(st);
      return {
        html:
          `<span class="tex-frac">` +
          `<span class="tex-frac-num">${renderMathSequence(num, false)}</span>` +
          `<span class="tex-frac-den">${renderMathSequence(den, false)}</span>` +
          `</span>`,
        isBigOp: false,
      };
    }

    if (cmd === 'binom' || cmd === 'dbinom' || cmd === 'tbinom') {
      const top = readBalancedGroup(st);
      const bot = readBalancedGroup(st);
      return {
        html:
          `<span class="tex-binom">` +
          `<span class="tex-stretchy">(</span>` +
          `<span class="tex-binom-stack">` +
          `<span>${renderMathSequence(top, false)}</span>` +
          `<span>${renderMathSequence(bot, false)}</span>` +
          `</span>` +
          `<span class="tex-stretchy">)</span>` +
          `</span>`,
        isBigOp: false,
      };
    }

    // Square & nth roots
    if (cmd === 'sqrt') {
      const degree = readOptionalBracket(st);
      const radicand = readBalancedGroup(st);
      const degHtml = degree
        ? `<sup class="tex-root-deg">${renderMathSequence(degree, false)}</sup>`
        : '';
      return {
        html:
          `<span class="tex-sqrt">${degHtml}` +
          `<span class="tex-sqrt-sign" aria-hidden="true">√</span>` +
          `<span class="tex-sqrt-body">${renderMathSequence(radicand, false)}</span>` +
          `</span>`,
        isBigOp: false,
      };
    }

    // Text & font macros
    if (cmd === 'text' || cmd === 'textrm' || cmd === 'mbox' || cmd === 'hbox') {
      const txt = readBalancedGroup(st);
      return { html: `<span class="tex-math-text">${escapeHtml(txt)}</span>`, isBigOp: false };
    }
    if (cmd === 'operatorname') {
      const op = readBalancedGroup(st);
      return { html: `<span class="tex-math-fn">${escapeHtml(op)}</span>`, isBigOp: false };
    }
    if (cmd === 'mathrm' || cmd === 'rm') {
      const inner = readBalancedGroup(st);
      return { html: `<span class="tex-mathrm">${renderMathSequence(inner, false)}</span>`, isBigOp: false };
    }
    if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm' || cmd === 'bf') {
      const inner = readBalancedGroup(st);
      return { html: `<strong class="tex-mathbf">${renderMathSequence(inner, false)}</strong>`, isBigOp: false };
    }
    if (cmd === 'mathit' || cmd === 'textit') {
      const inner = readBalancedGroup(st);
      return { html: `<em class="tex-mathit">${renderMathSequence(inner, false)}</em>`, isBigOp: false };
    }
    if (cmd === 'mathsf' || cmd === 'textsf') {
      const inner = readBalancedGroup(st);
      return { html: `<span class="tex-mathsf">${renderMathSequence(inner, false)}</span>`, isBigOp: false };
    }
    if (cmd === 'mathtt' || cmd === 'texttt') {
      const inner = readBalancedGroup(st);
      return { html: `<code class="tex-mathtt">${escapeHtml(inner)}</code>`, isBigOp: false };
    }
    if (cmd === 'mathbb') {
      const inner = readBalancedGroup(st);
      const mapped = [...inner].map((c) => BLACKBOARD_BOLD[c] ?? c).join('');
      return { html: `<span class="tex-mathbb">${escapeHtml(mapped)}</span>`, isBigOp: false };
    }
    if (cmd === 'mathcal' || cmd === 'mathscr') {
      const inner = readBalancedGroup(st);
      return { html: `<span class="tex-mathcal">${escapeHtml(inner)}</span>`, isBigOp: false };
    }

    // Accents
    if (
      cmd === 'hat' ||
      cmd === 'widehat' ||
      cmd === 'bar' ||
      cmd === 'overline' ||
      cmd === 'underline' ||
      cmd === 'tilde' ||
      cmd === 'widetilde' ||
      cmd === 'vec' ||
      cmd === 'dot' ||
      cmd === 'ddot'
    ) {
      const inner = readBalancedGroup(st);
      return { html: renderAccent(cmd, inner), isBigOp: false };
    }

    // Color or boxed
    if (cmd === 'boxed') {
      const inner = readBalancedGroup(st);
      return { html: `<span class="tex-boxed">${renderMathSequence(inner, displayMode)}</span>`, isBigOp: false };
    }
    if (cmd === 'overset' || cmd === 'underset') {
      const annotation = readBalancedGroup(st);
      const base = readBalancedGroup(st);
      return {
        html:
          cmd === 'overset'
            ? `<span class="tex-bigop tex-bigop-display"><span class="tex-bigop-top">${renderMathSequence(annotation, false)}</span><span>${renderMathSequence(base, false)}</span></span>`
            : `<span class="tex-bigop tex-bigop-display"><span>${renderMathSequence(base, false)}</span><span class="tex-bigop-bot">${renderMathSequence(annotation, false)}</span></span>`,
        isBigOp: false,
      };
    }

    // \pmod{n}
    if (cmd === 'pmod') {
      const inner = readBalancedGroup(st);
      return {
        html: `<span class="tex-math-fn"> (mod ${renderMathSequence(inner, false)})</span>`,
        isBigOp: false,
      };
    }

    // Big operators (\sum, \int, \prod, \lim, etc.)
    const bigOp = BIG_OPERATORS[cmd];
    if (bigOp) {
      const cls = bigOp.text ? 'tex-bigop-glyph tex-math-fn' : 'tex-bigop-glyph';
      return {
        html: `<span class="${cls}">${escapeHtml(bigOp.glyph)}</span>`,
        isBigOp: true,
      };
    }

    // Upright named math functions (\sin, \log, \exp, ...)
    if (UPRIGHT_FUNCTIONS.has(cmd)) {
      return { html: `<span class="tex-math-fn">${escapeHtml(cmd)}</span>`, isBigOp: false };
    }

    // Greek & symbols
    const sym = GREEK_AND_SYMBOLS[cmd];
    if (sym) {
      const isRelOrBin = !/^[α-ωϵϑϖϱςϕΓ-Ωℓℏℜℑℵ℘]$/u.test(sym);
      const cls = isRelOrBin ? 'tex-op' : 'tex-greek';
      return { html: `<span class="${cls}">${escapeHtml(sym)}</span>`, isBigOp: false };
    }

    // Label/tag inside display math are handled by document parser; strip gracefully
    if (cmd === 'label' || cmd === 'tag' || cmd === 'nonumber' || cmd === 'notag') {
      if (cmd === 'label' || cmd === 'tag') {
        readBalancedGroup(st);
      }
      return { html: '', isBigOp: false };
    }

    // Unknown macro fallback
    return { html: `<span class="tex-math-fn">${escapeHtml(cmd)}</span>`, isBigOp: false };
  }

  // Numbers
  if (/[0-9]/u.test(ch)) {
    const start = st.pos;
    while (st.pos < st.src.length && /[0-9.]/u.test(st.src[st.pos])) {
      st.pos += 1;
    }
    return { html: `<span class="tex-num">${escapeHtml(st.src.slice(start, st.pos))}</span>`, isBigOp: false };
  }

  // Variables (single Latin letter italicized)
  if (/[A-Za-z]/u.test(ch)) {
    st.pos += 1;
    return { html: `<var class="tex-var">${escapeHtml(ch)}</var>`, isBigOp: false };
  }

  // Operators & punctuation
  st.pos += 1;
  if (ch === '-') return { html: '<span class="tex-op">−</span>', isBigOp: false };
  if (ch === '+' || ch === '=' || ch === '<' || ch === '>') {
    return { html: `<span class="tex-op">${escapeHtml(ch)}</span>`, isBigOp: false };
  }
  if (ch === ',') return { html: '<span class="tex-punct">,</span>', isBigOp: false };
  if (ch === ';') return { html: '<span class="tex-punct">;</span>', isBigOp: false };
  if (ch === '\'') return { html: '<span class="tex-prime">′</span>', isBigOp: false };

  return { html: `<span>${escapeHtml(ch)}</span>`, isBigOp: false };
}

function renderMathSequence(expr: string, displayMode: boolean): string {
  const st: ParserState = { src: expr.trim(), pos: 0 };
  const parts: string[] = [];

  while (st.pos < st.src.length) {
    skipSpaces(st);
    if (st.pos >= st.src.length) break;

    // Guard stray ^ or _ with empty base
    if (st.src[st.pos] === '^' || st.src[st.pos] === '_') {
      const kind = st.src[st.pos];
      st.pos += 1;
      const script = readBalancedGroup(st);
      const rendered = renderMathSequence(script, false);
      parts.push(
        kind === '^'
          ? `<sup class="tex-sup">${rendered}</sup>`
          : `<sub class="tex-sub">${rendered}</sub>`,
      );
      continue;
    }

    const atom = renderAtom(st, displayMode);
    if (!atom.html) continue;

    // Collect attached subscript and superscript in any order
    let sub: string | null = null;
    let sup: string | null = null;

    while (st.pos < st.src.length) {
      skipSpaces(st);
      const next = st.src[st.pos];
      if (next === '_' && sub === null) {
        st.pos += 1;
        sub = readBalancedGroup(st);
      } else if (next === '^' && sup === null) {
        st.pos += 1;
        sup = readBalancedGroup(st);
      } else {
        break;
      }
    }

    if (sub === null && sup === null) {
      parts.push(atom.html);
    } else if (atom.isBigOp && displayMode) {
      const topHtml = sup !== null ? `<span class="tex-bigop-top">${renderMathSequence(sup, false)}</span>` : '';
      const botHtml = sub !== null ? `<span class="tex-bigop-bot">${renderMathSequence(sub, false)}</span>` : '';
      parts.push(
        `<span class="tex-bigop tex-bigop-display">${topHtml}${atom.html}${botHtml}</span>`,
      );
    } else if (sub !== null && sup !== null) {
      parts.push(
        `<span class="tex-scripted">${atom.html}<span class="tex-subsup">` +
          `<span class="tex-subsup-top">${renderMathSequence(sup, false)}</span>` +
          `<span class="tex-subsup-bot">${renderMathSequence(sub, false)}</span>` +
          `</span></span>`,
      );
    } else if (sup !== null) {
      parts.push(
        `<span class="tex-scripted">${atom.html}<sup class="tex-sup">${renderMathSequence(sup, false)}</sup></span>`,
      );
    } else {
      parts.push(
        `<span class="tex-scripted">${atom.html}<sub class="tex-sub">${renderMathSequence(sub!, false)}</sub></span>`,
      );
    }
  }

  return parts.join('');
}

/**
 * Renders inline or display LaTeX mathematics into deterministic, zero-font-bloat HTML.
 */
export function renderLatexMath(expr: string, displayMode: boolean = false): string {
  const cleaned = expr.trim();
  if (!cleaned) return '';
  const inner = renderMathSequence(cleaned, displayMode);
  const cls = displayMode ? 'tex-math tex-math-display' : 'tex-math tex-math-inline';
  return `<span class="${cls}" data-latex="${escapeHtml(cleaned)}">${inner}</span>`;
}

/**
 * Renders a multi-line `align` / `align*` environment with `&` column alignment.
 */
export function renderAlignMath(body: string): string {
  const rows = splitTopLevelRows(body.trim());
  const rowsHtml = rows
    .map((row) => {
      const cells = splitTopLevelCells(row);
      const cellHtml = cells
        .map((cell, idx) => {
          const alignCls = idx % 2 === 0 ? 'tex-matrix-cell-right' : 'tex-matrix-cell-left';
          return `<td class="${alignCls}">${renderMathSequence(cell, true)}</td>`;
        })
        .join('');
      return `<tr>${cellHtml}</tr>`;
    })
    .join('');

  return `<table class="tex-align-table"><tbody>${rowsHtml}</tbody></table>`;
}
