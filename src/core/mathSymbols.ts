export interface MathSymbolItem {
  readonly label: string;
  readonly snippet: string;
  readonly description: string;
}

export interface MathSymbolCategory {
  readonly id: string;
  readonly title: string;
  readonly items: readonly MathSymbolItem[];
}

export const MATH_SYMBOL_CATEGORIES: readonly MathSymbolCategory[] = [
  {
    id: 'greek',
    title: 'Greek',
    items: [
      { label: 'α', snippet: '\\alpha', description: 'alpha' },
      { label: 'β', snippet: '\\beta', description: 'beta' },
      { label: 'γ', snippet: '\\gamma', description: 'gamma' },
      { label: 'δ', snippet: '\\delta', description: 'delta' },
      { label: 'ε', snippet: '\\varepsilon', description: 'varepsilon' },
      { label: 'θ', snippet: '\\theta', description: 'theta' },
      { label: 'λ', snippet: '\\lambda', description: 'lambda' },
      { label: 'μ', snippet: '\\mu', description: 'mu' },
      { label: 'π', snippet: '\\pi', description: 'pi' },
      { label: 'σ', snippet: '\\sigma', description: 'sigma' },
      { label: 'φ', snippet: '\\varphi', description: 'varphi' },
      { label: 'ω', snippet: '\\omega', description: 'omega' },
      { label: 'Δ', snippet: '\\Delta', description: 'Delta' },
      { label: 'Σ', snippet: '\\Sigma', description: 'Sigma' },
      { label: 'Φ', snippet: '\\Phi', description: 'Phi' },
      { label: 'Ω', snippet: '\\Omega', description: 'Omega' },
    ],
  },
  {
    id: 'operators',
    title: 'Relations & Logic',
    items: [
      { label: '≤', snippet: '\\leq', description: 'less than or equal' },
      { label: '≥', snippet: '\\geq', description: 'greater than or equal' },
      { label: '≠', snippet: '\\neq', description: 'not equal' },
      { label: '≈', snippet: '\\approx', description: 'approximately equal' },
      { label: '≡', snippet: '\\equiv', description: 'equivalent' },
      { label: '∈', snippet: '\\in', description: 'element of' },
      { label: '⊆', snippet: '\\subseteq', description: 'subset or equal' },
      { label: '∪', snippet: '\\cup', description: 'union' },
      { label: '∩', snippet: '\\cap', description: 'intersection' },
      { label: '∀', snippet: '\\forall', description: 'for all' },
      { label: '∃', snippet: '\\exists', description: 'exists' },
      { label: '→', snippet: '\\to', description: 'right arrow' },
      { label: '⇒', snippet: '\\implies', description: 'implies' },
      { label: '⇔', snippet: '\\iff', description: 'if and only if' },
      { label: '×', snippet: '\\times', description: 'times' },
      { label: '±', snippet: '\\pm', description: 'plus-minus' },
    ],
  },
  {
    id: 'calculus',
    title: 'Calculus & Structures',
    items: [
      { label: 'a/b', snippet: '\\frac{a}{b}', description: 'fraction' },
      { label: '√x', snippet: '\\sqrt{x}', description: 'square root' },
      { label: '∑', snippet: '\\sum_{i=1}^{n} x_i', description: 'summation' },
      { label: '∏', snippet: '\\prod_{i=1}^{n} x_i', description: 'product' },
      { label: '∫', snippet: '\\int_{0}^{\\infty} f(x)\\,dx', description: 'integral' },
      { label: 'lim', snippet: '\\lim_{n \\to \\infty}', description: 'limit' },
      { label: '∂', snippet: '\\partial', description: 'partial derivative' },
      { label: '∇', snippet: '\\nabla', description: 'nabla / gradient' },
      { label: '∞', snippet: '\\infty', description: 'infinity' },
      { label: 'ℝ', snippet: '\\mathbb{R}', description: 'real numbers' },
      { label: '𝔼', snippet: '\\mathbb{E}', description: 'expectation' },
      { label: '𝑂', snippet: '\\mathcal{O}(n \\log n)', description: 'Big-O complexity' },
      {
        label: '[M]',
        snippet: '\\begin{bmatrix}\n  a & b \\\\\n  c & d\n\\end{bmatrix}',
        description: '2x2 matrix',
      },
      {
        label: '{…',
        snippet: '\\begin{cases}\n  x & \\text{if } x \\geq 0 \\\\\n  -x & \\text{otherwise}\n\\end{cases}',
        description: 'piecewise cases',
      },
    ],
  },
];
