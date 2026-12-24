import type {
  Exam,
  GeneratedExamVersion,
  GeneratedOption,
  GeneratedQuestion,
  MathNode,
  OptionLetter,
  Question,
  RelationOp,
  SlotConfig,
} from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import { buildFigureOptions, isFigureEvaluatable, resolveFigureParams } from './geometryEval';
import { buildSlotLabelMap, resolveQuestionGraph } from './graphLink';
import { collectSlots, substituteSlots } from './mathAst';
import {
  createSeededRng,
  formatVersionCode,
  generateVersionIdCode,
  randomInt,
  shuffleWithRng,
} from './prng';

/* -------------------------------------------------------------------------- */
/* Exact rational arithmetic                                                  */
/* -------------------------------------------------------------------------- */

export interface Rational {
  n: number;
  d: number;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function makeRational(n: number, d = 1): Rational | null {
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return null;
  if (!Number.isInteger(n) || !Number.isInteger(d)) return null;
  if (Math.abs(n) > 1e12 || Math.abs(d) > 1e12) return null;
  const sign = d < 0 ? -1 : 1;
  const g = gcd(n, d);
  return { n: (n * sign) / g, d: Math.abs(d) / g };
}

function numberStringToRational(raw: string): Rational | null {
  const s = raw.trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  if (!s.includes('.')) return makeRational(Number(s), 1);
  const neg = s.startsWith('-');
  const abs = neg ? s.slice(1) : s;
  const [intPart, decPart] = abs.split('.');
  if (decPart.length > 6) return null;
  const den = Math.pow(10, decPart.length);
  const num = Number(intPart + decPart) * (neg ? -1 : 1);
  return makeRational(num, den);
}

export function formatRational(r: Rational): string {
  if (r.d === 1) return String(r.n);
  return `${r.n}/${r.d}`;
}

export function rationalToNumber(r: Rational): number {
  return r.n / r.d;
}

function addR(a: Rational, b: Rational): Rational | null {
  return makeRational(a.n * b.d + b.n * a.d, a.d * b.d);
}

function subR(a: Rational, b: Rational): Rational | null {
  return makeRational(a.n * b.d - b.n * a.d, a.d * b.d);
}

function mulR(a: Rational, b: Rational): Rational | null {
  return makeRational(a.n * b.n, a.d * b.d);
}

function divR(a: Rational, b: Rational): Rational | null {
  if (b.n === 0) return null;
  return makeRational(a.n * b.d, a.d * b.n);
}

function approximateRational(val: number, maxDen = 36, tol = 1e-6): Rational | null {
  if (!Number.isFinite(val)) return null;
  const rounded = Math.round(val);
  if (rounded === 0) {
    if (Math.abs(val) < 1e-12) return { n: 0, d: 1 };
    if (Math.abs(val) < tol) return null;
  } else if (Math.abs(val - rounded) < tol) {
    return makeRational(rounded, 1);
  }
  let best: Rational | null = null;
  let bestErr = tol;
  for (let d = 2; d <= maxDen; d += 1) {
    const n = Math.round(val * d);
    const err = Math.abs(val - n / d);
    if (err < bestErr) {
      const cand = makeRational(n, d);
      if (cand) {
        bestErr = err;
        best = cand;
      }
    }
  }
  return best;
}

export function factorial(n: number): number | null {
  if (!Number.isInteger(n) || n < 0 || n > 18) return null;
  let acc = 1;
  for (let i = 2; i <= n; i += 1) acc *= i;
  return acc;
}

/* -------------------------------------------------------------------------- */
/* Parametric slot constraint solver                                          */
/* -------------------------------------------------------------------------- */

function compareRel(a: number, op: RelationOp, b: number): boolean {
  switch (op) {
    case '<':
      return a < b;
    case '>':
      return a > b;
    case '≤':
      return a <= b;
    case '≥':
      return a >= b;
    case '≠':
      return a !== b;
  }
}

export function buildCandidatePool(config: SlotConfig): number[] {
  if (config.allowedValues && config.allowedValues.length > 0) {
    const unique = new Set<number>();
    for (const raw of config.allowedValues) {
      if (!Number.isFinite(raw)) continue;
      // Regla global de Atenea: ningún valor aleatorio puede ser 1
      if (raw === 1) continue;
      unique.add(raw);
    }
    return Array.from(unique);
  }
  const lo = Math.min(config.min, config.max);
  const hi = Math.max(config.min, config.max);
  const pool: number[] = [];
  for (let v = Math.ceil(lo); v <= Math.floor(hi); v += 1) {
    // Regla global de Atenea: ningún valor aleatorio puede ser 1
    if (v === 1) continue;
    if (!config.allowNegative && v < 0) continue;
    if (!config.allowZero && v === 0) continue;
    if (config.parity === 'even' && Math.abs(v) % 2 !== 0) continue;
    if (config.parity === 'odd' && Math.abs(v) % 2 === 0) continue;
    pool.push(v);
  }
  return pool;
}

function checkAllRelations(
  slots: Array<Extract<MathNode, { type: 'slot' }>>,
  values: Record<string, number>
): boolean {
  for (const s of slots) {
    const a = values[s.id];
    if (a === undefined) return false;
    for (const rel of s.config.relations) {
      if (rel.targetType === 'number') {
        const target = rel.targetValue ?? 1;
        if (!compareRel(a, rel.op, target)) return false;
      } else if (rel.targetType === 'slot' && rel.targetSlotId) {
        const b = values[rel.targetSlotId];
        if (b === undefined) return false;
        if (!compareRel(a, rel.op, b)) return false;
      }
    }
  }
  return true;
}

export function solveSlots(
  nodes: MathNode[],
  rng: () => number
): { values: Record<string, number>; warning?: string } {
  const slots = collectSlots(nodes);
  if (slots.length === 0) return { values: {} };

  // Pre-filter unary numeric relations into each slot's pool
  const pools = slots.map((s) => {
    const base = buildCandidatePool(s.config);
    const filtered = base.filter((v) =>
      s.config.relations
        .filter((r) => r.targetType === 'number')
        .every((r) => compareRel(v, r.op, r.targetValue ?? 1))
    );
    return filtered;
  });

  if (pools.some((p) => p.length === 0)) {
    const fallback: Record<string, number> = {};
    slots.forEach((s) => {
      let val = Math.max(2, s.config.min);
      if (val === 1) val = 2;
      if (s.config.min === 0 && s.config.allowZero) val = 0;
      fallback[s.id] = val;
    });
    return {
      values: fallback,
      warning:
        'El intervalo o las restricciones no dejan valores válidos (recuerda que ningún valor aleatorio puede ser 1).',
    };
  }

  // Randomized rejection sampling (fast for typical exams)
  const MAX_ATTEMPTS = 400;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const candidate: Record<string, number> = {};
    for (let i = 0; i < slots.length; i += 1) {
      const p = pools[i];
      candidate[slots[i].id] = p[Math.floor(rng() * p.length)];
    }
    if (checkAllRelations(slots, candidate)) {
      return { values: candidate };
    }
  }

  // Deterministic backtracking fallback when relations are tight
  const assigned: Record<string, number> = {};
  const shuffledPools = pools.map((p) => shuffleWithRng(p, rng));
  let steps = 0;
  const MAX_STEPS = 4000;

  const backtrack = (idx: number): boolean => {
    steps += 1;
    if (steps > MAX_STEPS) return false;
    if (idx === slots.length) return checkAllRelations(slots, assigned);
    const slot = slots[idx];
    for (const val of shuffledPools[idx]) {
      assigned[slot.id] = val;
      // Early pruning for relations whose targets are already assigned
      let ok = true;
      for (const rel of slot.config.relations) {
        if (rel.targetType === 'slot' && rel.targetSlotId && rel.targetSlotId in assigned) {
          if (!compareRel(val, rel.op, assigned[rel.targetSlotId])) {
            ok = false;
            break;
          }
        }
      }
      if (!ok) continue;
      for (let prev = 0; prev < idx; prev += 1) {
        const ps = slots[prev];
        for (const rel of ps.config.relations) {
          if (rel.targetType === 'slot' && rel.targetSlotId === slot.id) {
            if (!compareRel(assigned[ps.id], rel.op, val)) {
              ok = false;
              break;
            }
          }
        }
        if (!ok) break;
      }
      if (ok && backtrack(idx + 1)) return true;
    }
    delete assigned[slot.id];
    return false;
  };

  if (backtrack(0)) {
    return { values: { ...assigned } };
  }

  const fallback: Record<string, number> = {};
  slots.forEach((s, i) => {
    fallback[s.id] = pools[i][0];
  });
  return {
    values: fallback,
    warning: 'No se encontró una combinación que cumpla todas las restricciones entre variables.',
  };
}

/* -------------------------------------------------------------------------- */
/* Exact & numeric AST expression evaluator                                   */
/* -------------------------------------------------------------------------- */

type EvalResult =
  | { kind: 'rational'; value: Rational }
  | { kind: 'float'; value: number }
  | { kind: 'symbolic'; text: string; altDistractors?: string[] };

const CONSTANTS: Record<string, number> = {
  π: Math.PI,
  e: Math.E,
};

function evalNumber(nodes: MathNode[], env: Record<string, number>): number | null {
  const tokens = tokenizeForEval(nodes, env);
  if (!tokens) return null;
  const parser = new NumericParser(tokens);
  const val = parser.parseExpression();
  if (parser.pos !== tokens.length || val === null || !Number.isFinite(val)) return null;
  return val;
}

function evalRationalExact(nodes: MathNode[], env: Record<string, number>): Rational | null {
  const tokens = tokenizeForRational(nodes, env);
  if (!tokens) return null;
  const parser = new RationalParser(tokens);
  const val = parser.parseExpression();
  if (parser.pos !== tokens.length || !val) return null;
  return val;
}

interface Token {
  type: 'num' | 'rat' | 'op' | 'lparen' | 'rparen';
  num?: number;
  rat?: Rational;
  op?: string;
}

function isPrimaryValueNode(n: MathNode): boolean {
  return (
    n.type === 'number' ||
    n.type === 'var' ||
    n.type === 'fraction' ||
    n.type === 'power' ||
    n.type === 'sqrt' ||
    n.type === 'parens' ||
    n.type === 'factorial' ||
    n.type === 'integral' ||
    n.type === 'sum' ||
    n.type === 'product' ||
    n.type === 'log' ||
    n.type === 'trig'
  );
}

function evaluateNodeNumeric(n: MathNode, env: Record<string, number>): number | null {
  switch (n.type) {
    case 'number': {
      const v = Number(n.value);
      return Number.isFinite(v) ? v : null;
    }
    case 'var': {
      if (n.symbol in env) return env[n.symbol];
      if (n.symbol in CONSTANTS) return CONSTANTS[n.symbol];
      return null;
    }
    case 'fraction': {
      const a = evalNumber(n.num, env);
      const b = evalNumber(n.den, env);
      if (a === null || b === null || b === 0) return null;
      return a / b;
    }
    case 'power': {
      const b = evalNumber(n.base, env);
      const e = evalNumber(n.exp, env);
      if (b === null || e === null) return null;
      const res = Math.pow(b, e);
      return Number.isFinite(res) ? res : null;
    }
    case 'sqrt': {
      const rad = evalNumber(n.radicand, env);
      if (rad === null) return null;
      if (n.index && n.index.length > 0) {
        const idx = evalNumber(n.index, env);
        if (idx === null || idx === 0) return null;
        if (rad < 0 && Math.abs(idx % 2) === 1) return -Math.pow(-rad, 1 / idx);
        if (rad < 0) return null;
        return Math.pow(rad, 1 / idx);
      }
      if (rad < 0) return null;
      return Math.sqrt(rad);
    }
    case 'parens': {
      const v = evalNumber(n.content, env);
      if (v === null) return null;
      return n.style === '||' ? Math.abs(v) : v;
    }
    case 'factorial': {
      const v = evalNumber(n.content, env);
      if (v === null) return null;
      return factorial(v);
    }
    case 'sum':
    case 'product': {
      const lo = evalNumber(n.lower, env);
      const hi = evalNumber(n.upper, env);
      if (lo === null || hi === null || !Number.isInteger(lo) || !Number.isInteger(hi)) return null;
      if (hi - lo > 200 || hi < lo) return null;
      let acc = n.type === 'sum' ? 0 : 1;
      for (let k = lo; k <= hi; k += 1) {
        const val = evalNumber(n.term, { ...env, [n.indexVar]: k });
        if (val === null) return null;
        acc = n.type === 'sum' ? acc + val : acc * val;
        if (!Number.isFinite(acc)) return null;
      }
      return acc;
    }
    case 'integral': {
      if (!n.definite) return null;
      const a = evalNumber(n.lower, env);
      const b = evalNumber(n.upper, env);
      if (a === null || b === null) return null;
      if (a === b) return 0;
      const steps = 400; // even for Simpson's rule
      const h = (b - a) / steps;
      let total = 0;
      for (let i = 0; i <= steps; i += 1) {
        const x = a + i * h;
        const y = evalNumber(n.integrand, { ...env, [n.variable]: x });
        if (y === null || !Number.isFinite(y)) return null;
        const w = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
        total += w * y;
      }
      return (h / 3) * total;
    }
    case 'log': {
      const arg = evalNumber(n.arg, env);
      if (arg === null || arg <= 0) return null;
      if (n.kind === 'ln') return Math.log(arg);
      const base = n.base && n.base.length > 0 ? evalNumber(n.base, env) : 10;
      if (base === null || base <= 0 || base === 1) return null;
      return Math.log(arg) / Math.log(base);
    }
    case 'trig': {
      const arg = evalNumber(n.arg, env);
      if (arg === null) return null;
      switch (n.fn) {
        case 'sin':
          return Math.sin(arg);
        case 'cos':
          return Math.cos(arg);
        case 'tan':
          return Math.tan(arg);
        case 'csc':
          return 1 / Math.sin(arg);
        case 'sec':
          return 1 / Math.cos(arg);
        case 'cot':
          return 1 / Math.tan(arg);
      }
    }
    default:
      return null;
  }
}

function evaluateNodeRational(n: MathNode, env: Record<string, number>): Rational | null {
  switch (n.type) {
    case 'number': {
      if (!/^-?\d+$/.test(n.value.trim())) return null;
      return makeRational(Number(n.value.trim()), 1);
    }
    case 'var': {
      if (n.symbol in env && Number.isInteger(env[n.symbol])) {
        return makeRational(env[n.symbol], 1);
      }
      return null;
    }
    case 'fraction': {
      const a = evalRationalExact(n.num, env);
      const b = evalRationalExact(n.den, env);
      if (!a || !b) return null;
      return divR(a, b);
    }
    case 'power': {
      const b = evalRationalExact(n.base, env);
      const e = evalRationalExact(n.exp, env);
      if (!b || !e || e.d !== 1 || Math.abs(e.n) > 20) return null;
      if (e.n === 0) return { n: 1, d: 1 };
      const exp = Math.abs(e.n);
      const num = Math.pow(b.n, exp);
      const den = Math.pow(b.d, exp);
      if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den)) return null;
      return e.n > 0 ? makeRational(num, den) : makeRational(den, num);
    }
    case 'sqrt': {
      if (n.index && n.index.length > 0) return null;
      const r = evalRationalExact(n.radicand, env);
      if (!r || r.n < 0) return null;
      const sn = Math.sqrt(r.n);
      const sd = Math.sqrt(r.d);
      if (Number.isInteger(sn) && Number.isInteger(sd)) {
        return makeRational(sn, sd);
      }
      return null;
    }
    case 'parens': {
      const r = evalRationalExact(n.content, env);
      if (!r) return null;
      return n.style === '||' ? { n: Math.abs(r.n), d: r.d } : r;
    }
    case 'factorial': {
      const r = evalRationalExact(n.content, env);
      if (!r || r.d !== 1) return null;
      const f = factorial(r.n);
      return f === null ? null : makeRational(f, 1);
    }
    case 'sum':
    case 'product': {
      const lo = evalRationalExact(n.lower, env);
      const hi = evalRationalExact(n.upper, env);
      if (!lo || !hi || lo.d !== 1 || hi.d !== 1) return null;
      if (hi.n - lo.n > 100 || hi.n < lo.n) return null;
      let acc: Rational = n.type === 'sum' ? { n: 0, d: 1 } : { n: 1, d: 1 };
      for (let k = lo.n; k <= hi.n; k += 1) {
        const val = evalRationalExact(n.term, { ...env, [n.indexVar]: k });
        if (!val) return null;
        const next = n.type === 'sum' ? addR(acc, val) : mulR(acc, val);
        if (!next) return null;
        acc = next;
      }
      return acc;
    }
    default:
      return null;
  }
}

function tokenizeForEval(nodes: MathNode[], env: Record<string, number>): Token[] | null {
  const tokens: Token[] = [];
  let prevWasValue = false;
  for (const n of nodes) {
    if (n.type === 'op') {
      const sym = n.symbol;
      if (sym === '+' || sym === '−' || sym === '-' || sym === '×' || sym === '·' || sym === '*' || sym === '÷' || sym === '/') {
        tokens.push({
          type: 'op',
          op:
            sym === '−'
              ? '-'
              : sym === '×' || sym === '·'
                ? '*'
                : sym === '÷'
                  ? '/'
                  : sym,
        });
        prevWasValue = false;
        continue;
      }
      return null;
    }
    if (isPrimaryValueNode(n)) {
      const val = evaluateNodeNumeric(n, env);
      if (val === null) return null;
      if (prevWasValue) tokens.push({ type: 'op', op: '*' });
      tokens.push({ type: 'num', num: val });
      prevWasValue = true;
      continue;
    }
    return null;
  }
  return tokens.length > 0 ? tokens : null;
}

function tokenizeForRational(nodes: MathNode[], env: Record<string, number>): Token[] | null {
  const tokens: Token[] = [];
  let prevWasValue = false;
  for (const n of nodes) {
    if (n.type === 'op') {
      const sym = n.symbol;
      if (sym === '+' || sym === '−' || sym === '-' || sym === '×' || sym === '·' || sym === '*' || sym === '÷' || sym === '/') {
        tokens.push({
          type: 'op',
          op:
            sym === '−'
              ? '-'
              : sym === '×' || sym === '·'
                ? '*'
                : sym === '÷'
                  ? '/'
                  : sym,
        });
        prevWasValue = false;
        continue;
      }
      return null;
    }
    if (isPrimaryValueNode(n)) {
      const rat = evaluateNodeRational(n, env);
      if (!rat) return null;
      if (prevWasValue) tokens.push({ type: 'op', op: '*' });
      tokens.push({ type: 'rat', rat });
      prevWasValue = true;
      continue;
    }
    return null;
  }
  return tokens.length > 0 ? tokens : null;
}

class NumericParser {
  pos = 0;
  constructor(private tokens: Token[]) {}

  parseExpression(): number | null {
    let left = this.parseTerm();
    if (left === null) return null;
    while (this.pos < this.tokens.length) {
      const tok = this.tokens[this.pos];
      if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        this.pos += 1;
        const right = this.parseTerm();
        if (right === null) return null;
        left = tok.op === '+' ? left + right : left - right;
      } else break;
    }
    return left;
  }

  parseTerm(): number | null {
    let left = this.parseUnary();
    if (left === null) return null;
    while (this.pos < this.tokens.length) {
      const tok = this.tokens[this.pos];
      if (tok.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        this.pos += 1;
        const right = this.parseUnary();
        if (right === null) return null;
        if (tok.op === '/') {
          if (right === 0) return null;
          left /= right;
        } else {
          left *= right;
        }
      } else break;
    }
    return left;
  }

  parseUnary(): number | null {
    const tok = this.tokens[this.pos];
    if (!tok) return null;
    if (tok.type === 'op' && (tok.op === '-' || tok.op === '+')) {
      this.pos += 1;
      const v = this.parseUnary();
      if (v === null) return null;
      return tok.op === '-' ? -v : v;
    }
    if (tok.type === 'num' && tok.num !== undefined) {
      this.pos += 1;
      return tok.num;
    }
    return null;
  }
}

class RationalParser {
  pos = 0;
  constructor(private tokens: Token[]) {}

  parseExpression(): Rational | null {
    let left = this.parseTerm();
    if (!left) return null;
    while (this.pos < this.tokens.length) {
      const tok = this.tokens[this.pos];
      if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        this.pos += 1;
        const right = this.parseTerm();
        if (!right) return null;
        left = tok.op === '+' ? addR(left, right) : subR(left, right);
        if (!left) return null;
      } else break;
    }
    return left;
  }

  parseTerm(): Rational | null {
    let left = this.parseUnary();
    if (!left) return null;
    while (this.pos < this.tokens.length) {
      const tok = this.tokens[this.pos];
      if (tok.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        this.pos += 1;
        const right = this.parseUnary();
        if (!right) return null;
        left = tok.op === '/' ? divR(left, right) : mulR(left, right);
        if (!left) return null;
      } else break;
    }
    return left;
  }

  parseUnary(): Rational | null {
    const tok = this.tokens[this.pos];
    if (!tok) return null;
    if (tok.type === 'op' && (tok.op === '-' || tok.op === '+')) {
      this.pos += 1;
      const v = this.parseUnary();
      if (!v) return null;
      return tok.op === '-' ? { n: -v.n, d: v.d } : v;
    }
    if (tok.type === 'rat' && tok.rat) {
      this.pos += 1;
      return tok.rat;
    }
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Simple polynomial engine for exact derivatives, indefinite integrals & x   */
/* -------------------------------------------------------------------------- */

type Poly = Map<number, Rational>;

function polyAdd(a: Poly, b: Poly, sign = 1): Poly {
  const out = new Map(a);
  for (const [exp, coeff] of b.entries()) {
    const prev = out.get(exp) ?? { n: 0, d: 1 };
    const scaled = { n: coeff.n * sign, d: coeff.d };
    const sum = addR(prev, scaled);
    if (!sum || sum.n === 0) out.delete(exp);
    else out.set(exp, sum);
  }
  return out;
}

function polyMul(a: Poly, b: Poly): Poly | null {
  const out: Poly = new Map();
  for (const [e1, c1] of a.entries()) {
    for (const [e2, c2] of b.entries()) {
      const prod = mulR(c1, c2);
      if (!prod) return null;
      const exp = e1 + e2;
      const prev = out.get(exp) ?? { n: 0, d: 1 };
      const sum = addR(prev, prod);
      if (!sum) return null;
      if (sum.n === 0) out.delete(exp);
      else out.set(exp, sum);
    }
  }
  return out;
}

function nodesToPoly(nodes: MathNode[], variable: string): Poly | null {
  // Parse sum of terms with implicit multiplication
  type PTok = { kind: 'poly'; p: Poly } | { kind: 'op'; op: string };
  const tokens: PTok[] = [];
  let prevWasPoly = false;

  const nodePoly = (n: MathNode): Poly | null => {
    if (n.type === 'number') {
      const r = numberStringToRational(n.value);
      if (!r) return null;
      return r.n === 0 ? new Map() : new Map([[0, r]]);
    }
    if (n.type === 'var' && n.symbol === variable) {
      return new Map([[1, { n: 1, d: 1 }]]);
    }
    if (n.type === 'fraction') {
      const num = nodesToPoly(n.num, variable);
      const den = evalRationalExact(n.den, {});
      if (!num || !den || den.n === 0) return null;
      const inv = new Map<number, Rational>([[0, { n: den.d, d: den.n }]]);
      return polyMul(num, inv);
    }
    if (n.type === 'power') {
      const base = nodesToPoly(n.base, variable);
      const expR = evalRationalExact(n.exp, {});
      if (!base || !expR || expR.d !== 1 || expR.n < 0 || expR.n > 10) return null;
      let acc: Poly = new Map([[0, { n: 1, d: 1 }]]);
      for (let i = 0; i < expR.n; i += 1) {
        const next = polyMul(acc, base);
        if (!next) return null;
        acc = next;
      }
      return acc;
    }
    if (n.type === 'parens' && n.style !== '||') {
      return nodesToPoly(n.content, variable);
    }
    return null;
  };

  for (const n of nodes) {
    if (n.type === 'op') {
      const sym = n.symbol;
      if (sym === '+' || sym === '−' || sym === '-' || sym === '×' || sym === '·' || sym === '*' || sym === '÷' || sym === '/') {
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
        prevWasPoly = false;
        continue;
      }
      return null;
    }
    const p = nodePoly(n);
    if (!p) return null;
    if (prevWasPoly) tokens.push({ kind: 'op', op: '*' });
    tokens.push({ kind: 'poly', p });
    prevWasPoly = true;
  }

  if (tokens.length === 0) return null;
  let pos = 0;

  const parseUnary = (): Poly | null => {
    const t = tokens[pos];
    if (!t) return null;
    if (t.kind === 'op' && (t.op === '-' || t.op === '+')) {
      pos += 1;
      const inner = parseUnary();
      if (!inner) return null;
      return t.op === '-' ? polyAdd(new Map(), inner, -1) : inner;
    }
    if (t.kind === 'poly') {
      pos += 1;
      return t.p;
    }
    return null;
  };

  const parseTerm = (): Poly | null => {
    let left = parseUnary();
    if (!left) return null;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.kind !== 'op' || (tok.op !== '*' && tok.op !== '/')) break;
      pos += 1;
      const right = parseUnary();
      if (!right) return null;
      if (tok.op === '/') {
        if (Array.from(right.keys()).some((exp) => exp !== 0)) return null;
        const scalar = right.get(0);
        if (!scalar || scalar.n === 0) return null;
        const inv: Poly = new Map([[0, { n: scalar.d, d: scalar.n }]]);
        left = polyMul(left, inv);
      } else {
        left = polyMul(left, right);
      }
      if (!left) return null;
    }
    return left;
  };

  let left = parseTerm();
  if (!left) return null;
  while (pos < tokens.length) {
    const t = tokens[pos];
    if (t.kind === 'op' && (t.op === '+' || t.op === '-')) {
      pos += 1;
      const right = parseTerm();
      if (!right) return null;
      left = polyAdd(left, right, t.op === '+' ? 1 : -1);
    } else return null;
  }
  return left;
}

function polyDerivative(p: Poly): Poly {
  const out: Poly = new Map();
  for (const [exp, coeff] of p.entries()) {
    if (exp === 0) continue;
    const next = mulR(coeff, { n: exp, d: 1 });
    if (next && next.n !== 0) out.set(exp - 1, next);
  }
  return out;
}

function polyIntegral(p: Poly): Poly {
  const out: Poly = new Map();
  for (const [exp, coeff] of p.entries()) {
    const next = divR(coeff, { n: exp + 1, d: 1 });
    if (next && next.n !== 0) out.set(exp + 1, next);
  }
  return out;
}

function formatPoly(p: Poly, variable: string, plusC = false): string {
  const exps = Array.from(p.keys()).sort((a, b) => b - a);
  if (exps.length === 0) return plusC ? 'C' : '0';
  const parts: string[] = [];
  exps.forEach((exp, idx) => {
    const c = p.get(exp)!;
    const neg = c.n < 0;
    const absC: Rational = { n: Math.abs(c.n), d: c.d };
    const coeffStr =
      exp === 0
        ? formatRational(absC)
        : absC.n === 1 && absC.d === 1
          ? ''
          : formatRational(absC);
    const varStr = exp === 0 ? '' : exp === 1 ? variable : `${variable}^${exp}`;
    const term = `${coeffStr}${varStr}`;
    if (idx === 0) {
      parts.push(neg ? `−${term}` : term);
    } else {
      parts.push(neg ? ` − ${term}` : ` + ${term}`);
    }
  });
  return plusC ? `${parts.join('')} + C` : parts.join('');
}

function shiftPolyDistractors(p: Poly, variable: string, plusC: boolean): string[] {
  const alts = new Set<string>();
  const correct = formatPoly(p, variable, plusC);
  const exps = Array.from(p.keys()).sort((a, b) => b - a);

  // Variation 1: add +1 to leading coefficient
  if (exps.length > 0) {
    const p1 = new Map(p);
    const e0 = exps[0];
    const c1 = addR(p.get(e0)!, { n: 1, d: 1 });
    if (c1 && c1.n !== 0) p1.set(e0, c1);
    const s = formatPoly(p1, variable, plusC);
    if (s !== correct) alts.add(s);
  }
  // Variation 2: flip sign of constant or second term
  if (exps.length > 1) {
    const p2 = new Map(p);
    const e1 = exps[1];
    p2.set(e1, { n: -p.get(e1)!.n, d: p.get(e1)!.d });
    const s = formatPoly(p2, variable, plusC);
    if (s !== correct) alts.add(s);
  }
  // Variation 3: subtract 1 from leading coefficient
  if (exps.length > 0) {
    const p3 = new Map(p);
    const e0 = exps[0];
    const c3 = subR(p.get(e0)!, { n: 1, d: 1 });
    if (c3 && c3.n !== 0) p3.set(e0, c3);
    else p3.set(e0, { n: 2, d: 1 });
    const s = formatPoly(p3, variable, plusC);
    if (s !== correct) alts.add(s);
  }
  // Variation 4: shift leading exponent by +1
  if (exps.length > 0) {
    const p4 = new Map(p);
    const e0 = exps[0];
    const c0 = p.get(e0)!;
    p4.delete(e0);
    p4.set(e0 + 1, c0);
    const s = formatPoly(p4, variable, plusC);
    if (s !== correct) alts.add(s);
  }
  // Variation 5: double leading coefficient
  if (exps.length > 0) {
    const p5 = new Map(p);
    const e0 = exps[0];
    p5.set(e0, { n: p.get(e0)!.n * 2, d: p.get(e0)!.d });
    const s = formatPoly(p5, variable, plusC);
    if (s !== correct) alts.add(s);
  }
  // Variation 6: negate whole polynomial
  const negAll: Poly = polyAdd(new Map(), p, -1);
  const sNeg = formatPoly(negAll, variable, plusC);
  if (sNeg !== correct) alts.add(sNeg);

  // Variation 7: add constant 1 or omit +C
  if (plusC) {
    const noC = formatPoly(p, variable, false);
    if (noC !== correct) alts.add(noC);
  } else {
    const pAdd = polyAdd(p, new Map([[0, { n: 1, d: 1 }]]));
    const sAdd = formatPoly(pAdd, variable, false);
    if (sAdd !== correct) alts.add(sAdd);
  }

  return Array.from(alts);
}

/* -------------------------------------------------------------------------- */
/* Exact linear system solver (2x2 & 3x3)                                     */
/* -------------------------------------------------------------------------- */

interface LinearExpr {
  c: Rational;
  v: Rational[];
}

function zeroLinear(n: number): LinearExpr {
  return { c: { n: 0, d: 1 }, v: Array.from({ length: n }, () => ({ n: 0, d: 1 })) };
}

function isConstantLinear(expr: LinearExpr): boolean {
  return expr.v.every((coeff) => coeff.n === 0);
}

function addLinear(a: LinearExpr, b: LinearExpr, sign = 1): LinearExpr | null {
  const scaledC: Rational = { n: b.c.n * sign, d: b.c.d };
  const c = addR(a.c, scaledC);
  if (!c) return null;
  const v: Rational[] = [];
  for (let i = 0; i < a.v.length; i += 1) {
    const next = addR(a.v[i], { n: b.v[i].n * sign, d: b.v[i].d });
    if (!next) return null;
    v.push(next);
  }
  return { c, v };
}

function scaleLinear(expr: LinearExpr, factor: Rational): LinearExpr | null {
  const c = mulR(expr.c, factor);
  if (!c) return null;
  const v: Rational[] = [];
  for (let i = 0; i < expr.v.length; i += 1) {
    const next = mulR(expr.v[i], factor);
    if (!next) return null;
    v.push(next);
  }
  return { c, v };
}

function nodesToLinearExpr(nodes: MathNode[], vars: string[]): LinearExpr | null {
  type LTok = { kind: 'lin'; expr: LinearExpr } | { kind: 'op'; op: string };
  const tokens: LTok[] = [];
  let prevWasExpr = false;

  const nodeToLinear = (n: MathNode): LinearExpr | null => {
    if (n.type === 'number') {
      const r = numberStringToRational(n.value);
      if (!r) return null;
      const out = zeroLinear(vars.length);
      out.c = r;
      return out;
    }
    if (n.type === 'var') {
      const idx = vars.indexOf(n.symbol);
      if (idx === -1) return null;
      const out = zeroLinear(vars.length);
      out.v[idx] = { n: 1, d: 1 };
      return out;
    }
    if (n.type === 'fraction') {
      const num = nodesToLinearExpr(n.num, vars);
      const den = nodesToLinearExpr(n.den, vars);
      if (!num || !den || !isConstantLinear(den) || den.c.n === 0) return null;
      return scaleLinear(num, { n: den.c.d, d: den.c.n });
    }
    if (n.type === 'parens' && n.style !== '||') {
      return nodesToLinearExpr(n.content, vars);
    }
    if (n.type === 'power') {
      const expR = evalRationalExact(n.exp, {});
      if (!expR || expR.d !== 1) return null;
      if (expR.n === 0) {
        const one = zeroLinear(vars.length);
        one.c = { n: 1, d: 1 };
        return one;
      }
      if (expR.n === 1) return nodesToLinearExpr(n.base, vars);
      const baseConst = evalRationalExact(n.base, {});
      if (!baseConst || Math.abs(expR.n) > 10) return null;
      const p = Math.abs(expR.n);
      const num = Math.pow(baseConst.n, p);
      const den = Math.pow(baseConst.d, p);
      const r = expR.n > 0 ? makeRational(num, den) : makeRational(den, num);
      if (!r) return null;
      const out = zeroLinear(vars.length);
      out.c = r;
      return out;
    }
    return null;
  };

  for (const n of nodes) {
    if (n.type === 'op') {
      const sym = n.symbol;
      if (sym === '+' || sym === '−' || sym === '-' || sym === '×' || sym === '·' || sym === '*' || sym === '÷' || sym === '/') {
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
    const expr = nodeToLinear(n);
    if (!expr) return null;
    if (prevWasExpr) tokens.push({ kind: 'op', op: '*' });
    tokens.push({ kind: 'lin', expr });
    prevWasExpr = true;
  }

  if (tokens.length === 0) return null;
  let pos = 0;

  const parseUnary = (): LinearExpr | null => {
    const t = tokens[pos];
    if (!t) return null;
    if (t.kind === 'op' && (t.op === '-' || t.op === '+')) {
      pos += 1;
      const inner = parseUnary();
      if (!inner) return null;
      return t.op === '-' ? addLinear(zeroLinear(vars.length), inner, -1) : inner;
    }
    if (t.kind === 'lin') {
      pos += 1;
      return t.expr;
    }
    return null;
  };

  const parseTerm = (): LinearExpr | null => {
    let left = parseUnary();
    if (!left) return null;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.kind !== 'op' || (tok.op !== '*' && tok.op !== '/')) break;
      pos += 1;
      const right = parseUnary();
      if (!right) return null;
      if (tok.op === '/') {
        if (!isConstantLinear(right) || right.c.n === 0) return null;
        left = scaleLinear(left, { n: right.c.d, d: right.c.n });
      } else if (isConstantLinear(left)) {
        left = scaleLinear(right, left.c);
      } else if (isConstantLinear(right)) {
        left = scaleLinear(left, right.c);
      } else {
        return null;
      }
      if (!left) return null;
    }
    return left;
  };

  let left = parseTerm();
  if (!left) return null;
  while (pos < tokens.length) {
    const t = tokens[pos];
    if (t.kind === 'op' && (t.op === '+' || t.op === '-')) {
      pos += 1;
      const right = parseTerm();
      if (!right) return null;
      left = addLinear(left, right, t.op === '+' ? 1 : -1);
      if (!left) return null;
    } else return null;
  }
  return left;
}

export function parseLinearEquation(
  nodes: MathNode[],
  vars: string[]
): { coeffs: Rational[]; rhs: Rational } | null {
  const eqIndex = nodes.findIndex((n) => n.type === 'op' && n.symbol === '=');
  if (eqIndex <= 0 || eqIndex >= nodes.length - 1) return null;
  const lhs = nodes.slice(0, eqIndex);
  const rhs = nodes.slice(eqIndex + 1);
  if (rhs.some((n) => n.type === 'op' && n.symbol === '=')) return null;
  const lExpr = nodesToLinearExpr(lhs, vars);
  const rExpr = nodesToLinearExpr(rhs, vars);
  if (!lExpr || !rExpr) return null;
  const diff = addLinear(lExpr, rExpr, -1);
  if (!diff) return null;
  return {
    coeffs: diff.v,
    rhs: { n: -diff.c.n, d: diff.c.d },
  };
}

export function solveLinearSystem(eqs: MathNode[][], vars: string[]): Rational[] | null {
  const n = vars.length;
  if (n === 0 || eqs.length !== n) return null;
  const matrix: Rational[][] = [];
  for (const eq of eqs) {
    const parsed = parseLinearEquation(eq, vars);
    if (!parsed) return null;
    matrix.push([...parsed.coeffs, parsed.rhs]);
  }

  for (let col = 0; col < n; col += 1) {
    let pivotRow = -1;
    let bestAbs = 0;
    for (let r = col; r < n; r += 1) {
      const val = Math.abs(rationalToNumber(matrix[r][col]));
      if (matrix[r][col].n !== 0 && val > bestAbs) {
        bestAbs = val;
        pivotRow = r;
      }
    }
    if (pivotRow === -1) return null;
    if (pivotRow !== col) {
      const tmp = matrix[col];
      matrix[col] = matrix[pivotRow];
      matrix[pivotRow] = tmp;
    }

    const pivot = matrix[col][col];
    for (let j = col; j <= n; j += 1) {
      const scaled = divR(matrix[col][j], pivot);
      if (!scaled) return null;
      matrix[col][j] = scaled;
    }

    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = matrix[r][col];
      if (factor.n === 0) continue;
      for (let j = col; j <= n; j += 1) {
        const prod = mulR(factor, matrix[col][j]);
        if (!prod) return null;
        const next = subR(matrix[r][j], prod);
        if (!next) return null;
        matrix[r][j] = next;
      }
    }
  }

  return matrix.map((row) => row[n]);
}

function formatSystemSolution(vars: string[], vals: Rational[]): string {
  return vars.map((v, i) => `${v} = ${formatRational(vals[i])}`).join(', ');
}

function buildSystemDistractors(vars: string[], vals: Rational[]): string[] {
  const correct = formatSystemSolution(vars, vals);
  const alts = new Set<string>();
  const add = (candidate: Array<Rational | null>) => {
    if (candidate.some((v) => !v)) return;
    const text = formatSystemSolution(vars, candidate as Rational[]);
    if (text !== correct) alts.add(text);
  };

  // Swapped coordinates
  if (vals.length === 2) {
    add([vals[1], vals[0]]);
  } else if (vals.length === 3) {
    add([vals[1], vals[0], vals[2]]);
    add([vals[0], vals[2], vals[1]]);
    add([vals[1], vals[2], vals[0]]);
  }

  // Sign flips
  vals.forEach((_, idx) => {
    const copy = vals.map((r, i) => (i === idx ? { n: -r.n, d: r.d } : r));
    add(copy);
  });
  add(vals.map((r) => ({ n: -r.n, d: r.d })));

  // Small shifts on each variable
  for (const delta of [1, -1, 2, -2]) {
    vals.forEach((_, idx) => {
      const copy: Array<Rational | null> = vals.map((r, i) =>
        i === idx ? addR(r, { n: delta, d: 1 }) : r
      );
      add(copy);
    });
  }

  // Fraction numerator nudge
  if (vals.some((r) => r.d !== 1)) {
    vals.forEach((r, idx) => {
      if (r.d !== 1) {
        add(vals.map((orig, i) => (i === idx ? makeRational(r.n + 1, r.d) : orig)));
        add(vals.map((orig, i) => (i === idx ? makeRational(r.n - 1, r.d) : orig)));
      }
    });
  }

  return Array.from(alts);
}

export function evaluateExpression(nodes: MathNode[]): EvalResult | null {
  if (nodes.length === 0) return null;

  // 0) System of linear equations (2x2 or 3x3)
  if (nodes.length === 1 && nodes[0].type === 'system') {
    const sys = nodes[0];
    const eqs = sys.eq3 !== undefined ? [sys.eq1, sys.eq2, sys.eq3] : [sys.eq1, sys.eq2];
    const vars = eqs.length === 3 ? ['x', 'y', 'z'] : ['x', 'y'];
    const sol = solveLinearSystem(eqs, vars);
    if (sol) {
      return {
        kind: 'symbolic',
        text: formatSystemSolution(vars, sol),
        altDistractors: buildSystemDistractors(vars, sol),
      };
    }
    return null;
  }

  // 1) Linear equation with single '=' in x (e.g. A x + B = C)
  const eqIndex = nodes.findIndex((n) => n.type === 'op' && n.symbol === '=');
  if (eqIndex > 0 && eqIndex < nodes.length - 1) {
    const lhs = nodes.slice(0, eqIndex);
    const rhs = nodes.slice(eqIndex + 1);
    const hasSecondEq = rhs.some((n) => n.type === 'op' && n.symbol === '=');
    if (!hasSecondEq) {
      const pL = nodesToPoly(lhs, 'x');
      const pR = nodesToPoly(rhs, 'x');
      if (pL && pR) {
        const diff = polyAdd(pL, pR, -1);
        const maxExp = Math.max(0, ...Array.from(diff.keys()));
        if (maxExp === 1) {
          const m = diff.get(1);
          const b = diff.get(0) ?? { n: 0, d: 1 };
          if (m && m.n !== 0) {
            const x = divR({ n: -b.n, d: b.d }, m);
            if (x) return { kind: 'rational', value: x };
          }
        }
      }
      return null;
    }
    return null;
  }

  // 2) Single derivative node (symbolic polynomial)
  if (nodes.length === 1 && nodes[0].type === 'derivative') {
    const dNode = nodes[0];
    const p = nodesToPoly(dNode.expr, dNode.variable);
    if (p) {
      const res = dNode.kind === 'second' ? polyDerivative(polyDerivative(p)) : polyDerivative(p);
      return {
        kind: 'symbolic',
        text: formatPoly(res, dNode.variable, false),
        altDistractors: shiftPolyDistractors(res, dNode.variable, false),
      };
    }
    return null;
  }

  // 3) Single indefinite integral node (symbolic polynomial)
  if (nodes.length === 1 && nodes[0].type === 'integral' && !nodes[0].definite) {
    const iNode = nodes[0];
    const p = nodesToPoly(iNode.integrand, iNode.variable);
    if (p) {
      const res = polyIntegral(p);
      return {
        kind: 'symbolic',
        text: formatPoly(res, iNode.variable, true),
        altDistractors: shiftPolyDistractors(res, iNode.variable, true),
      };
    }
    return null;
  }

  // 4) Exact rational arithmetic
  const exact = evalRationalExact(nodes, {});
  if (exact) {
    return { kind: 'rational', value: exact };
  }

  // 5) Numeric (definite integrals, roots, logs, trig)
  const num = evalNumber(nodes, {});
  if (num !== null && Number.isFinite(num)) {
    const approx = approximateRational(num);
    if (approx) {
      return { kind: 'rational', value: approx };
    }
    return { kind: 'float', value: num };
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Distractor & option generation                                             */
/* -------------------------------------------------------------------------- */

function formatFloat(val: number): string {
  if (Object.is(val, -0) || val === 0) return '0';
  const abs = Math.abs(val);
  if (abs >= 1e12 || abs < 1e-4) {
    return val.toExponential(2).replace(/\.?0+(e)/i, '$1');
  }
  if (abs < 0.01) {
    return val.toFixed(6).replace(/\.?0+$/, '');
  }
  const fixed = abs >= 100 ? val.toFixed(1) : val.toFixed(2);
  return fixed.replace(/\.00$/, '').replace(/\.0$/, '');
}

function buildNumericDistractors(
  result: EvalResult,
  needed: number,
  rng: () => number
): { correctLabel: string; distractors: string[] } {
  if (result.kind === 'symbolic') {
    const correctLabel = result.text;
    const pool = (result.altDistractors ?? []).filter((s) => s !== correctLabel);
    const picked = shuffleWithRng(pool, rng).slice(0, needed);
    let idx = 1;
    while (picked.length < needed) {
      const fallback = `${correctLabel} + ${idx}`;
      if (!picked.includes(fallback) && fallback !== correctLabel) picked.push(fallback);
      idx += 1;
    }
    return { correctLabel, distractors: picked };
  }

  if (result.kind === 'rational') {
    const r = result.value;
    const correctLabel = formatRational(r);
    const candidates = new Set<string>();
    const addCandidate = (cand: Rational | null) => {
      if (!cand) return;
      const lbl = formatRational(cand);
      if (lbl !== correctLabel) candidates.add(lbl);
    };

    if (r.d === 1) {
      // Integer distractors
      const offsets = [-3, -2, -1, 1, 2, 3, 4, -4, 5, 10];
      for (const off of offsets) addCandidate(makeRational(r.n + off, 1));
      if (r.n !== 0) addCandidate(makeRational(-r.n, 1));
      addCandidate(makeRational(r.n * 2, 1));
      addCandidate(makeRational(Math.round(r.n * 0.5), 1));
    } else {
      // Fraction distractors: +/-1 numerator, +/-1 denominator, inverted, negated
      addCandidate(makeRational(r.n + 1, r.d));
      addCandidate(makeRational(r.n - 1, r.d));
      addCandidate(makeRational(r.n, r.d + 1));
      if (r.d > 2) addCandidate(makeRational(r.n, r.d - 1));
      addCandidate(makeRational(r.n + 2, r.d));
      addCandidate(makeRational(r.n - 2, r.d));
      addCandidate(makeRational(r.n + 1, r.d + 1));
      if (r.n !== 0) {
        addCandidate(makeRational(r.d, r.n));
        addCandidate(makeRational(-r.n, r.d));
      }
      addCandidate(makeRational(r.n * 2, r.d));
    }

    const picked = shuffleWithRng(Array.from(candidates), rng).slice(0, needed);
    let bump = 1;
    while (picked.length < needed && bump <= 100) {
      const probes: Array<Rational | null> = [
        makeRational(r.n + bump * 3, r.d),
        makeRational(r.n - bump * 3, r.d),
        makeRational(r.n, r.d + bump),
        r.d > bump + 1 ? makeRational(r.n, r.d - bump) : null,
      ];
      for (const cand of probes) {
        if (picked.length >= needed) break;
        if (!cand) continue;
        const extra = formatRational(cand);
        if (extra !== correctLabel && !picked.includes(extra)) picked.push(extra);
      }
      bump += 1;
    }
    let floatIdx = 1;
    while (picked.length < needed && floatIdx <= 40) {
      const baseVal = r.n / r.d;
      const alt =
        baseVal === 0
          ? formatFloat(floatIdx)
          : formatFloat(baseVal * (1 + floatIdx * 0.1 * (floatIdx % 2 === 0 ? 1 : -1)));
      if (alt !== correctLabel && !picked.includes(alt)) picked.push(alt);
      floatIdx += 1;
    }
    return { correctLabel, distractors: picked };
  }

  // Float distractors (use proportional + additive deltas so huge/tiny values stay distinct)
  const v = result.value;
  const correctLabel = formatFloat(v);
  const candidates = new Set<string>();
  const relDeltas =
    v === 0
      ? []
      : [v * 0.05, -v * 0.05, v * 0.1, -v * 0.1, v * 0.2, -v * 0.2, v * 0.5, -v * 0.5];
  const absDeltas = [0.25, -0.25, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2];
  for (const d of [...relDeltas, ...absDeltas]) {
    const next = v + d;
    if (!Number.isFinite(next)) continue;
    const lbl = formatFloat(next);
    if (lbl !== correctLabel) candidates.add(lbl);
  }
  const picked = shuffleWithRng(Array.from(candidates), rng).slice(0, needed);
  let k = 1;
  while (picked.length < needed && k <= 100) {
    const step = v === 0 ? k * 0.75 : v * (1 + k * 0.15 * (k % 2 === 0 ? 1 : -1));
    const extra = Number.isFinite(step) ? formatFloat(step) : String(k);
    if (extra !== correctLabel && !picked.includes(extra)) picked.push(extra);
    k += 1;
  }
  return { correctLabel, distractors: picked };
}

/* -------------------------------------------------------------------------- */
/* Full exam version generation                                               */
/* -------------------------------------------------------------------------- */

/**
 * Checks whether a question's structural expression can be automatically evaluated
 * into a concrete numerical or symbolic answer across sample random draws.
 */
export function isExpressionEvaluatable(expression: MathNode[]): boolean {
  if (expression.length === 0) return false;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const rng = createSeededRng(`EVAL_CHECK::${attempt}`);
    const { values } = solveSlots(expression, rng);
    const resolved = substituteSlots(expression, values);
    if (evaluateExpression(resolved) !== null) return true;
  }
  return false;
}

/**
 * Checks whether a question can be automatically evaluated into multiple-choice
 * options via either its mathematical expression OR its attached 2D/3D figure.
 */
export function isQuestionEvaluatable(question: Question): boolean {
  return isExpressionEvaluatable(question.expression) || isFigureEvaluatable(question.figure);
}

export function generateSingleQuestion(
  question: Question,
  questionNumber: number,
  optionCount: 4 | 5,
  rng: () => number
): GeneratedQuestion {
  const letters: OptionLetter[] = OPTION_LETTERS.slice(0, optionCount);
  let { values, warning } = solveSlots(question.expression, rng);
  let resolvedExpression = substituteSlots(question.expression, values);

  // Resolve random dimensions on any attached 2D/3D geometric figure
  const resolvedFig = question.figure ? resolveFigureParams(question.figure, rng) : undefined;
  const outputFigure = resolvedFig?.figure;
  if (resolvedFig?.warning) {
    warning = warning ? `${warning} ${resolvedFig.warning}` : resolvedFig.warning;
  }

  // Resolve any graph linked to this question's random variables (A, B, ...)
  const buildOutputGraph = (expr: MathNode[], slotVals: Record<string, number>) => {
    if (!question.graph) return undefined;
    const labelMap = buildSlotLabelMap(expr, slotVals);
    return resolveQuestionGraph(question.graph, labelMap, expr);
  };

  const sharedMeta = {
    subjectTag: question.subjectTag?.trim() ? question.subjectTag.trim() : undefined,
    contextTitle: question.contextTitle?.trim() ? question.contextTitle.trim() : undefined,
    contextText: question.contextText?.trim() ? question.contextText.trim() : undefined,
    teacherNote: question.teacherNote,
    sectionTitle: question.sectionTitle,
    stopAfter: question.stopAfter,
    stopMessage: question.stopMessage,
  };

  // Open-ended question mode (only allowed when neither expression nor figure can be evaluated)
  if (question.answerMode === 'open') {
    return {
      questionId: question.id,
      number: questionNumber,
      statement: question.statement,
      resolvedExpression,
      figure: outputFigure,
      graph: buildOutputGraph(question.expression, values),
      slotValues: values,
      points: question.points,
      workSpaceLines: question.workSpaceLines,
      options: [],
      correctLetter: null,
      correctLabel: question.teacherNote.trim() || 'Respuesta abierta',
      evaluationStatus: 'open',
      constraintWarning: warning,
      ...sharedMeta,
    };
  }

  // Manual option mode (creator-evaluated text questions, V/F, riddles, humanities, etc.)
  if (question.answerMode === 'manual') {
    const filledMask = letters.map((letter) => {
      const found = question.manualOptions.find((o) => o.letter === letter);
      return Boolean(found?.text.trim());
    });
    // Determine contiguous non-empty prefix from A so 2-option (Verdadero/Falso)
    // or 3-option questions don't emit empty "Opción C / Opción D" fillers.
    let contiguousFilled = 0;
    for (let i = 0; i < filledMask.length; i += 1) {
      if (filledMask[i]) contiguousFilled += 1;
      else break;
    }
    const hasLaterFilled = filledMask.slice(contiguousFilled).some(Boolean);
    const activeLetters =
      contiguousFilled >= 2 && !hasLaterFilled ? letters.slice(0, contiguousFilled) : letters;

    const options: GeneratedOption[] = activeLetters.map((letter) => {
      const found = question.manualOptions.find((o) => o.letter === letter);
      const label = found?.text.trim() ? found.text.trim() : `Opción ${letter}`;
      return { letter, label, isCorrect: letter === question.manualCorrect };
    });
    const correctOpt = options.find((o) => o.isCorrect) ?? options[0];
    return {
      questionId: question.id,
      number: questionNumber,
      statement: question.statement,
      resolvedExpression,
      figure: outputFigure,
      graph: buildOutputGraph(question.expression, values),
      slotValues: values,
      points: question.points,
      workSpaceLines: question.workSpaceLines,
      options,
      correctLetter: correctOpt.letter,
      correctLabel: correctOpt.label,
      evaluationStatus: 'manual',
      constraintWarning: warning,
      ...sharedMeta,
    };
  }

  // Automatic evaluation mode: first try math expression
  let evaluated = evaluateExpression(resolvedExpression);
  // For parametric linear systems, retry random draws if a singular determinant happens
  if (
    !evaluated &&
    question.expression.length === 1 &&
    question.expression[0].type === 'system'
  ) {
    for (let retry = 0; retry < 30; retry += 1) {
      const nextDraw = solveSlots(question.expression, rng);
      const nextResolved = substituteSlots(question.expression, nextDraw.values);
      const nextEval = evaluateExpression(nextResolved);
      if (nextEval) {
        values = nextDraw.values;
        warning = nextDraw.warning;
        resolvedExpression = nextResolved;
        evaluated = nextEval;
        break;
      }
    }
  }

  // If no evaluatable math expression, evaluate the attached 2D/3D figure formula!
  if (!evaluated && outputFigure && resolvedFig) {
    const figEval = buildFigureOptions(
      outputFigure,
      optionCount - 1,
      rng,
      resolvedFig.values
    );
    if (figEval) {
      const rawOptions = shuffleWithRng(
        [
          { label: figEval.correctLabel, isCorrect: true },
          ...figEval.distractors.map((d) => ({ label: d, isCorrect: false })),
        ],
        rng
      );
      const options: GeneratedOption[] = rawOptions.map((item, idx) => ({
        letter: letters[idx],
        label: item.label,
        isCorrect: item.isCorrect,
      }));
      const correctOpt = options.find((o) => o.isCorrect)!;
      return {
        questionId: question.id,
        number: questionNumber,
        statement: question.statement,
        resolvedExpression,
        figure: outputFigure,
        graph: buildOutputGraph(question.expression, values),
        evaluatedFigureFormula: {
          metricLabel: figEval.metricLabel,
          formulaText: figEval.formulaText,
        },
        slotValues: values,
        points: question.points,
        workSpaceLines: question.workSpaceLines,
        options,
        correctLetter: correctOpt.letter,
        correctLabel: figEval.correctLabel,
        evaluationStatus: 'exact',
        constraintWarning: warning,
        ...sharedMeta,
      };
    }
  }

  if (!evaluated) {
    // Gracefully fall back to manual options if defined, else flag uncomputed
    const fallbackOpts: GeneratedOption[] = letters.map((letter) => {
      const found = question.manualOptions.find((o) => o.letter === letter);
      return {
        letter,
        label: found?.text.trim() ? found.text.trim() : '—',
        isCorrect: letter === question.manualCorrect,
      };
    });
    const correctOpt = fallbackOpts.find((o) => o.isCorrect) ?? fallbackOpts[0];
    return {
      questionId: question.id,
      number: questionNumber,
      statement: question.statement,
      resolvedExpression,
      figure: outputFigure,
      graph: buildOutputGraph(question.expression, values),
      slotValues: values,
      points: question.points,
      workSpaceLines: question.workSpaceLines,
      options: fallbackOpts,
      correctLetter: correctOpt.letter,
      correctLabel: correctOpt.label,
      evaluationStatus: 'uncomputed',
      constraintWarning: warning,
      ...sharedMeta,
    };
  }

  const { correctLabel, distractors } = buildNumericDistractors(
    evaluated,
    optionCount - 1,
    rng
  );
  const rawOptions = shuffleWithRng(
    [
      { label: correctLabel, isCorrect: true },
      ...distractors.map((d) => ({ label: d, isCorrect: false })),
    ],
    rng
  );
  const options: GeneratedOption[] = rawOptions.map((item, idx) => ({
    letter: letters[idx],
    label: item.label,
    isCorrect: item.isCorrect,
  }));
  const correctOpt = options.find((o) => o.isCorrect)!;

  return {
    questionId: question.id,
    number: questionNumber,
    statement: question.statement,
    resolvedExpression,
    figure: outputFigure,
    graph: buildOutputGraph(question.expression, values),
    slotValues: values,
    points: question.points,
    workSpaceLines: question.workSpaceLines,
    options,
    correctLetter: correctOpt.letter,
    correctLabel,
    evaluationStatus: 'exact',
    constraintWarning: warning,
    ...sharedMeta,
  };
}

export function generateExamVersions(
  exam: Exam,
  overrideCount?: number,
  overrideSeed?: string
): GeneratedExamVersion[] {
  const count = Math.max(1, Math.min(50, overrideCount ?? exam.exportSettings.versionCount));
  const seed = (overrideSeed ?? exam.exportSettings.seed).trim() || 'ATENEA';
  const versions: GeneratedExamVersion[] = [];

  const usedCodes = new Set<string>();

  for (let v = 0; v < count; v += 1) {
    const versionCode = formatVersionCode(v);
    let uniqueCode = generateVersionIdCode(seed, exam.id, v);
    let salt = 1;
    while (usedCodes.has(uniqueCode)) {
      uniqueCode = generateVersionIdCode(`${seed}#${salt}`, exam.id, v);
      salt += 1;
    }
    usedCodes.add(uniqueCode);
    const rng = createSeededRng(`${seed}::${exam.id}::${versionCode}`);
    const questions = exam.questions.map((q, idx) =>
      generateSingleQuestion(q, idx + 1, exam.exportSettings.optionCount, rng)
    );
    versions.push({
      versionIndex: v,
      versionCode,
      uniqueCode,
      seed,
      questions,
    });
  }

  return versions;
}

export function formatSlotValueByLabel(
  expression: MathNode[],
  slotValues: Record<string, number>
): Array<{ label: string; value: number }> {
  return collectSlots(expression).map((s) => ({
    label: s.label,
    value: slotValues[s.id],
  }));
}
