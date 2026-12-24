import type { GraphCurve, GraphPoint, MathNode, QuestionGraph, SlotConfig } from '../types/exam';
import { collectSlots, createSlotNode, makeNodeId } from './mathAst';
import {
  approximateDerivative,
  evaluateGraphExpression,
  extractVerticalLineExpr,
  findCurveIntersections,
  isValidGraphExpression,
} from './graphEngine';

/**
 * Maps each slot's uppercase label (e.g. "A", "B") to its concrete numeric value
 * drawn for the current exam version.
 */
export function buildSlotLabelMap(
  expression: MathNode[],
  slotValuesById: Record<string, number>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of collectSlots(expression)) {
    const val = slotValuesById[s.id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[s.label] = val;
    }
  }
  return out;
}

/**
 * Extracts a unique ordered list of available slot labels from an expression.
 */
export function getAvailableSlotLabels(expression: MathNode[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of collectSlots(expression)) {
    if (!seen.has(s.label)) {
      seen.add(s.label);
      out.push(s.label);
    }
  }
  return out;
}

/**
 * Formats a concrete number cleanly for display inside graph legends and captions.
 */
function fmtVal(n: number): string {
  if (Math.abs(n) < 1e-9) return '0';
  if (Math.abs(n - Math.round(n)) < 1e-6) return String(Math.round(n));
  return Number(n.toFixed(2)).toString();
}

function isSimpleAtom(nodes: MathNode[]): boolean {
  if (nodes.length !== 1) return false;
  const n = nodes[0];
  return n.type === 'number' || n.type === 'var' || n.type === 'slot';
}

function needsMulBefore(prev: MathNode | null, next: MathNode): boolean {
  if (!prev) return false;
  if (prev.type === 'op' || next.type === 'op') return false;
  return true;
}

/**
 * Converts an Atenea structural AST into safe graph parser syntax while preserving
 * parametric slot labels (A, B, C, ...) so they can be substituted per exam version.
 */
export function astToGraphExpression(nodes: MathNode[], independentVar = 'x'): string {
  const parts: string[] = [];
  let prev: MathNode | null = null;

  for (const n of nodes) {
    if (needsMulBefore(prev, n)) {
      parts.push('*');
    }

    switch (n.type) {
      case 'slot':
        parts.push(n.label);
        break;
      case 'number':
        parts.push(n.value.trim());
        break;
      case 'var': {
        const sym = n.symbol;
        if (sym === independentVar) parts.push('x');
        else if (sym === 'π') parts.push('pi');
        else if (sym === 'e') parts.push('e');
        else parts.push(sym);
        break;
      }
      case 'op': {
        const sym = n.symbol;
        if (sym === '−' || sym === '-') parts.push(' - ');
        else if (sym === '+') parts.push(' + ');
        else if (sym === '×' || sym === '·' || sym === '*') parts.push('*');
        else if (sym === '÷' || sym === '/') parts.push('/');
        else parts.push(` ${sym} `);
        break;
      }
      case 'fraction': {
        const num = astToGraphExpression(n.num, independentVar) || '1';
        const den = astToGraphExpression(n.den, independentVar) || '1';
        const numWrap = isSimpleAtom(n.num) ? num : `(${num})`;
        const denWrap = isSimpleAtom(n.den) ? den : `(${den})`;
        parts.push(`${numWrap}/${denWrap}`);
        break;
      }
      case 'power': {
        const base = astToGraphExpression(n.base, independentVar) || 'x';
        const exp = astToGraphExpression(n.exp, independentVar) || '1';
        const baseWrap = isSimpleAtom(n.base) ? base : `(${base})`;
        const expWrap = isSimpleAtom(n.exp) ? exp : `(${exp})`;
        parts.push(`${baseWrap}^${expWrap}`);
        break;
      }
      case 'sqrt': {
        const rad = astToGraphExpression(n.radicand, independentVar) || 'x';
        if (n.index && n.index.length > 0) {
          const idx = astToGraphExpression(n.index, independentVar) || '2';
          parts.push(`(${rad})^(1/(${idx}))`);
        } else {
          parts.push(`sqrt(${rad})`);
        }
        break;
      }
      case 'parens': {
        const inner = astToGraphExpression(n.content, independentVar);
        parts.push(n.style === '||' ? `|${inner}|` : `(${inner})`);
        break;
      }
      case 'trig': {
        const arg = astToGraphExpression(n.arg, independentVar) || 'x';
        parts.push(`${n.fn}(${arg})`);
        break;
      }
      case 'log': {
        const arg = astToGraphExpression(n.arg, independentVar) || 'x';
        if (n.kind === 'ln') {
          parts.push(`ln(${arg})`);
        } else if (n.base && n.base.length > 0) {
          const base = astToGraphExpression(n.base, independentVar) || '10';
          parts.push(`(ln(${arg})/ln(${base}))`);
        } else {
          parts.push(`log(${arg})`);
        }
        break;
      }
      case 'integral': {
        parts.push(astToGraphExpression(n.integrand, n.variable));
        break;
      }
      case 'derivative': {
        parts.push(astToGraphExpression(n.expr, n.variable));
        break;
      }
      case 'limit': {
        parts.push(astToGraphExpression(n.expr, n.variable));
        break;
      }
      default:
        break;
    }

    prev = n;
  }

  return parts.join('').replace(/\s+/g, ' ').trim();
}

const PREV_BOUNDARY_CHAR = /[A-Za-z0-9_]/;
const NEXT_BOUNDARY_CHAR_SUB = /[A-Za-z0-9_₁₂₃₄₀]/;
const NEXT_BOUNDARY_CHAR = /[A-Za-z0-9_]/;

/**
 * Replaces standalone identifier tokens without using regex lookbehind (`(?<!...)`),
 * ensuring full compatibility with Safari < 16.4 and older WebViews.
 */
function replaceBoundaryTokens(
  raw: string,
  tokens: string[],
  replacer: (token: string) => string,
  allowSubscriptAfter = true
): string {
  if (!raw || tokens.length === 0) return raw;
  const sorted = [...tokens].sort((a, b) => b.length - a.length);
  const nextCharRe = allowSubscriptAfter ? NEXT_BOUNDARY_CHAR_SUB : NEXT_BOUNDARY_CHAR;
  let out = '';
  let i = 0;

  while (i < raw.length) {
    const prevOk = i === 0 || !PREV_BOUNDARY_CHAR.test(raw[i - 1]);
    if (prevOk) {
      let matched: string | null = null;
      for (const tok of sorted) {
        if (tok && raw.startsWith(tok, i)) {
          const endIdx = i + tok.length;
          const nextOk = endIdx >= raw.length || !nextCharRe.test(raw[endIdx]);
          if (nextOk) {
            matched = tok;
            break;
          }
        }
      }
      if (matched) {
        out += replacer(matched);
        i += matched.length;
        continue;
      }
    }
    out += raw[i];
    i += 1;
  }

  return out;
}

function hasBoundaryToken(raw: string, tokens: string[], allowSubscriptAfter = true): boolean {
  if (!raw || tokens.length === 0) return false;
  const sorted = [...tokens].sort((a, b) => b.length - a.length);
  const nextCharRe = allowSubscriptAfter ? NEXT_BOUNDARY_CHAR_SUB : NEXT_BOUNDARY_CHAR;

  for (let i = 0; i < raw.length; i += 1) {
    const prevOk = i === 0 || !PREV_BOUNDARY_CHAR.test(raw[i - 1]);
    if (!prevOk) continue;
    for (const tok of sorted) {
      if (tok && raw.startsWith(tok, i)) {
        const endIdx = i + tok.length;
        const nextOk = endIdx >= raw.length || !nextCharRe.test(raw[endIdx]);
        if (nextOk) return true;
      }
    }
  }
  return false;
}

/**
 * Safely substitutes uppercase slot labels (A, B, C, ...) inside a graph expression string.
 * Wraps negative numbers in parentheses so e.g. A^2 with A = -3 evaluates to 9.
 * Uses case-sensitive word boundaries so lowercase function names (sin, cos, abs, ln, x) are never touched.
 */
export function substituteSlotsInGraphExpression(
  raw: string,
  slotLabelMap: Record<string, number>
): string {
  const keys = Object.keys(slotLabelMap);
  if (keys.length === 0) return raw;
  return replaceBoundaryTokens(raw, keys, (match) => {
    const val = slotLabelMap[match];
    if (val === undefined || !Number.isFinite(val)) return match;
    return val < 0 ? `(${fmtVal(val)})` : fmtVal(val);
  });
}

/**
 * Substitutes `{A}` placeholders (and standalone slot tokens matching `slotLabelMap`)
 * inside legend labels and captions, then cleans simple algebraic formatting.
 */
export function substituteSlotsInGraphLabel(
  raw: string,
  slotLabelMap: Record<string, number>
): string {
  if (!raw) return '';
  let out = raw;
  const keys = Object.keys(slotLabelMap).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    const val = slotLabelMap[k];
    if (val === undefined || !Number.isFinite(val)) continue;
    const str = fmtVal(val);
    out = out.replace(new RegExp(`\\{${k}\\}`, 'g'), str);
  }
  if (keys.length > 0) {
    out = replaceBoundaryTokens(out, keys, (match) => {
      const val = slotLabelMap[match];
      if (val === undefined || !Number.isFinite(val)) return match;
      return fmtVal(val);
    });
  }
  // Light cosmetic polish for legend expressions
  out = out
    .replace(/\+\s*-(\d)/g, '− $1')
    .replace(/-\s*-(\d)/g, '+ $1')
    .replace(/\*\s*x/g, 'x')
    .replace(/\*\s*\(/g, '(')
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³');
  return out;
}

/**
 * Checks whether a raw graph curve expression is syntactically valid once
 * any available slot labels (A, B, ...) are replaced with safe sample numbers.
 */
export function isValidLinkedGraphExpression(
  raw: string,
  availableLabels: string[]
): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (isValidGraphExpression(trimmed)) return true;
  if (availableLabels.length === 0) return false;
  const sampleMap: Record<string, number> = {};
  availableLabels.forEach((lbl, idx) => {
    sampleMap[lbl] = idx + 2;
  });
  const substituted = substituteSlotsInGraphExpression(trimmed, sampleMap);
  return isValidGraphExpression(substituted);
}

/**
 * Attempts to parse a single AST limit node list into either a slot label or a fixed number.
 */
function extractBoundRef(nodes: MathNode[]): { value: number; slot?: string } {
  if (nodes.length === 1) {
    const n = nodes[0];
    if (n.type === 'slot') return { value: 0, slot: n.label };
    if (n.type === 'number') {
      const parsed = Number(n.value.trim());
      if (Number.isFinite(parsed)) return { value: parsed };
    }
    if (n.type === 'var' && n.symbol === 'π') return { value: Math.PI };
    if (n.type === 'var' && n.symbol === 'e') return { value: Math.E };
  }
  // Check leading minus + number (e.g. -2)
  if (
    nodes.length === 2 &&
    nodes[0].type === 'op' &&
    (nodes[0].symbol === '−' || nodes[0].symbol === '-') &&
    nodes[1].type === 'number'
  ) {
    const parsed = Number(nodes[1].value.trim());
    if (Number.isFinite(parsed)) return { value: -parsed };
  }
  // Try evaluating constant expression without slots
  const exprStr = astToGraphExpression(nodes, 'x');
  const val = exprStr ? evaluateGraphExpression(exprStr, 0) : null;
  if (val !== null && Number.isFinite(val)) return { value: val };
  return { value: 0 };
}

interface SymLinear {
  ax: string;
  by: string;
  c: string;
}

function isZeroSym(s: string): boolean {
  return s === '0';
}

function needsTopLevelParens(s: string): boolean {
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (ch === '+' || (ch === '-' && i > 0))) {
      return true;
    }
  }
  return false;
}

function wrapSym(s: string): string {
  return needsTopLevelParens(s) ? `(${s})` : s;
}

function wrapSymDiv(s: string): string {
  if (s.includes('/') || needsTopLevelParens(s) || (s.startsWith('-') && s.length > 1)) {
    return `(${s})`;
  }
  return s;
}

function symNegate(s: string): string {
  if (s === '0') return '0';
  if (s.startsWith('-') && !needsTopLevelParens(s.slice(1))) {
    const rest = s.slice(1);
    if (rest.startsWith('(') && rest.endsWith(')')) return rest.slice(1, -1);
    return rest;
  }
  return needsTopLevelParens(s) ? `-(${s})` : `-${s}`;
}

function symAddStr(a: string, b: string, sign: 1 | -1): string {
  if (b === '0') return a;
  if (a === '0') return sign === 1 ? b : symNegate(b);
  const rhs = sign === 1 ? b : symNegate(b);
  if (rhs === '0') return a;
  if (rhs.startsWith('-') && !needsTopLevelParens(rhs.slice(1))) {
    return `${a} - ${rhs.slice(1)}`;
  }
  return `${a} + ${rhs}`;
}

function symMulStr(a: string, b: string): string {
  if (a === '0' || b === '0') return '0';
  if (a === '1') return b;
  if (b === '1') return a;
  if (a === '-1') return symNegate(b);
  if (b === '-1') return symNegate(a);
  return `${wrapSym(a)}*${wrapSym(b)}`;
}

function symDivStr(a: string, b: string): string {
  if (a === '0') return '0';
  if (b === '1') return a;
  if (b === '-1') return symNegate(a);
  return `${wrapSym(a)}/${wrapSymDiv(b)}`;
}

function symAddLin(a: SymLinear, b: SymLinear, sign: 1 | -1): SymLinear {
  return {
    ax: symAddStr(a.ax, b.ax, sign),
    by: symAddStr(a.by, b.by, sign),
    c: symAddStr(a.c, b.c, sign),
  };
}

function symScaleLin(lin: SymLinear, scalar: string): SymLinear {
  return {
    ax: symMulStr(lin.ax, scalar),
    by: symMulStr(lin.by, scalar),
    c: symMulStr(lin.c, scalar),
  };
}

function symDivideLin(lin: SymLinear, divisor: string): SymLinear {
  return {
    ax: symDivStr(lin.ax, divisor),
    by: symDivStr(lin.by, divisor),
    c: symDivStr(lin.c, divisor),
  };
}

/**
 * Recursively converts an AST node list into a symbolic linear form `ax*x + by*y + c`
 * while preserving parametric slot labels (A, B, C, ...).
 * Supports parentheses, fractions, unary signs, explicit or implicit multiplication,
 * and rejects non-linear terms or extra unknown variables (e.g. `z`).
 */
function nodesToSymbolicLinear(nodes: MathNode[]): SymLinear | null {
  type LTok = { kind: 'lin'; lin: SymLinear } | { kind: 'op'; op: string };
  const tokens: LTok[] = [];
  let prevWasExpr = false;

  const nodeToLin = (n: MathNode): SymLinear | null => {
    switch (n.type) {
      case 'number': {
        const val = n.value.trim();
        if (!val) return null;
        return { ax: '0', by: '0', c: val };
      }
      case 'slot':
        return { ax: '0', by: '0', c: n.label };
      case 'var': {
        if (n.symbol === 'x') return { ax: '1', by: '0', c: '0' };
        if (n.symbol === 'y') return { ax: '0', by: '1', c: '0' };
        if (n.symbol === 'π') return { ax: '0', by: '0', c: 'pi' };
        if (n.symbol === 'e') return { ax: '0', by: '0', c: 'e' };
        return null; // Unsupported unknown such as z
      }
      case 'parens':
        if (n.style === '||') return null;
        return nodesToSymbolicLinear(n.content);
      case 'fraction': {
        const num = nodesToSymbolicLinear(n.num);
        const den = nodesToSymbolicLinear(n.den);
        if (!num || !den || !isZeroSym(den.ax) || !isZeroSym(den.by) || isZeroSym(den.c)) {
          return null;
        }
        return symDivideLin(num, den.c);
      }
      case 'power': {
        const exp = nodesToSymbolicLinear(n.exp);
        if (!exp || !isZeroSym(exp.ax) || !isZeroSym(exp.by)) return null;
        if (exp.c === '0') return { ax: '0', by: '0', c: '1' };
        if (exp.c === '1') return nodesToSymbolicLinear(n.base);
        const base = nodesToSymbolicLinear(n.base);
        if (!base || !isZeroSym(base.ax) || !isZeroSym(base.by)) return null;
        return { ax: '0', by: '0', c: `${wrapSym(base.c)}^${wrapSym(exp.c)}` };
      }
      default:
        return null;
    }
  };

  for (const n of nodes) {
    if (n.type === 'op') {
      const sym = n.symbol;
      if (
        sym === '+' ||
        sym === '−' ||
        sym === '-' ||
        sym === '×' ||
        sym === '·' ||
        sym === '*' ||
        sym === '÷' ||
        sym === '/'
      ) {
        tokens.push({
          kind: 'op',
          op:
            sym === '−'
              ? '-'
              : sym === '×' || sym === '·'
                ? '*'
                : sym === '÷'
                  ? '/'
                  : sym,
        });
        prevWasExpr = false;
        continue;
      }
      return null;
    }
    const lin = nodeToLin(n);
    if (!lin) return null;
    if (prevWasExpr) tokens.push({ kind: 'op', op: '*' });
    tokens.push({ kind: 'lin', lin });
    prevWasExpr = true;
  }

  if (tokens.length === 0) return null;
  let pos = 0;

  const parseUnary = (): SymLinear | null => {
    const tok = tokens[pos];
    if (!tok) return null;
    if (tok.kind === 'op' && (tok.op === '+' || tok.op === '-')) {
      pos += 1;
      const inner = parseUnary();
      if (!inner) return null;
      return tok.op === '-' ? symScaleLin(inner, '-1') : inner;
    }
    if (tok.kind === 'lin') {
      pos += 1;
      return tok.lin;
    }
    return null;
  };

  const parseTerm = (): SymLinear | null => {
    let left = parseUnary();
    if (!left) return null;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.kind !== 'op' || (tok.op !== '*' && tok.op !== '/')) break;
      pos += 1;
      const right = parseUnary();
      if (!right) return null;
      const leftConst = isZeroSym(left.ax) && isZeroSym(left.by);
      const rightConst = isZeroSym(right.ax) && isZeroSym(right.by);
      if (tok.op === '/') {
        if (!rightConst || isZeroSym(right.c)) return null;
        left = symDivideLin(left, right.c);
      } else if (leftConst) {
        left = symScaleLin(right, left.c);
      } else if (rightConst) {
        left = symScaleLin(left, right.c);
      } else {
        return null;
      }
    }
    return left;
  };

  let left = parseTerm();
  if (!left) return null;
  while (pos < tokens.length) {
    const tok = tokens[pos];
    if (tok.kind === 'op' && (tok.op === '+' || tok.op === '-')) {
      pos += 1;
      const right = parseTerm();
      if (!right) return null;
      left = symAddLin(left, right, tok.op === '+' ? 1 : -1);
    } else {
      return null;
    }
  }
  return left;
}

function isEffectivelyZeroSym(s: string): boolean {
  if (s === '0') return true;
  if (/[A-Z]/.test(s)) return false;
  const val = evaluateGraphExpression(s, 0);
  return val !== null && Math.abs(val) < 1e-9;
}

/**
 * Solves a linear equation AST (`lhs = rhs`) into either `y = expr(x)` (returning `expr`)
 * or a vertical line `x = constExpr`, preserving parametric slot labels (A, B, C, ...).
 */
export function solveLinearEqForY(eqNodes: MathNode[]): string | null {
  const eqIdx = eqNodes.findIndex((n) => n.type === 'op' && n.symbol === '=');
  if (eqIdx <= 0 || eqIdx >= eqNodes.length - 1) return null;
  const lhs = eqNodes.slice(0, eqIdx);
  const rhs = eqNodes.slice(eqIdx + 1);
  if (rhs.some((n) => n.type === 'op' && n.symbol === '=')) return null;

  // Fast path: explicit `y = expr(x)` with no y on RHS
  if (lhs.length === 1 && lhs[0].type === 'var' && lhs[0].symbol === 'y') {
    const rightStr = astToGraphExpression(rhs, 'x');
    if (rightStr && !/\by\b/.test(rightStr) && !/\bz\b/.test(rightStr)) return rightStr;
  }

  const L = nodesToSymbolicLinear(lhs);
  const R = nodesToSymbolicLinear(rhs);
  if (!L || !R) return null;

  // diff = L - R => ax*x + by*y + c = 0
  const diff = symAddLin(L, R, -1);

  if (!isEffectivelyZeroSym(diff.by)) {
    const negAx = symNegate(diff.ax);
    const negC = symNegate(diff.c);
    const xTerm =
      isEffectivelyZeroSym(negAx)
        ? ''
        : negAx === '1'
          ? 'x'
          : negAx === '-1'
            ? '-x'
            : `${wrapSym(negAx)}*x`;

    let numerator: string;
    if (!xTerm) {
      numerator = negC;
    } else if (isEffectivelyZeroSym(negC)) {
      numerator = xTerm;
    } else if (negC.startsWith('-') && !needsTopLevelParens(negC.slice(1))) {
      numerator = `${xTerm} - ${negC.slice(1)}`;
    } else {
      numerator = `${xTerm} + ${negC}`;
    }

    if (diff.by === '1') return numerator;
    if (diff.by === '-1') return symNegate(numerator);
    return `${wrapSym(numerator)}/${wrapSymDiv(diff.by)}`;
  }

  if (!isEffectivelyZeroSym(diff.ax)) {
    const negC = symNegate(diff.c);
    return `x = ${symDivStr(negC, diff.ax)}`;
  }

  return null;
}

/**
 * Formats an equation AST concisely for graph legends (`2x + {B}y = {C}`),
 * preserving `{A}` slot placeholders so legends update per exam version.
 */
function astToPrettyEquationLabel(eqNodes: MathNode[], varLabels: string[]): string {
  const parts: string[] = [];
  let prev: MathNode | null = null;

  const renderSub = (list: MathNode[]): string => {
    const out: string[] = [];
    let p: MathNode | null = null;
    for (const n of list) {
      if (p && p.type !== 'op' && n.type !== 'op') {
        const implicitOk =
          (n.type === 'var' || n.type === 'parens') &&
          (p.type === 'number' || p.type === 'slot' || p.type === 'fraction' || p.type === 'parens');
        if (!implicitOk) out.push('·');
      }
      if (n.type === 'slot') out.push(`{${n.label}}`);
      else if (n.type === 'number') out.push(n.value.trim());
      else if (n.type === 'var') out.push(n.symbol);
      else if (n.type === 'op') {
        out.push(n.symbol === '-' ? ' − ' : ` ${n.symbol} `);
      } else if (n.type === 'fraction') {
        out.push(`${renderSub(n.num)}/${renderSub(n.den)}`);
      } else if (n.type === 'parens') {
        out.push(`(${renderSub(n.content)})`);
      } else {
        out.push(buildTemplateLabel(astToGraphExpression([n], 'x'), varLabels));
      }
      p = n;
    }
    return out.join('');
  };

  for (const n of eqNodes) {
    if (prev && prev.type !== 'op' && n.type !== 'op') {
      const implicitOk =
        (n.type === 'var' || n.type === 'parens') &&
        (prev.type === 'number' || prev.type === 'slot' || prev.type === 'fraction' || prev.type === 'parens');
      if (!implicitOk) parts.push('·');
    }
    if (n.type === 'slot') parts.push(`{${n.label}}`);
    else if (n.type === 'number') parts.push(n.value.trim());
    else if (n.type === 'var') parts.push(n.symbol);
    else if (n.type === 'op') parts.push(n.symbol === '-' ? ' − ' : ` ${n.symbol} `);
    else parts.push(renderSub([n]));
    prev = n;
  }

  return parts.join('').replace(/\s+/g, ' ').trim();
}

/**
 * Formats a pretty label template using `{A}` placeholders so legends update per version.
 */
function buildTemplateLabel(rawExpr: string, varLabels: string[]): string {
  let out = rawExpr;
  if (varLabels.length > 0) {
    out = replaceBoundaryTokens(out, varLabels, (match) => `{${match}}`, false);
  }
  return out
    .replace(/\*\s*x/g, 'x')
    .replace(/\*\s*\(/g, '(')
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³');
}

export interface GraphSyncResult {
  graph: QuestionGraph;
  summary: string;
}

function findFirstNode<T extends MathNode['type']>(
  nodes: MathNode[],
  type: T
): Extract<MathNode, { type: T }> | null {
  for (const n of nodes) {
    if (n.type === type) return n as Extract<MathNode, { type: T }>;
  }
  return null;
}

type ExtractedSystem =
  | { kind: '2x2'; eq1: MathNode[]; eq2: MathNode[] }
  | { kind: '3x3' };

function extractSystemFromExpression(expression: MathNode[]): ExtractedSystem | null {
  const sysNode = findFirstNode(expression, 'system');
  if (sysNode) {
    if (sysNode.eq3 !== undefined) {
      return { kind: '3x3' };
    }
    return { kind: '2x2', eq1: sysNode.eq1, eq2: sysNode.eq2 };
  }
  // Support 2 equations separated by `;` directly in the expression bar
  const semiIdx = expression.findIndex(
    (n) => (n.type === 'op' || n.type === 'var' || n.type === 'text') &&
      (('symbol' in n && n.symbol === ';') || ('text' in n && n.text.trim() === ';'))
  );
  if (semiIdx > 0 && semiIdx < expression.length - 1) {
    const eq1 = expression.slice(0, semiIdx);
    const eq2 = expression.slice(semiIdx + 1);
    const hasEq1 = eq1.some((n) => n.type === 'op' && n.symbol === '=');
    const hasEq2 = eq2.some((n) => n.type === 'op' && n.symbol === '=');
    if (hasEq1 && hasEq2) {
      return { kind: '2x2', eq1, eq2 };
    }
  }
  return null;
}

export interface ExpressionGraphLinkDesc {
  kind: 'integral' | 'derivative' | 'system' | 'expression';
  label: string;
  supported?: boolean;
  reason?: string;
}

/**
 * Describes what kind of automatic link is available for a question's expression,
 * used by the editor UI to display a clear, contextual sync button label.
 */
export function describeExpressionGraphLink(
  expression: MathNode[]
): ExpressionGraphLinkDesc | null {
  if (expression.length === 0) return null;
  const intNode = findFirstNode(expression, 'integral');
  if (intNode) {
    const vars = collectSlots([intNode]).map((s) => s.label);
    const unique = Array.from(new Set(vars));
    return {
      kind: 'integral',
      label:
        intNode.definite && unique.length > 0
          ? `Conectar con la integral (${unique.join(', ')})`
          : 'Conectar con la integral',
      supported: true,
    };
  }
  const sysExtracted = extractSystemFromExpression(expression);
  if (sysExtracted) {
    if (sysExtracted.kind === '3x3') {
      return {
        kind: 'system',
        label: 'Conectar con el sistema de ecuaciones',
        supported: false,
        reason: 'Los sistemas 3×3 usan tres variables (x, y, z); solo los sistemas 2×2 en (x, y) se grafican en el plano cartesiano.',
      };
    }
    const y1 = solveLinearEqForY(sysExtracted.eq1);
    const y2 = solveLinearEqForY(sysExtracted.eq2);
    const slots = getAvailableSlotLabels(expression);
    const valid = Boolean(
      y1 &&
        y2 &&
        isValidLinkedGraphExpression(y1, slots) &&
        isValidLinkedGraphExpression(y2, slots)
    );
    return {
      kind: 'system',
      label: 'Conectar con el sistema de ecuaciones',
      supported: valid,
      ...(!valid
        ? {
            reason:
              'Completa ambas ecuaciones lineales en x e y (con signo =) para conectarlas a la gráfica.',
          }
        : {}),
    };
  }
  const derivNode = findFirstNode(expression, 'derivative');
  if (derivNode) {
    return {
      kind: 'derivative',
      label: 'Conectar con la derivada',
      supported: true,
    };
  }
  const slots = getAvailableSlotLabels(expression);
  return {
    kind: 'expression',
    label:
      slots.length > 0
        ? `Conectar con la operación (${slots.join(', ')})`
        : 'Graficar la operación',
    supported: true,
  };
}

/**
 * Derives a parametric `QuestionGraph` synced with the question's math expression
 * (definite integrals, derivatives, 2×2 systems, or general functions), preserving
 * display preferences from `existing` when provided.
 */
export function deriveGraphSyncFromExpression(
  expression: MathNode[],
  existing?: QuestionGraph
): GraphSyncResult | null {
  if (expression.length === 0) return null;
  const varLabels = getAvailableSlotLabels(expression);
  const baseDisplay = {
    showGrid: existing?.showGrid ?? true,
    showAxes: existing?.showAxes ?? true,
    showNumbers: existing?.showNumbers ?? true,
    showLabels: existing?.showLabels ?? true,
    size: existing?.size ?? ('md' as const),
    align: existing?.align ?? ('center' as const),
    ...(existing?.caption ? { caption: existing.caption } : {}),
  };

  // 1) Integral node (definite or indefinite)
  const intNode = findFirstNode(expression, 'integral');
  if (intNode) {
    const integrandExpr = astToGraphExpression(intNode.integrand, intNode.variable) || 'x^2';
    const labelTemplate = `f(${intNode.variable}) = ${buildTemplateLabel(integrandExpr, varLabels)}`;
    let shadedArea: QuestionGraph['shadedArea'];
    let summary = `Graficando ${labelTemplate}`;
    if (intNode.definite) {
      const loRef = extractBoundRef(intNode.lower);
      const hiRef = extractBoundRef(intNode.upper);
      shadedArea = {
        curveIndex: 0,
        a: loRef.value,
        b: hiRef.value,
        ...(loRef.slot ? { aSlot: loRef.slot } : {}),
        ...(hiRef.slot ? { bSlot: hiRef.slot } : {}),
      };
      const aDesc = loRef.slot ?? fmtVal(loRef.value);
      const bDesc = hiRef.slot ?? fmtVal(hiRef.value);
      summary = `Área conectada a ∫[${aDesc}, ${bDesc}] ${buildTemplateLabel(integrandExpr, varLabels)} d${intNode.variable}`;
    }
    return {
      graph: {
        ...baseDisplay,
        curves: [
          {
            id: existing?.curves[0]?.id ?? 'c1',
            expression: integrandExpr,
            label: labelTemplate,
            style: 'solid',
            color: 'black',
          },
        ],
        xMin: existing?.xMin ?? -2,
        xMax: existing?.xMax ?? 8,
        yMin: existing?.yMin ?? -2,
        yMax: existing?.yMax ?? 10,
        xStep: existing?.xStep ?? 1,
        yStep: existing?.yStep ?? 2,
        ...(shadedArea ? { shadedArea } : {}),
        ...(existing?.tangentLine ? { tangentLine: existing.tangentLine } : {}),
        ...(existing?.points ? { points: existing.points } : {}),
        autoFitBounds: true,
        syncWithExpression: true,
      },
      summary,
    };
  }

  // 2) 2x2 Linear system (via system node or ';' separated equations)
  const sysExtracted = extractSystemFromExpression(expression);
  if (sysExtracted) {
    if (sysExtracted.kind === '3x3') return null;
    const y1 = solveLinearEqForY(sysExtracted.eq1);
    const y2 = solveLinearEqForY(sysExtracted.eq2);
    if (
      y1 &&
      y2 &&
      isValidLinkedGraphExpression(y1, varLabels) &&
      isValidLinkedGraphExpression(y2, varLabels)
    ) {
      const lbl1 = astToPrettyEquationLabel(sysExtracted.eq1, varLabels) || `y = ${buildTemplateLabel(y1, varLabels)}`;
      const lbl2 = astToPrettyEquationLabel(sysExtracted.eq2, varLabels) || `y = ${buildTemplateLabel(y2, varLabels)}`;
      return {
        graph: {
          ...baseDisplay,
          curves: [
            {
              id: existing?.curves[0]?.id ?? 'c1',
              expression: y1,
              label: `L₁: ${lbl1}`,
              style: 'solid',
              color: 'black',
            },
            {
              id: existing?.curves[1]?.id ?? 'c2',
              expression: y2,
              label: `L₂: ${lbl2}`,
              style: 'dashed',
              color: 'navy',
            },
          ],
          xMin: existing?.xMin ?? -6,
          xMax: existing?.xMax ?? 6,
          yMin: existing?.yMin ?? -6,
          yMax: existing?.yMax ?? 6,
          xStep: existing?.xStep ?? 1,
          yStep: existing?.yStep ?? 1,
          autoIntersections: true,
          autoFitBounds: true,
          syncWithExpression: true,
        },
        summary: 'Sistema conectado con intersección automática en cada versión',
      };
    }
    return null;
  }

  // 3) Derivative node
  const derivNode = findFirstNode(expression, 'derivative');
  if (derivNode) {
    const exprStr = astToGraphExpression(derivNode.expr, derivNode.variable) || 'x^2';
    const labelTemplate = `f(${derivNode.variable}) = ${buildTemplateLabel(exprStr, varLabels)}`;
    return {
      graph: {
        ...baseDisplay,
        curves: [
          {
            id: existing?.curves[0]?.id ?? 'c1',
            expression: exprStr,
            label: labelTemplate,
            style: 'solid',
            color: 'black',
          },
        ],
        xMin: existing?.xMin ?? -4,
        xMax: existing?.xMax ?? 4,
        yMin: existing?.yMin ?? -4,
        yMax: existing?.yMax ?? 8,
        xStep: existing?.xStep ?? 1,
        yStep: existing?.yStep ?? 2,
        ...(existing?.tangentLine
          ? { tangentLine: existing.tangentLine }
          : { tangentLine: { curveIndex: 0, x0: 1 } }),
        autoFitBounds: true,
        syncWithExpression: true,
      },
      summary: `Curva conectada a la derivada de ${labelTemplate}`,
    };
  }

  // 4) General expression (strip right-hand side if equation like y = ... or expr = c)
  const eqIdx = expression.findIndex((n) => n.type === 'op' && n.symbol === '=');
  let targetNodes = expression;
  if (eqIdx > 0 && eqIdx < expression.length - 1) {
    const lhs = expression.slice(0, eqIdx);
    const rhs = expression.slice(eqIdx + 1);
    if (lhs.length === 1 && lhs[0].type === 'var' && lhs[0].symbol === 'y') {
      targetNodes = rhs;
    } else {
      targetNodes = lhs;
    }
  }
  const exprStr = astToGraphExpression(targetNodes, 'x');
  if (!exprStr) return null;
  const labelTemplate = `f(x) = ${buildTemplateLabel(exprStr, varLabels)}`;

  return {
    graph: {
      ...baseDisplay,
      curves: [
        {
          id: existing?.curves[0]?.id ?? 'c1',
          expression: exprStr,
          label: labelTemplate,
          style: 'solid',
          color: 'black',
        },
      ],
      xMin: existing?.xMin ?? -5,
      xMax: existing?.xMax ?? 5,
      yMin: existing?.yMin ?? -5,
      yMax: existing?.yMax ?? 5,
      xStep: existing?.xStep ?? 1,
      yStep: existing?.yStep ?? 1,
      ...(existing?.shadedArea ? { shadedArea: existing.shadedArea } : {}),
      ...(existing?.tangentLine ? { tangentLine: existing.tangentLine } : {}),
      ...(existing?.points ? { points: existing.points } : {}),
      autoFitBounds: true,
      syncWithExpression: true,
    },
    summary: `Gráfica conectada a ${labelTemplate}`,
  };
}

function pickNiceStep(range: number): number {
  const raw = Math.max(0.1, range) / 6;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const scaled = raw / pow;
  let nice = 1;
  if (scaled <= 1.2) nice = 1;
  else if (scaled <= 2.5) nice = 2;
  else if (scaled <= 5.5) nice = 5;
  else nice = 10;
  return Math.max(0.5, nice * pow);
}

/**
 * Computes clean, textbook-grade axis bounds and tick steps framing a resolved
 * concrete graph (curves, shaded integral interval `[a, b]`, tangent point, and intersections).
 */
export function computeAutoFitBounds(
  graph: QuestionGraph
): Pick<QuestionGraph, 'xMin' | 'xMax' | 'yMin' | 'yMax' | 'xStep' | 'yStep'> {
  let xMin: number;
  let xMax: number;

  let intersectionHits: Array<{ x: number; y: number }> = [];

  if (graph.shadedArea) {
    const lo = Math.min(graph.shadedArea.a, graph.shadedArea.b);
    const hi = Math.max(graph.shadedArea.a, graph.shadedArea.b);
    const span = Math.max(2, hi - lo);
    const pad = Math.max(1, Math.ceil(span * 0.35));
    xMin = Math.floor(lo - pad);
    xMax = Math.ceil(hi + pad);
    if (xMin > 0 && xMin <= 2) xMin = -1;
    if (xMax < 0 && xMax >= -2) xMax = 1;
  } else if (graph.tangentLine) {
    xMin = Math.floor(graph.tangentLine.x0 - 3.5);
    xMax = Math.ceil(graph.tangentLine.x0 + 3.5);
  } else if (graph.autoIntersections && graph.curves.length >= 2) {
    let hits = findCurveIntersections(
      graph.curves[0].expression,
      graph.curves[1].expression,
      -12,
      12
    );
    if (hits.length === 0) {
      hits = findCurveIntersections(
        graph.curves[0].expression,
        graph.curves[1].expression,
        -50,
        50
      );
    }
    intersectionHits = hits;
    if (hits.length > 0) {
      const xs = hits.map((h) => h.x);
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      const loWithOrigin = lo >= -6 && hi <= 6 ? Math.min(lo, 0) : lo;
      const hiWithOrigin = lo >= -6 && hi <= 6 ? Math.max(hi, 0) : hi;
      xMin = Math.floor(loWithOrigin - 3);
      xMax = Math.ceil(hiWithOrigin + 3);
    } else {
      const vertXs = graph.curves
        .map((c) => extractVerticalLineExpr(c.expression))
        .filter((v): v is string => v !== null)
        .map((v) => evaluateGraphExpression(v, 0))
        .filter((v): v is number => v !== null && Number.isFinite(v));
      if (vertXs.length > 0) {
        xMin = Math.floor(Math.min(...vertXs, 0) - 3);
        xMax = Math.ceil(Math.max(...vertXs, 0) + 3);
      } else {
        xMin = -5;
        xMax = 5;
      }
    }
  } else if (graph.points && graph.points.length > 0) {
    const xs = graph.points.map((pt) => pt.x);
    xMin = Math.floor(Math.min(...xs, 0) - 2);
    xMax = Math.ceil(Math.max(...xs, 0) + 2);
  } else {
    xMin = graph.xMin;
    xMax = graph.xMax > graph.xMin ? graph.xMax : graph.xMin + 10;
  }

  if (xMax - xMin < 3) {
    xMin -= 1;
    xMax += 1;
  }

  const ys: number[] = [];
  if (graph.shadedArea) {
    ys.push(0); // ensure x-axis baseline is visible
  }
  for (const hit of intersectionHits) {
    if (Number.isFinite(hit.y)) ys.push(hit.y);
  }

  const sampleCount = 60;
  const dx = (xMax - xMin) / sampleCount;
  for (const curve of graph.curves) {
    if (!curve.expression.trim()) continue;
    if (extractVerticalLineExpr(curve.expression) !== null) continue;
    for (let i = 0; i <= sampleCount; i += 1) {
      const wx = xMin + i * dx;
      const wy = evaluateGraphExpression(curve.expression, wx);
      if (wy !== null && Number.isFinite(wy) && Math.abs(wy) < 1e4) {
        ys.push(wy);
      }
    }
  }

  if (graph.tangentLine && graph.curves[graph.tangentLine.curveIndex]) {
    const c = graph.curves[graph.tangentLine.curveIndex];
    const y0 = evaluateGraphExpression(c.expression, graph.tangentLine.x0);
    const m = approximateDerivative(c.expression, graph.tangentLine.x0);
    if (y0 !== null && Number.isFinite(y0)) ys.push(y0);
    if (y0 !== null && m !== null && Number.isFinite(m)) {
      ys.push(y0 + m * (xMin - graph.tangentLine.x0));
      ys.push(y0 + m * (xMax - graph.tangentLine.x0));
    }
  }

  if (graph.points) {
    for (const pt of graph.points) {
      const py =
        typeof pt.y === 'number' && Number.isFinite(pt.y)
          ? pt.y
          : graph.curves[0]
            ? evaluateGraphExpression(graph.curves[0].expression, pt.x)
            : null;
      if (py !== null && Number.isFinite(py)) ys.push(py);
    }
  }

  let yMin = graph.yMin;
  let yMax = graph.yMax > graph.yMin ? graph.yMax : graph.yMin + 10;

  if (ys.length >= 2) {
    ys.sort((a, b) => a - b);
    const loIdx = ys.length > 20 ? Math.floor(ys.length * 0.04) : 0;
    const hiIdx = ys.length > 20 ? Math.ceil(ys.length * 0.96) - 1 : ys.length - 1;
    let rawLo = ys[loIdx];
    let rawHi = ys[hiIdx];
    for (const hit of intersectionHits) {
      rawLo = Math.min(rawLo, hit.y);
      rawHi = Math.max(rawHi, hit.y);
    }
    if (graph.shadedArea) {
      rawLo = Math.min(rawLo, 0);
      rawHi = Math.max(rawHi, 0);
    }
    const span = Math.max(2, rawHi - rawLo);
    const yStepCand = pickNiceStep(span * 1.25);
    yMin = Math.floor((rawLo - span * 0.14) / yStepCand) * yStepCand;
    yMax = Math.ceil((rawHi + span * 0.18) / yStepCand) * yStepCand;
    if (yMin > 0 && yMin <= yStepCand) yMin = -yStepCand;
    if (yMax < 0 && yMax >= -yStepCand) yMax = yStepCand;
    if (yMax <= yMin) yMax = yMin + 4;
  }

  const xStep = pickNiceStep(xMax - xMin);
  const yStep = pickNiceStep(yMax - yMin);

  return { xMin, xMax, yMin, yMax, xStep, yStep };
}

/**
 * Resolves a question's attached graph for a specific version draw by substituting
 * concrete slot values into curve expressions, labels, captions, shaded integral limits,
 * tangent line x₀, and plotted points, then optionally auto-fitting axis bounds.
 */
export function resolveQuestionGraph(
  graph: QuestionGraph | undefined,
  slotLabelMap: Record<string, number>,
  expression?: MathNode[]
): QuestionGraph | undefined {
  if (!graph) return undefined;

  // If syncWithExpression is active and expression is available, refresh template structure first
  let working: QuestionGraph = graph;
  if (graph.syncWithExpression && expression && expression.length > 0) {
    const synced = deriveGraphSyncFromExpression(expression, graph);
    if (synced) {
      working = {
        ...synced.graph,
        // Preserve any explicit user overrides for tangent / points / caption / style
        tangentLine: graph.tangentLine ?? synced.graph.tangentLine,
        points: graph.points ?? synced.graph.points,
        autoFitBounds: graph.autoFitBounds ?? synced.graph.autoFitBounds,
        syncWithExpression: true,
        caption: graph.caption,
        size: graph.size,
        align: graph.align,
        showGrid: graph.showGrid,
        showAxes: graph.showAxes,
        showNumbers: graph.showNumbers,
        showLabels: graph.showLabels,
      };
    }
  }

  const resolvedCurves: GraphCurve[] = working.curves.map((c) => ({
    ...c,
    expression: substituteSlotsInGraphExpression(c.expression, slotLabelMap),
    ...(c.label ? { label: substituteSlotsInGraphLabel(c.label, slotLabelMap) } : {}),
  }));

  const resolvedShadedArea = working.shadedArea
    ? {
        ...working.shadedArea,
        a:
          working.shadedArea.aSlot && working.shadedArea.aSlot in slotLabelMap
            ? slotLabelMap[working.shadedArea.aSlot]
            : working.shadedArea.a,
        b:
          working.shadedArea.bSlot && working.shadedArea.bSlot in slotLabelMap
            ? slotLabelMap[working.shadedArea.bSlot]
            : working.shadedArea.b,
      }
    : undefined;

  const resolvedTangentLine = working.tangentLine
    ? {
        ...working.tangentLine,
        x0:
          working.tangentLine.x0Slot && working.tangentLine.x0Slot in slotLabelMap
            ? slotLabelMap[working.tangentLine.x0Slot]
            : working.tangentLine.x0,
      }
    : undefined;

  const resolvedPoints: GraphPoint[] | undefined = working.points?.map((pt) => ({
    ...pt,
    x: pt.xSlot && pt.xSlot in slotLabelMap ? slotLabelMap[pt.xSlot] : pt.x,
    y:
      pt.ySlot && pt.ySlot in slotLabelMap
        ? slotLabelMap[pt.ySlot]
        : pt.y,
    ...(pt.label ? { label: substituteSlotsInGraphLabel(pt.label, slotLabelMap) } : {}),
  }));

  const resolvedCaption = working.caption
    ? substituteSlotsInGraphLabel(working.caption, slotLabelMap)
    : working.caption;

  const resolved: QuestionGraph = {
    ...working,
    curves: resolvedCurves,
    ...(resolvedShadedArea ? { shadedArea: resolvedShadedArea } : {}),
    ...(resolvedTangentLine ? { tangentLine: resolvedTangentLine } : {}),
    ...(resolvedPoints ? { points: resolvedPoints } : {}),
    ...(resolvedCaption !== undefined ? { caption: resolvedCaption } : {}),
  };

  if (working.autoFitBounds) {
    return {
      ...resolved,
      ...computeAutoFitBounds(resolved),
    };
  }

  return resolved;
}

/**
 * Returns true if the graph is synced with the expression or references any
 * variable slot (expressions, integral limits, tangent point, or custom points).
 */
export function isGraphLinkedToSlots(
  graph: QuestionGraph | undefined,
  availableLabels: string[]
): boolean {
  if (!graph) return false;
  if (graph.syncWithExpression) return true;
  if (availableLabels.length === 0) return false;
  if (graph.shadedArea?.aSlot || graph.shadedArea?.bSlot) return true;
  if (graph.tangentLine?.x0Slot) return true;
  if (graph.points?.some((pt) => pt.xSlot || pt.ySlot)) return true;
  return graph.curves.some(
    (c) =>
      hasBoundaryToken(c.expression, availableLabels) ||
      (c.label ? hasBoundaryToken(c.label, availableLabels) : false)
  );
}

/**
 * Checks whether a single graph curve expression represents a linear equation
 * suitable for a 2×2 linear system (`y = mx + b`, `x = c`, or parametric `y = A*x + B`).
 */
export function isLinearGraphCurve(
  raw: string,
  availableLabels: string[] = []
): boolean {
  const trimmed = raw.trim();
  if (!trimmed || !isValidLinkedGraphExpression(trimmed, availableLabels)) return false;

  const vert = extractVerticalLineExpr(trimmed);
  if (vert !== null) {
    return !/sin|cos|tan|sqrt|cbrt|ln|log|exp|abs|\^|\|/i.test(vert);
  }

  const stripped = trimmed
    .replace(/^[yY]\s*=\s*/, '')
    .replace(/^[fFgGhH]\s*\(\s*[xX]\s*\)\s*=\s*/, '')
    .trim();
  if (/sin|sen|cos|tan|tg|csc|sec|cot|asin|acos|atan|sqrt|cbrt|ln|log|exp|abs|floor|ceil|\^|\|/i.test(stripped)) {
    return false;
  }

  const sampleMap: Record<string, number> = {};
  availableLabels.forEach((lbl, idx) => {
    sampleMap[lbl] = idx + 2;
  });
  const concrete = availableLabels.length > 0
    ? substituteSlotsInGraphExpression(stripped, sampleMap)
    : stripped;

  const y0 = evaluateGraphExpression(concrete, 0);
  const y1 = evaluateGraphExpression(concrete, 1);
  const y2 = evaluateGraphExpression(concrete, 2);
  if (y0 === null || y1 === null || y2 === null) return false;
  return Math.abs(y2 - 2 * y1 + y0) < 1e-6;
}

function parseGraphExprStringToAst(
  rawExpr: string,
  slotConfigsByLabel: Record<string, SlotConfig>
): MathNode[] | null {
  const s = rawExpr
    .trim()
    .replace(/−/g, '-')
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '.');
  if (!s) return null;

  const nodes: MathNode[] = [];
  let i = 0;
  let expectUnary = true;

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && i + 1 < s.length && /\d/.test(s[i + 1]))) {
      let j = i;
      while (j < s.length && (/\d/.test(s[j]) || s[j] === '.')) j += 1;
      nodes.push({ id: makeNodeId('num'), type: 'number', value: s.slice(i, j) });
      i = j;
      expectUnary = false;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[a-zA-Z]/.test(s[j])) j += 1;
      const ident = s.slice(i, j);
      if (ident.length === 1 && /[A-Z]/.test(ident)) {
        const existingCfg = slotConfigsByLabel[ident];
        nodes.push(
          createSlotNode(
            ident,
            existingCfg
              ? JSON.parse(JSON.stringify(existingCfg))
              : { min: 2, max: 9, allowZero: false }
          )
        );
      } else if (ident.toLowerCase() === 'x') {
        nodes.push({ id: makeNodeId('var'), type: 'var', symbol: 'x' });
      } else if (ident.toLowerCase() === 'pi') {
        nodes.push({ id: makeNodeId('var'), type: 'var', symbol: 'π' });
      } else {
        return null;
      }
      i = j;
      expectUnary = false;
      continue;
    }
    if (ch === '+' || ch === '-') {
      if (expectUnary && ch === '+') {
        i += 1;
        continue;
      }
      nodes.push({ id: makeNodeId('op'), type: 'op', symbol: ch === '-' ? '−' : '+' });
      i += 1;
      expectUnary = true;
      continue;
    }
    if (ch === '*' || ch === '/') {
      nodes.push({ id: makeNodeId('op'), type: 'op', symbol: ch === '*' ? '·' : '/' });
      i += 1;
      expectUnary = true;
      continue;
    }
    if (ch === '(') {
      let depth = 1;
      let j = i + 1;
      while (j < s.length && depth > 0) {
        if (s[j] === '(') depth += 1;
        else if (s[j] === ')') depth -= 1;
        j += 1;
      }
      if (depth !== 0) return null;
      const inner = parseGraphExprStringToAst(s.slice(i + 1, j - 1), slotConfigsByLabel);
      if (!inner) return null;
      nodes.push({ id: makeNodeId('par'), type: 'parens', style: '()', content: inner });
      i = j;
      expectUnary = false;
      continue;
    }
    return null;
  }

  // Strip redundant '*' immediately before 'x' or '(' so `2x` looks clean in AST
  const cleaned: MathNode[] = [];
  for (let k = 0; k < nodes.length; k += 1) {
    const cur = nodes[k];
    const prev = cleaned[cleaned.length - 1];
    const next = nodes[k + 1];
    if (
      cur.type === 'op' &&
      cur.symbol === '·' &&
      prev &&
      next &&
      (prev.type === 'number' || prev.type === 'slot' || prev.type === 'parens') &&
      ((next.type === 'var' && next.symbol === 'x') || next.type === 'parens')
    ) {
      continue;
    }
    cleaned.push(cur);
  }

  return cleaned.length > 0 ? cleaned : null;
}

function curveExpressionToAstEquation(
  rawCurveExpr: string,
  slotConfigsByLabel: Record<string, SlotConfig>
): MathNode[] | null {
  const trimmed = rawCurveExpr.trim();
  if (!trimmed) return null;

  const vertRhs = extractVerticalLineExpr(trimmed);
  if (vertRhs !== null) {
    const rhsAst = parseGraphExprStringToAst(vertRhs, slotConfigsByLabel);
    if (!rhsAst) return null;
    return [
      { id: makeNodeId('var'), type: 'var', symbol: 'x' },
      { id: makeNodeId('op'), type: 'op', symbol: '=' },
      ...rhsAst,
    ];
  }

  const rhsStr = trimmed
    .replace(/^[yY]\s*=\s*/, '')
    .replace(/^[fFgGhH]\s*\(\s*[xX]\s*\)\s*=\s*/, '')
    .trim();
  const rhsAst = parseGraphExprStringToAst(rhsStr, slotConfigsByLabel);
  if (!rhsAst) return null;
  return [
    { id: makeNodeId('var'), type: 'var', symbol: 'y' },
    { id: makeNodeId('op'), type: 'op', symbol: '=' },
    ...rhsAst,
  ];
}

/**
 * Checks whether a 2-curve graph can be converted directly into a solvable 2×2 linear system.
 */
export function canConvertGraphToSystem(
  graph: QuestionGraph | undefined,
  availableLabels: string[] = []
): boolean {
  if (!graph || graph.curves.length !== 2) return false;
  return (
    isLinearGraphCurve(graph.curves[0].expression, availableLabels) &&
    isLinearGraphCurve(graph.curves[1].expression, availableLabels)
  );
}

/**
 * Converts a 2-line Cartesian graph into a structural `Sistema 2×2` AST node
 * (`y = ...` or `x = ...`) while preserving any matching slot configurations.
 */
export function graphToSystemExpression(
  graph: QuestionGraph,
  existingExpression: MathNode[] = []
): MathNode[] | null {
  if (graph.curves.length !== 2) return null;
  const availableLabels = getAvailableSlotLabels(existingExpression);
  if (!canConvertGraphToSystem(graph, availableLabels)) return null;

  const slotConfigsByLabel: Record<string, SlotConfig> = {};
  for (const s of collectSlots(existingExpression)) {
    slotConfigsByLabel[s.label] = s.config;
  }

  const eq1 = curveExpressionToAstEquation(graph.curves[0].expression, slotConfigsByLabel);
  const eq2 = curveExpressionToAstEquation(graph.curves[1].expression, slotConfigsByLabel);
  if (!eq1 || !eq2) return null;

  return [
    {
      id: makeNodeId('sys'),
      type: 'system',
      eq1,
      eq2,
    },
  ];
}
