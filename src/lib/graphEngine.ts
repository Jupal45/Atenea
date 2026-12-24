import type {
  FigureAlign,
  FigureSize,
  GraphCurve,
  GraphPoint,
  GraphShadedArea,
  GraphTangentLine,
  QuestionGraph,
} from '../types/exam';

export const GRAPH_VIEWBOX_W = 140;
export const GRAPH_VIEWBOX_H = 105;

export const GRAPH_SIZE_DIMENSIONS_MM: Record<FigureSize, { widthMm: number; heightMm: number }> = {
  sm: { widthMm: 62, heightMm: 46.5 },
  md: { widthMm: 88, heightMm: 66 },
  lg: { widthMm: 118, heightMm: 88.5 },
};

export type GraphPresetCategory = 'algebra' | 'calculo' | 'funciones';

export interface GraphPreset {
  id: string;
  name: string;
  category: GraphPresetCategory;
  description: string;
  graph: QuestionGraph;
}

function cloneGraph(g: QuestionGraph): QuestionGraph {
  return JSON.parse(JSON.stringify(g)) as QuestionGraph;
}

export const GRAPH_PRESETS: GraphPreset[] = [
  {
    id: 'linear',
    name: 'Recta (ecuación lineal)',
    category: 'algebra',
    description: 'y = 2x + 1 en el plano cartesiano.',
    graph: {
      curves: [{ id: 'c1', expression: '2x + 1', label: 'y = 2x + 1', style: 'solid', color: 'black' }],
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      xStep: 1,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'quadratic',
    name: 'Parábola',
    category: 'algebra',
    description: 'y = x² − 4 con raíces reales en ±2.',
    graph: {
      curves: [{ id: 'c1', expression: 'x^2 - 4', label: 'f(x) = x² − 4', style: 'solid', color: 'black' }],
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      xStep: 1,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'system-linear',
    name: 'Sistema de 2 rectas',
    category: 'algebra',
    description: 'Dos ecuaciones con punto de intersección marcado.',
    graph: {
      curves: [
        { id: 'c1', expression: 'x + 1', label: 'L₁: y = x + 1', style: 'solid', color: 'black' },
        { id: 'c2', expression: '-x + 3', label: 'L₂: y = −x + 3', style: 'dashed', color: 'navy' },
      ],
      xMin: -4,
      xMax: 5,
      yMin: -3,
      yMax: 5,
      xStep: 1,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      autoIntersections: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'area-under-curve',
    name: 'Área bajo la curva (∫)',
    category: 'calculo',
    description: 'Integral definida de f(x) = x² en [0, 3].',
    graph: {
      curves: [{ id: 'c1', expression: 'x^2', label: 'f(x) = x²', style: 'solid', color: 'black' }],
      xMin: -1,
      xMax: 4,
      yMin: -1,
      yMax: 10,
      xStep: 1,
      yStep: 2,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      shadedArea: { curveIndex: 0, a: 0, b: 3 },
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'tangent-line',
    name: 'Recta tangente (derivada)',
    category: 'calculo',
    description: 'Curva f(x) = x² − 2 y recta tangente en x₀ = 1.',
    graph: {
      curves: [{ id: 'c1', expression: 'x^2 - 2', label: 'f(x) = x² − 2', style: 'solid', color: 'black' }],
      xMin: -3,
      xMax: 4,
      yMin: -3,
      yMax: 6,
      xStep: 1,
      yStep: 2,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      tangentLine: { curveIndex: 0, x0: 1 },
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'cubic',
    name: 'Cúbica (puntos críticos)',
    category: 'calculo',
    description: 'f(x) = x³ − 3x con máximo y mínimo local.',
    graph: {
      curves: [{ id: 'c1', expression: 'x^3 - 3x', label: 'f(x) = x³ − 3x', style: 'solid', color: 'black' }],
      xMin: -3,
      xMax: 3,
      yMin: -4,
      yMax: 4,
      xStep: 1,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'limit-hole',
    name: 'Límite / discontinuidad',
    category: 'calculo',
    description: 'Recta con hueco en x = 1 para lectura de límites.',
    graph: {
      curves: [{ id: 'c1', expression: 'x + 1', label: 'f(x)', style: 'solid', color: 'black' }],
      xMin: -3,
      xMax: 4,
      yMin: -2,
      yMax: 5,
      xStep: 1,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      points: [
        { id: 'p1', x: 1, y: 2, hollow: true, label: '' },
        { id: 'p2', x: 1, y: 4, hollow: false, label: '' },
      ],
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'sine',
    name: 'Función seno',
    category: 'funciones',
    description: 'f(x) = sin(x) entre −2π y 2π.',
    graph: {
      curves: [{ id: 'c1', expression: 'sin(x)', label: 'y = sin(x)', style: 'solid', color: 'black' }],
      xMin: -6,
      xMax: 6,
      yMin: -2,
      yMax: 2,
      xStep: 2,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'cosine',
    name: 'Función coseno',
    category: 'funciones',
    description: 'f(x) = cos(x) oscilando entre −1 y 1.',
    graph: {
      curves: [{ id: 'c1', expression: 'cos(x)', label: 'y = cos(x)', style: 'solid', color: 'black' }],
      xMin: -6,
      xMax: 6,
      yMin: -2,
      yMax: 2,
      xStep: 2,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'hyperbola',
    name: 'Racional (hipérbola)',
    category: 'funciones',
    description: 'f(x) = 1 / x con asíntotas en los ejes.',
    graph: {
      curves: [{ id: 'c1', expression: '1/x', label: 'y = 1/x', style: 'solid', color: 'black' }],
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      xStep: 1,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'exponential',
    name: 'Exponencial',
    category: 'funciones',
    description: 'f(x) = eˣ con crecimiento exponencial.',
    graph: {
      curves: [{ id: 'c1', expression: 'exp(x)', label: 'y = eˣ', style: 'solid', color: 'black' }],
      xMin: -3,
      xMax: 3,
      yMin: -1,
      yMax: 8,
      xStep: 1,
      yStep: 2,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
  {
    id: 'absolute',
    name: 'Valor absoluto',
    category: 'funciones',
    description: 'f(x) = |x| con vértice en el origen.',
    graph: {
      curves: [{ id: 'c1', expression: '|x|', label: 'y = |x|', style: 'solid', color: 'black' }],
      xMin: -5,
      xMax: 5,
      yMin: -2,
      yMax: 6,
      xStep: 1,
      yStep: 1,
      showGrid: true,
      showAxes: true,
      showNumbers: true,
      showLabels: true,
      size: 'md',
      align: 'center',
    },
  },
];

export function createGraphFromPreset(presetId: string): QuestionGraph {
  const found = GRAPH_PRESETS.find((p) => p.id === presetId) ?? GRAPH_PRESETS[0];
  return cloneGraph(found.graph);
}

export function createBlankGraph(): QuestionGraph {
  return {
    curves: [{ id: 'c1', expression: 'x', label: 'f(x)', style: 'solid', color: 'black' }],
    xMin: -5,
    xMax: 5,
    yMin: -5,
    yMax: 5,
    xStep: 1,
    yStep: 1,
    showGrid: true,
    showAxes: true,
    showNumbers: true,
    showLabels: true,
    size: 'md',
    align: 'center',
  };
}

export function normalizeQuestionGraph(raw: unknown): QuestionGraph | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<QuestionGraph>;
  if (!Array.isArray(obj.curves)) return undefined;

  const curves: GraphCurve[] = obj.curves
    .slice(0, 4)
    .filter((c) => c && typeof c === 'object')
    .map((c, idx) => {
      const style: GraphCurve['style'] = c.style === 'dashed' ? 'dashed' : 'solid';
      const color: GraphCurve['color'] =
        c.color === 'navy' || c.color === 'muted' || c.color === 'black'
          ? c.color
          : idx === 1
            ? 'navy'
            : 'black';
      return {
        id: typeof c.id === 'string' && c.id ? c.id : `c${idx + 1}`,
        expression: typeof c.expression === 'string' ? c.expression : '',
        ...(typeof c.label === 'string' ? { label: c.label } : {}),
        style,
        color,
      };
    });

  const num = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  let xMin = num(obj.xMin, -5);
  let xMax = num(obj.xMax, 5);
  let yMin = num(obj.yMin, -5);
  let yMax = num(obj.yMax, 5);
  if (xMax <= xMin) {
    xMin = -5;
    xMax = 5;
  }
  if (yMax <= yMin) {
    yMin = -5;
    yMax = 5;
  }
  const xStep = Math.max(0.1, num(obj.xStep, 1));
  const yStep = Math.max(0.1, num(obj.yStep, 1));
  const size: FigureSize =
    obj.size === 'sm' || obj.size === 'md' || obj.size === 'lg' ? obj.size : 'md';
  const align: FigureAlign = obj.align === 'left' || obj.align === 'center' ? obj.align : 'center';

  let shadedArea: GraphShadedArea | undefined;
  if (obj.shadedArea && typeof obj.shadedArea === 'object') {
    const sa = obj.shadedArea;
    if (
      typeof sa.a === 'number' &&
      Number.isFinite(sa.a) &&
      typeof sa.b === 'number' &&
      Number.isFinite(sa.b)
    ) {
      shadedArea = {
        curveIndex: Math.max(0, Math.min(Math.max(0, curves.length - 1), Math.round(sa.curveIndex || 0))),
        a: sa.a,
        b: sa.b,
        ...(typeof sa.aSlot === 'string' && sa.aSlot.trim() ? { aSlot: sa.aSlot.trim() } : {}),
        ...(typeof sa.bSlot === 'string' && sa.bSlot.trim() ? { bSlot: sa.bSlot.trim() } : {}),
      };
    }
  }

  let tangentLine: GraphTangentLine | undefined;
  if (obj.tangentLine && typeof obj.tangentLine === 'object') {
    const tl = obj.tangentLine;
    if (typeof tl.x0 === 'number' && Number.isFinite(tl.x0)) {
      tangentLine = {
        curveIndex: Math.max(0, Math.min(Math.max(0, curves.length - 1), Math.round(tl.curveIndex || 0))),
        x0: tl.x0,
        ...(typeof tl.x0Slot === 'string' && tl.x0Slot.trim() ? { x0Slot: tl.x0Slot.trim() } : {}),
      };
    }
  }

  const points: GraphPoint[] | undefined = Array.isArray(obj.points)
    ? obj.points
        .filter((pt) => pt && typeof pt === 'object' && typeof pt.x === 'number' && Number.isFinite(pt.x))
        .slice(0, 12)
        .map((pt, idx) => ({
          id: typeof pt.id === 'string' && pt.id ? pt.id : `p${idx + 1}`,
          x: pt.x,
          ...(typeof pt.xSlot === 'string' && pt.xSlot.trim() ? { xSlot: pt.xSlot.trim() } : {}),
          ...(typeof pt.y === 'number' && Number.isFinite(pt.y) ? { y: pt.y } : {}),
          ...(typeof pt.ySlot === 'string' && pt.ySlot.trim() ? { ySlot: pt.ySlot.trim() } : {}),
          ...(typeof pt.label === 'string' ? { label: pt.label } : {}),
          ...(pt.hollow ? { hollow: true } : {}),
        }))
    : undefined;

  return {
    curves,
    xMin,
    xMax,
    yMin,
    yMax,
    xStep,
    yStep,
    showGrid: obj.showGrid !== false,
    showAxes: obj.showAxes !== false,
    showNumbers: obj.showNumbers !== false,
    showLabels: obj.showLabels !== false,
    ...(shadedArea ? { shadedArea } : {}),
    ...(tangentLine ? { tangentLine } : {}),
    ...(points && points.length > 0 ? { points } : {}),
    ...(obj.autoIntersections ? { autoIntersections: true } : {}),
    ...(typeof obj.caption === 'string' ? { caption: obj.caption } : {}),
    ...(obj.autoFitBounds ? { autoFitBounds: true } : {}),
    ...(obj.syncWithExpression ? { syncWithExpression: true } : {}),
    size,
    align,
  };
}

export function getGraphBlockHeightMm(graph?: QuestionGraph): number {
  if (!graph) return 0;
  const dims = GRAPH_SIZE_DIMENSIONS_MM[graph.size] ?? GRAPH_SIZE_DIMENSIONS_MM.md;
  const captionH = graph.caption?.trim() ? 5.5 : 0;
  return dims.heightMm + captionH + 6;
}

export interface GraphWithOperationLayoutMm {
  graphX: number;
  graphW: number;
  graphH: number;
  exprX: number;
  exprMaxW: number;
  gapMm: number;
}

/**
 * Computes non-overlapping horizontal geometry for a side-by-side block where
 * the Cartesian graph sits on the left and the math operation sits to its right.
 */
export function computeGraphWithOperationLayoutMm(
  graph: QuestionGraph,
  contentLeftMm: number,
  contentWidthMm: number,
  exprNaturalWidthMm: number
): GraphWithOperationLayoutMm {
  const dims = GRAPH_SIZE_DIMENSIONS_MM[graph.size] ?? GRAPH_SIZE_DIMENSIONS_MM.md;
  const gapMm = 10;
  const minExprColW = Math.min(46, Math.max(32, contentWidthMm * 0.28));
  const maxGraphW = Math.max(40, contentWidthMm - gapMm - minExprColW);
  const graphW = Math.min(dims.widthMm, maxGraphW);
  const graphH = graphW * (dims.heightMm / dims.widthMm);
  const availExprW = Math.max(minExprColW, contentWidthMm - graphW - gapMm);
  const renderedExprW = Math.min(Math.max(0, exprNaturalWidthMm), availExprW);

  const pairW = graphW + gapMm + renderedExprW;
  const graphX =
    graph.align === 'center' && pairW < contentWidthMm
      ? contentLeftMm + (contentWidthMm - pairW) / 2
      : contentLeftMm;

  const exprX = graphX + graphW + gapMm;
  const exprMaxW = Math.max(20, contentLeftMm + contentWidthMm - exprX);

  return { graphX, graphW, graphH, exprX, exprMaxW, gapMm };
}

/* -------------------------------------------------------------------------- */
/* Safe dependency-free mathematical expression parser & evaluator            */
/* -------------------------------------------------------------------------- */

type ExprToken =
  | { type: 'num'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'bar' };

function normalizeMathString(raw: string): string {
  return raw
    .trim()
    .replace(/^[yY]\s*=\s*/, '')
    .replace(/^[fFgGhH]\s*\(\s*[xX]\s*\)\s*=\s*/, '')
    .replace(/−/g, '-')
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([a-zA-Z0-9.]+)/g, 'sqrt($1)')
    .replace(/,/g, '.');
}

function tokenizeGraphExpr(raw: string): ExprToken[] | null {
  const s = normalizeMathString(raw);
  if (!s) return null;
  const tokens: ExprToken[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && i + 1 < s.length && /\d/.test(s[i + 1]))) {
      let j = i;
      while (j < s.length && (/\d/.test(s[j]) || s[j] === '.')) j += 1;
      const val = Number(s.slice(i, j));
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'num', value: val });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[a-zA-Z]/.test(s[j])) j += 1;
      const name = s.slice(i, j).toLowerCase();
      tokens.push({ type: 'ident', name });
      i = j;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', op: ch });
      i += 1;
      continue;
    }
    if (ch === '(' || ch === '[') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')' || ch === ']') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === '|') {
      tokens.push({ type: 'bar' });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens.length > 0 ? tokens : null;
}

const KNOWN_FUNCTIONS = new Set([
  'sin',
  'sen',
  'cos',
  'tan',
  'tg',
  'csc',
  'sec',
  'cot',
  'asin',
  'acos',
  'atan',
  'sqrt',
  'cbrt',
  'ln',
  'log',
  'exp',
  'abs',
  'floor',
  'ceil',
]);

function applyFunc(name: string, arg: number): number | null {
  let out: number;
  switch (name) {
    case 'sin':
    case 'sen':
      out = Math.sin(arg);
      break;
    case 'cos':
      out = Math.cos(arg);
      break;
    case 'tan':
    case 'tg':
      out = Math.tan(arg);
      break;
    case 'csc':
      out = 1 / Math.sin(arg);
      break;
    case 'sec':
      out = 1 / Math.cos(arg);
      break;
    case 'cot':
      out = 1 / Math.tan(arg);
      break;
    case 'asin':
      out = Math.asin(arg);
      break;
    case 'acos':
      out = Math.acos(arg);
      break;
    case 'atan':
      out = Math.atan(arg);
      break;
    case 'sqrt':
      if (arg < 0) return null;
      out = Math.sqrt(arg);
      break;
    case 'cbrt':
      out = Math.cbrt(arg);
      break;
    case 'ln':
      if (arg <= 0) return null;
      out = Math.log(arg);
      break;
    case 'log':
      if (arg <= 0) return null;
      out = Math.log10(arg);
      break;
    case 'exp':
      out = Math.exp(arg);
      break;
    case 'abs':
      out = Math.abs(arg);
      break;
    case 'floor':
      out = Math.floor(arg);
      break;
    case 'ceil':
      out = Math.ceil(arg);
      break;
    default:
      return null;
  }
  return Number.isFinite(out) ? out : null;
}

class GraphExprParser {
  pos = 0;
  inAbs = false;
  constructor(
    private tokens: ExprToken[],
    private x: number
  ) {}

  private peek(): ExprToken | undefined {
    return this.tokens[this.pos];
  }

  private startsPrimary(tok: ExprToken | undefined): boolean {
    if (!tok) return false;
    return tok.type === 'num' || tok.type === 'ident' || tok.type === 'lparen' || (tok.type === 'bar' && !this.inAbs);
  }

  parseAddSub(): number | null {
    let left = this.parseMulDiv();
    if (left === null) return null;
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        this.pos += 1;
        const right = this.parseMulDiv();
        if (right === null) return null;
        left = tok.op === '+' ? left + right : left - right;
        if (!Number.isFinite(left)) return null;
      } else break;
    }
    return left;
  }

  parseMulDiv(): number | null {
    let left = this.parseUnary();
    if (left === null) return null;
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        this.pos += 1;
        const right = this.parseUnary();
        if (right === null) return null;
        if (tok.op === '/') {
          if (Math.abs(right) < 1e-12) return null;
          left /= right;
        } else {
          left *= right;
        }
        if (!Number.isFinite(left)) return null;
      } else if (this.startsPrimary(tok)) {
        // Implicit multiplication: 2x, 3(x+1), x sin(x), 2pi
        const right = this.parseUnary();
        if (right === null) return null;
        left *= right;
        if (!Number.isFinite(left)) return null;
      } else break;
    }
    return left;
  }

  parseUnary(): number | null {
    const tok = this.peek();
    if (tok?.type === 'op' && (tok.op === '+' || tok.op === '-')) {
      this.pos += 1;
      const v = this.parseUnary();
      if (v === null) return null;
      return tok.op === '-' ? -v : v;
    }
    return this.parsePower();
  }

  parsePower(): number | null {
    const base = this.parsePrimary();
    if (base === null) return null;
    const tok = this.peek();
    if (tok?.type === 'op' && tok.op === '^') {
      this.pos += 1;
      const exp = this.parseUnary();
      if (exp === null) return null;
      const res = Math.pow(base, exp);
      return Number.isFinite(res) ? res : null;
    }
    return base;
  }

  parsePrimary(): number | null {
    const tok = this.peek();
    if (!tok) return null;
    if (tok.type === 'num') {
      this.pos += 1;
      return tok.value;
    }
    if (tok.type === 'lparen') {
      this.pos += 1;
      const val = this.parseAddSub();
      if (val === null) return null;
      if (this.peek()?.type !== 'rparen') return null;
      this.pos += 1;
      return val;
    }
    if (tok.type === 'bar' && !this.inAbs) {
      this.pos += 1;
      const prevInAbs = this.inAbs;
      this.inAbs = true;
      const val = this.parseAddSub();
      this.inAbs = prevInAbs;
      if (val === null || this.peek()?.type !== 'bar') return null;
      this.pos += 1;
      return Math.abs(val);
    }
    if (tok.type === 'ident') {
      this.pos += 1;
      if (tok.name === 'x') return this.x;
      if (tok.name === 'pi') return Math.PI;
      if (tok.name === 'e') return Math.E;
      if (KNOWN_FUNCTIONS.has(tok.name)) {
        if (this.peek()?.type === 'lparen') {
          this.pos += 1;
          const arg = this.parseAddSub();
          if (arg === null || this.peek()?.type !== 'rparen') return null;
          this.pos += 1;
          return applyFunc(tok.name, arg);
        }
        // Allow compact notation like sin x or sqrt 4
        const arg = this.parsePower();
        if (arg === null) return null;
        return applyFunc(tok.name, arg);
      }
      return null;
    }
    return null;
  }
}

/** Evaluates a curve expression safely at x without eval/Function. */
export function evaluateGraphExpression(raw: string, x: number): number | null {
  const tokens = tokenizeGraphExpr(raw);
  if (!tokens) return null;
  const parser = new GraphExprParser(tokens, x);
  const val = parser.parseAddSub();
  if (parser.pos !== tokens.length || val === null || !Number.isFinite(val)) return null;
  return val;
}

/** Extracts the constant RHS of a vertical line equation `x = c`, if applicable. */
export function extractVerticalLineExpr(raw: string): string | null {
  const m = raw.trim().match(/^[xX]\s*=\s*(.+)$/);
  if (!m) return null;
  const rhs = m[1].trim();
  if (!rhs) return null;
  const tokens = tokenizeGraphExpr(rhs);
  if (!tokens) return null;
  if (tokens.some((t) => t.type === 'ident' && (t.name === 'x' || t.name === 'y'))) {
    return null;
  }
  return rhs;
}

/** Validates whether an expression string parses cleanly at sample points. */
export function isValidGraphExpression(raw: string): boolean {
  const vertExpr = extractVerticalLineExpr(raw);
  if (vertExpr !== null) {
    return evaluateGraphExpression(vertExpr, 0) !== null;
  }
  const tokens = tokenizeGraphExpr(raw);
  if (!tokens) return false;
  for (const sx of [0.5, 1.25, -0.75, 2.3]) {
    const parser = new GraphExprParser(tokens, sx);
    const val = parser.parseAddSub();
    if (parser.pos !== tokens.length) return false;
    if (val !== null && Number.isFinite(val)) return true;
  }
  return false;
}

/** Central finite-difference derivative approximation f'(x0). */
export function approximateDerivative(raw: string, x0: number): number | null {
  const h = 1e-4;
  const fp = evaluateGraphExpression(raw, x0 + h);
  const fm = evaluateGraphExpression(raw, x0 - h);
  if (fp === null || fm === null) return null;
  const d = (fp - fm) / (2 * h);
  return Number.isFinite(d) ? d : null;
}

/** Simpson's rule definite integral approximation ∫[a,b] f(x) dx. */
export function approximateDefiniteIntegral(raw: string, a: number, b: number): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === b) return 0;
  const steps = 200;
  const h = (b - a) / steps;
  let total = 0;
  for (let i = 0; i <= steps; i += 1) {
    const x = a + i * h;
    const y = evaluateGraphExpression(raw, x);
    if (y === null || !Number.isFinite(y)) return null;
    const w = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
    total += w * y;
  }
  const res = (h / 3) * total;
  return Number.isFinite(res) ? res : null;
}

/** Finds approximate intersection points between two curves inside [xMin, xMax]. */
export function findCurveIntersections(
  exprA: string,
  exprB: string,
  xMin: number,
  xMax: number
): Array<{ x: number; y: number }> {
  const vertA = extractVerticalLineExpr(exprA);
  const vertB = extractVerticalLineExpr(exprB);
  if (vertA !== null && vertB !== null) return [];
  if (vertA !== null) {
    const x0 = evaluateGraphExpression(vertA, 0);
    if (x0 !== null && Number.isFinite(x0) && x0 >= xMin - 1e-6 && x0 <= xMax + 1e-6) {
      const y0 = evaluateGraphExpression(exprB, x0);
      return y0 !== null && Number.isFinite(y0) ? [{ x: x0, y: y0 }] : [];
    }
    return [];
  }
  if (vertB !== null) {
    const x0 = evaluateGraphExpression(vertB, 0);
    if (x0 !== null && Number.isFinite(x0) && x0 >= xMin - 1e-6 && x0 <= xMax + 1e-6) {
      const y0 = evaluateGraphExpression(exprA, x0);
      return y0 !== null && Number.isFinite(y0) ? [{ x: x0, y: y0 }] : [];
    }
    return [];
  }

  const out: Array<{ x: number; y: number }> = [];
  const samples = 240;
  const dx = (xMax - xMin) / samples;
  const diff = (x: number) => {
    const ya = evaluateGraphExpression(exprA, x);
    const yb = evaluateGraphExpression(exprB, x);
    if (ya === null || yb === null) return null;
    return ya - yb;
  };
  let prevX = xMin;
  let prevD = diff(prevX);
  for (let i = 1; i <= samples; i += 1) {
    const curX = xMin + i * dx;
    const curD = diff(curX);
    if (prevD !== null && curD !== null) {
      if (Math.abs(curD) < 1e-6) {
        const y = evaluateGraphExpression(exprA, curX);
        if (y !== null && !out.some((p) => Math.abs(p.x - curX) < dx * 1.5)) {
          out.push({ x: curX, y });
        }
      } else if (prevD * curD < 0) {
        // Bisection refinement
        let lo = prevX;
        let hi = curX;
        let dLo = prevD;
        for (let k = 0; k < 28; k += 1) {
          const mid = (lo + hi) / 2;
          const dMid = diff(mid);
          if (dMid === null) break;
          if (dLo * dMid <= 0) {
            hi = mid;
          } else {
            lo = mid;
            dLo = dMid;
          }
        }
        const rx = (lo + hi) / 2;
        const ry = evaluateGraphExpression(exprA, rx);
        if (ry !== null && Math.abs(diff(rx) ?? 99) < 0.2) {
          if (!out.some((p) => Math.abs(p.x - rx) < dx * 1.5)) {
            out.push({ x: rx, y: ry });
          }
        }
      }
    }
    prevX = curX;
    prevD = curD;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Shared 1:1 declarative vector graph scene (SVG & jsPDF)                    */
/* -------------------------------------------------------------------------- */

export interface GraphScenePoint {
  x: number;
  y: number;
}

export interface GraphSceneRect {
  kind: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface GraphSceneLine {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
  dashed?: boolean;
}

export interface GraphScenePolygon {
  kind: 'polygon';
  points: GraphScenePoint[];
  fill: string;
}

export interface GraphScenePolyline {
  kind: 'polyline';
  points: GraphScenePoint[];
  stroke: string;
  strokeWidth: number;
  dashed?: boolean;
}

export interface GraphSceneCircle {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface GraphSceneText {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  align?: 'left' | 'center' | 'right';
  color: string;
  italic?: boolean;
  fontSize: number;
}

export type GraphScenePrimitive =
  | GraphSceneRect
  | GraphSceneLine
  | GraphScenePolygon
  | GraphScenePolyline
  | GraphSceneCircle
  | GraphSceneText;

export interface GraphScene {
  width: number;
  height: number;
  plotBox: { x: number; y: number; w: number; h: number };
  primitives: GraphScenePrimitive[];
}

const COLOR_MAP: Record<'black' | 'navy' | 'muted', string> = {
  black: '#18181B',
  navy: '#1D3557',
  muted: '#52525B',
};

function fmtTick(v: number): string {
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  return v.toFixed(1).replace(/\.0$/, '');
}

/**
 * Generates a normalized declarative vector scene (`140 × 105`) shared 1:1
 * between `QuestionGraphSvg` (browser preview/gallery) and `pdfGraph.ts` (jsPDF).
 */
export function buildGraphScene(graph: QuestionGraph): GraphScene {
  const padL = 13;
  const padR = 9;
  const padT = 8;
  const padB = 12;
  const plotX = padL;
  const plotY = padT;
  const plotW = GRAPH_VIEWBOX_W - padL - padR;
  const plotH = GRAPH_VIEWBOX_H - padT - padB;

  const xMin = graph.xMin;
  const xMax = graph.xMax > xMin ? graph.xMax : xMin + 10;
  const yMin = graph.yMin;
  const yMax = graph.yMax > yMin ? graph.yMax : yMin + 10;
  const xRange = xMax - xMin;
  const yRange = yMax - yMin;

  const toSx = (wx: number) => plotX + ((wx - xMin) / xRange) * plotW;
  const toSy = (wy: number) => plotY + ((yMax - wy) / yRange) * plotH;
  const clampY = (sy: number) => Math.max(plotY, Math.min(plotY + plotH, sy));

  const p: GraphScenePrimitive[] = [];

  // 1) Crisp white plot background
  p.push({
    kind: 'rect',
    x: plotX,
    y: plotY,
    w: plotW,
    h: plotH,
    fill: '#FFFFFF',
    stroke: '#D4D4D8',
    strokeWidth: 0.45,
  });

  // 2) Subtle gridlines
  const xStep = graph.xStep > 0 ? graph.xStep : 1;
  const yStep = graph.yStep > 0 ? graph.yStep : 1;
  const maxTicks = 24;
  const safeXStep = xRange / xStep > maxTicks ? Math.ceil(xRange / 10) : xStep;
  const safeYStep = yRange / yStep > maxTicks ? Math.ceil(yRange / 10) : yStep;

  if (graph.showGrid !== false) {
    const startX = Math.ceil(xMin / safeXStep) * safeXStep;
    for (let wx = startX; wx <= xMax + 1e-6; wx += safeXStep) {
      const sx = toSx(wx);
      p.push({ kind: 'line', x1: sx, y1: plotY, x2: sx, y2: plotY + plotH, stroke: '#E4E4E7', strokeWidth: 0.4 });
    }
    const startY = Math.ceil(yMin / safeYStep) * safeYStep;
    for (let wy = startY; wy <= yMax + 1e-6; wy += safeYStep) {
      const sy = toSy(wy);
      p.push({ kind: 'line', x1: plotX, y1: sy, x2: plotX + plotW, y2: sy, stroke: '#E4E4E7', strokeWidth: 0.4 });
    }
  }

  // 3) Shaded integral area under curve (drawn behind axes & curve for clean print look)
  if (graph.shadedArea && graph.curves[graph.shadedArea.curveIndex]) {
    const curve = graph.curves[graph.shadedArea.curveIndex];
    const lo = Math.max(xMin, Math.min(graph.shadedArea.a, graph.shadedArea.b));
    const hi = Math.min(xMax, Math.max(graph.shadedArea.a, graph.shadedArea.b));
    if (hi > lo) {
      const steps = 64;
      const dx = (hi - lo) / steps;
      const poly: GraphScenePoint[] = [];
      const baseSy = clampY(toSy(0));
      poly.push({ x: toSx(lo), y: baseSy });
      for (let i = 0; i <= steps; i += 1) {
        const wx = lo + i * dx;
        const wy = evaluateGraphExpression(curve.expression, wx);
        if (wy !== null && Number.isFinite(wy)) {
          poly.push({ x: toSx(wx), y: clampY(toSy(wy)) });
        }
      }
      poly.push({ x: toSx(hi), y: baseSy });
      if (poly.length >= 3) {
        p.push({ kind: 'polygon', points: poly, fill: '#E2E8F0' });
        // Vertical boundary dashes at a and b
        const ya = evaluateGraphExpression(curve.expression, lo);
        const yb = evaluateGraphExpression(curve.expression, hi);
        if (ya !== null) {
          p.push({
            kind: 'line',
            x1: toSx(lo),
            y1: baseSy,
            x2: toSx(lo),
            y2: clampY(toSy(ya)),
            stroke: '#1D3557',
            strokeWidth: 0.55,
            dashed: true,
          });
        }
        if (yb !== null) {
          p.push({
            kind: 'line',
            x1: toSx(hi),
            y1: baseSy,
            x2: toSx(hi),
            y2: clampY(toSy(yb)),
            stroke: '#1D3557',
            strokeWidth: 0.55,
            dashed: true,
          });
        }
      }
    }
  }

  // 4) Cartesian axes + arrowheads
  const xAxisVisible = yMin <= 0 && yMax >= 0;
  const yAxisVisible = xMin <= 0 && xMax >= 0;
  const axisSy = xAxisVisible ? toSy(0) : plotY + plotH;
  const axisSx = yAxisVisible ? toSx(0) : plotX;

  if (graph.showAxes !== false) {
    if (xAxisVisible) {
      p.push({
        kind: 'line',
        x1: plotX,
        y1: axisSy,
        x2: plotX + plotW,
        y2: axisSy,
        stroke: '#18181B',
        strokeWidth: 0.75,
      });
      // Right arrowhead
      p.push({
        kind: 'polygon',
        points: [
          { x: plotX + plotW + 1.8, y: axisSy },
          { x: plotX + plotW - 1.4, y: axisSy - 1.4 },
          { x: plotX + plotW - 1.4, y: axisSy + 1.4 },
        ],
        fill: '#18181B',
      });
    }
    if (yAxisVisible) {
      p.push({
        kind: 'line',
        x1: axisSx,
        y1: plotY + plotH,
        x2: axisSx,
        y2: plotY,
        stroke: '#18181B',
        strokeWidth: 0.75,
      });
      // Top arrowhead
      p.push({
        kind: 'polygon',
        points: [
          { x: axisSx, y: plotY - 1.8 },
          { x: axisSx - 1.4, y: plotY + 1.4 },
          { x: axisSx + 1.4, y: plotY + 1.4 },
        ],
        fill: '#18181B',
      });
    }
  }

  // 5) Tick marks & numbers
  if (graph.showNumbers !== false) {
    const startX = Math.ceil(xMin / safeXStep) * safeXStep;
    const xLabelY = xAxisVisible
      ? Math.min(plotY + plotH + 4.5, axisSy + 4.6)
      : plotY + plotH + 4.6;
    for (let wx = startX; wx <= xMax + 1e-6; wx += safeXStep) {
      if (Math.abs(wx) < 1e-6 && yAxisVisible) continue;
      const sx = toSx(wx);
      if (sx < plotX + 1 || sx > plotX + plotW - 1) continue;
      if (xAxisVisible && graph.showAxes !== false) {
        p.push({ kind: 'line', x1: sx, y1: axisSy - 1.0, x2: sx, y2: axisSy + 1.0, stroke: '#18181B', strokeWidth: 0.55 });
      }
      p.push({
        kind: 'text',
        x: sx,
        y: xLabelY,
        text: fmtTick(wx),
        align: 'center',
        color: '#52525B',
        fontSize: 3.9,
      });
    }

    const startY = Math.ceil(yMin / safeYStep) * safeYStep;
    const yLabelX = yAxisVisible ? Math.max(plotX - 1.8, axisSx - 1.8) : plotX - 1.8;
    for (let wy = startY; wy <= yMax + 1e-6; wy += safeYStep) {
      if (Math.abs(wy) < 1e-6 && xAxisVisible) continue;
      const sy = toSy(wy);
      if (sy < plotY + 1 || sy > plotY + plotH - 1) continue;
      if (yAxisVisible && graph.showAxes !== false) {
        p.push({ kind: 'line', x1: axisSx - 1.0, y1: sy, x2: axisSx + 1.0, y2: sy, stroke: '#18181B', strokeWidth: 0.55 });
      }
      p.push({
        kind: 'text',
        x: yLabelX,
        y: sy + 1.3,
        text: fmtTick(wy),
        align: 'right',
        color: '#52525B',
        fontSize: 3.9,
      });
    }
  }

  // 6) Axis labels x, y
  if (graph.showLabels !== false && graph.showAxes !== false) {
    if (xAxisVisible) {
      p.push({
        kind: 'text',
        x: plotX + plotW + 3.8,
        y: axisSy + 1.4,
        text: 'x',
        align: 'left',
        color: '#18181B',
        italic: true,
        fontSize: 5.0,
      });
    }
    if (yAxisVisible) {
      p.push({
        kind: 'text',
        x: axisSx,
        y: plotY - 3.0,
        text: 'y',
        align: 'center',
        color: '#18181B',
        italic: true,
        fontSize: 5.0,
      });
    }
  }

  // 7) Sampled curves with vertical-asymptote split and exact border interpolation
  const sampleCount = 280;
  const dx = xRange / sampleCount;
  const jumpThreshold = yRange * 0.85;

  for (const curve of graph.curves) {
    if (!curve.expression.trim()) continue;
    const stroke = COLOR_MAP[curve.color ?? 'black'] ?? '#18181B';
    const dashed = curve.style === 'dashed';

    const vertExpr = extractVerticalLineExpr(curve.expression);
    if (vertExpr !== null) {
      const x0 = evaluateGraphExpression(vertExpr, 0);
      if (x0 !== null && Number.isFinite(x0) && x0 >= xMin - 1e-6 && x0 <= xMax + 1e-6) {
        const sx = toSx(x0);
        p.push({
          kind: 'polyline',
          points: [
            { x: sx, y: toSy(yMax) },
            { x: sx, y: toSy(yMin) },
          ],
          stroke,
          strokeWidth: 1.1,
          dashed,
        });
      }
      continue;
    }

    let segment: GraphScenePoint[] = [];
    let prevWx: number | null = null;
    let prevWy: number | null = null;

    const flush = () => {
      if (segment.length >= 2) {
        p.push({ kind: 'polyline', points: segment, stroke, strokeWidth: 1.1, dashed });
      }
      segment = [];
    };

    const crossY = (x0: number, y0: number, x1: number, y1: number, bound: number): GraphScenePoint => {
      const t = (bound - y0) / (y1 - y0);
      return { x: toSx(x0 + t * (x1 - x0)), y: toSy(bound) };
    };

    for (let i = 0; i <= sampleCount; i += 1) {
      const wx = xMin + i * dx;
      const wy = evaluateGraphExpression(curve.expression, wx);
      if (wy === null || !Number.isFinite(wy)) {
        flush();
        prevWx = null;
        prevWy = null;
        continue;
      }
      const inRange = wy >= yMin && wy <= yMax;
      const isJump = prevWy !== null && Math.abs(wy - prevWy) > jumpThreshold;
      if (isJump) {
        flush();
        if (inRange) segment.push({ x: toSx(wx), y: toSy(wy) });
        prevWx = wx;
        prevWy = wy;
        continue;
      }

      if (prevWx !== null && prevWy !== null) {
        const prevIn = prevWy >= yMin && prevWy <= yMax;
        if (prevIn && !inRange) {
          const bound = wy > yMax ? yMax : yMin;
          segment.push(crossY(prevWx, prevWy, wx, wy, bound));
          flush();
          prevWx = wx;
          prevWy = wy;
          continue;
        }
        if (!prevIn && inRange) {
          const bound = prevWy > yMax ? yMax : yMin;
          segment.push(crossY(prevWx, prevWy, wx, wy, bound));
        }
      }

      if (inRange) {
        segment.push({ x: toSx(wx), y: toSy(wy) });
      }
      prevWx = wx;
      prevWy = wy;
    }
    flush();
  }

  // 8) Tangent line + point of tangency
  if (graph.tangentLine && graph.curves[graph.tangentLine.curveIndex]) {
    const curve = graph.curves[graph.tangentLine.curveIndex];
    const x0 = graph.tangentLine.x0;
    const y0 = evaluateGraphExpression(curve.expression, x0);
    const m = approximateDerivative(curve.expression, x0);
    if (y0 !== null && m !== null && Number.isFinite(m)) {
      const pts: GraphScenePoint[] = [];
      const steps = 80;
      const step = xRange / steps;
      for (let i = 0; i <= steps; i += 1) {
        const wx = xMin + i * step;
        const wy = y0 + m * (wx - x0);
        if (wy >= yMin && wy <= yMax) {
          pts.push({ x: toSx(wx), y: toSy(wy) });
        }
      }
      if (pts.length >= 2) {
        p.push({
          kind: 'polyline',
          points: pts,
          stroke: '#1D3557',
          strokeWidth: 0.85,
          dashed: true,
        });
      }
      if (x0 >= xMin && x0 <= xMax && y0 >= yMin && y0 <= yMax) {
        p.push({
          kind: 'circle',
          cx: toSx(x0),
          cy: toSy(y0),
          r: 1.65,
          fill: '#1D3557',
          stroke: '#FFFFFF',
          strokeWidth: 0.4,
        });
      }
    }
  }

  // 9) Automatic intersection markers for systems of equations
  if (graph.autoIntersections && graph.curves.length >= 2) {
    const hits = findCurveIntersections(
      graph.curves[0].expression,
      graph.curves[1].expression,
      xMin,
      xMax
    );
    for (const hit of hits) {
      if (hit.y < yMin || hit.y > yMax) continue;
      const cx = toSx(hit.x);
      const cy = toSy(hit.y);
      p.push({
        kind: 'circle',
        cx,
        cy,
        r: 1.7,
        fill: '#1D3557',
        stroke: '#FFFFFF',
        strokeWidth: 0.45,
      });
    }
  }

  // 10) Custom plotted points (supports solid or hollow removable-discontinuity circles)
  if (graph.points) {
    for (const pt of graph.points) {
      const py =
        typeof pt.y === 'number' && Number.isFinite(pt.y)
          ? pt.y
          : graph.curves[0]
            ? evaluateGraphExpression(graph.curves[0].expression, pt.x)
            : null;
      if (py === null || !Number.isFinite(py)) continue;
      if (pt.x < xMin || pt.x > xMax || py < yMin || py > yMax) continue;
      const cx = toSx(pt.x);
      const cy = toSy(py);
      p.push({
        kind: 'circle',
        cx,
        cy,
        r: 1.75,
        fill: pt.hollow ? '#FFFFFF' : '#18181B',
        stroke: '#18181B',
        strokeWidth: 0.85,
      });
      if (pt.label?.trim()) {
        p.push({
          kind: 'text',
          x: cx + 2.8,
          y: cy - 2.2,
          text: pt.label.trim(),
          align: 'left',
          color: '#18181B',
          italic: true,
          fontSize: 4.1,
        });
      }
    }
  }

  // 11) Compact top-right legend with clean white backing so curves never clash with text
  const labeledCurves = graph.curves.filter((c) => c.label?.trim());
  if (labeledCurves.length > 0) {
    const lineH = 4.6;
    const maxChars = Math.max(...labeledCurves.map((c) => c.label!.trim().length));
    const boxW = Math.min(plotW - 6, Math.max(12, maxChars * 1.95 + 3.2));
    const boxH = labeledCurves.length * lineH + 2.0;
    const boxX = plotX + plotW - boxW - 1.2;
    const boxY = plotY + 1.2;
    p.push({
      kind: 'rect',
      x: boxX,
      y: boxY,
      w: boxW,
      h: boxH,
      fill: '#FFFFFF',
      stroke: '#E4E4E7',
      strokeWidth: 0.3,
    });
    let ly = boxY + 4.0;
    for (const c of labeledCurves) {
      const stroke = COLOR_MAP[c.color ?? 'black'] ?? '#18181B';
      p.push({
        kind: 'text',
        x: boxX + boxW - 1.6,
        y: ly,
        text: c.label!.trim(),
        align: 'right',
        color: stroke,
        italic: true,
        fontSize: 3.9,
      });
      ly += lineH;
    }
  }

  return {
    width: GRAPH_VIEWBOX_W,
    height: GRAPH_VIEWBOX_H,
    plotBox: { x: plotX, y: plotY, w: plotW, h: plotH },
    primitives: p,
  };
}
