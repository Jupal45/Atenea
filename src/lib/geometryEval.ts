import type {
  FigureMetricId,
  FigureParamConfig,
  FigureUnit,
  GeometryFigureId,
  QuestionFigure,
} from '../types/exam';
import { GEOMETRY_MAP } from './geometryCatalog';
import { shuffleWithRng } from './prng';

export interface FigureFormulaDef {
  id: FigureMetricId;
  label: string;
  formulaText: string;
  requiredParams: string[];
  unitPower: 1 | 2 | 3;
  usesPi?: boolean;
  /** Parameters that represent the unknown answer (kept as symbol/? on the drawing) */
  unknownParamKeys?: string[];
  /** Optional helper params auto-derived if omitted (e.g. 'a' apothem, 'g' slant height) */
  optionalDerivedKeys?: string[];
}

export const FIGURE_UNITS: Array<{ value: FigureUnit; label: string }> = [
  { value: '', label: 'Sin unidad' },
  { value: 'u', label: 'u' },
  { value: 'mm', label: 'mm' },
  { value: 'cm', label: 'cm' },
  { value: 'm', label: 'm' },
];

export const FIGURE_FORMULAS: Record<GeometryFigureId, FigureFormulaDef[]> = {
  // ---- 2D ----
  square: [
    { id: 'area', label: 'Área', formulaText: 'A = l²', requiredParams: ['l'], unitPower: 2 },
    { id: 'perimeter', label: 'Perímetro', formulaText: 'P = 4l', requiredParams: ['l'], unitPower: 1 },
  ],
  rectangle: [
    { id: 'area', label: 'Área', formulaText: 'A = b · h', requiredParams: ['b', 'h'], unitPower: 2 },
    { id: 'perimeter', label: 'Perímetro', formulaText: 'P = 2(b + h)', requiredParams: ['b', 'h'], unitPower: 1 },
  ],
  triangle: [
    { id: 'area', label: 'Área', formulaText: 'A = (b · h) / 2', requiredParams: ['b', 'h'], unitPower: 2 },
  ],
  'right-triangle': [
    {
      id: 'area',
      label: 'Área',
      formulaText: 'A = (b · h) / 2',
      requiredParams: ['b', 'h'],
      unitPower: 2,
      optionalDerivedKeys: ['c'],
    },
    {
      id: 'hypotenuse',
      label: 'Hipotenusa',
      formulaText: 'c = √(b² + h²)',
      requiredParams: ['b', 'h'],
      unitPower: 1,
      unknownParamKeys: ['c'],
    },
    {
      id: 'perimeter',
      label: 'Perímetro',
      formulaText: 'P = b + h + √(b² + h²)',
      requiredParams: ['b', 'h'],
      unitPower: 1,
      optionalDerivedKeys: ['c'],
    },
  ],
  parallelogram: [
    { id: 'area', label: 'Área', formulaText: 'A = b · h', requiredParams: ['b', 'h'], unitPower: 2 },
    { id: 'perimeter', label: 'Perímetro', formulaText: 'P = 2(b + a)', requiredParams: ['b', 'a'], unitPower: 1 },
  ],
  trapezoid: [
    { id: 'area', label: 'Área', formulaText: 'A = (B + b) · h / 2', requiredParams: ['B', 'b', 'h'], unitPower: 2 },
    {
      id: 'perimeter',
      label: 'Perímetro (isósceles)',
      formulaText: 'P = B + b + 2√(((B−b)/2)² + h²)',
      requiredParams: ['B', 'b', 'h'],
      unitPower: 1,
    },
  ],
  rhombus: [
    { id: 'area', label: 'Área', formulaText: 'A = (D · d) / 2', requiredParams: ['D', 'd'], unitPower: 2 },
    {
      id: 'perimeter',
      label: 'Perímetro',
      formulaText: 'P = 4√((D/2)² + (d/2)²)',
      requiredParams: ['D', 'd'],
      unitPower: 1,
    },
  ],
  circle: [
    { id: 'area', label: 'Área', formulaText: 'A = πr²', requiredParams: ['r'], unitPower: 2, usesPi: true },
    { id: 'perimeter', label: 'Perímetro', formulaText: 'P = 2πr', requiredParams: ['r'], unitPower: 1, usesPi: true },
  ],
  sector: [
    {
      id: 'area',
      label: 'Área del sector',
      formulaText: 'A = (θ / 360°) · πr²',
      requiredParams: ['r', 'theta'],
      unitPower: 2,
      usesPi: true,
    },
    {
      id: 'arcLength',
      label: 'Longitud de arco',
      formulaText: 'L = (θ / 360°) · 2πr',
      requiredParams: ['r', 'theta'],
      unitPower: 1,
      usesPi: true,
    },
  ],
  'regular-pentagon': [
    {
      id: 'area',
      label: 'Área',
      formulaText: 'A = (5 · l · a) / 2',
      requiredParams: ['l', 'a'],
      unitPower: 2,
    },
    {
      id: 'perimeter',
      label: 'Perímetro',
      formulaText: 'P = 5l',
      requiredParams: ['l'],
      unitPower: 1,
    },
  ],
  'regular-hexagon': [
    {
      id: 'area',
      label: 'Área',
      formulaText: 'A = (6 · l · a) / 2',
      requiredParams: ['l', 'a'],
      unitPower: 2,
    },
    {
      id: 'perimeter',
      label: 'Perímetro',
      formulaText: 'P = 6l',
      requiredParams: ['l'],
      unitPower: 1,
    },
  ],

  // ---- 3D ----
  cube: [
    { id: 'volume', label: 'Volumen', formulaText: 'V = a³', requiredParams: ['a'], unitPower: 3 },
    { id: 'surfaceArea', label: 'Área total', formulaText: 'A = 6a²', requiredParams: ['a'], unitPower: 2 },
  ],
  'rectangular-prism': [
    { id: 'volume', label: 'Volumen', formulaText: 'V = l · w · h', requiredParams: ['l', 'w', 'h'], unitPower: 3 },
    {
      id: 'surfaceArea',
      label: 'Área total',
      formulaText: 'A = 2(lw + lh + wh)',
      requiredParams: ['l', 'w', 'h'],
      unitPower: 2,
    },
  ],
  'triangular-prism': [
    {
      id: 'volume',
      label: 'Volumen',
      formulaText: 'V = (b · h / 2) · L',
      requiredParams: ['b', 'h', 'L'],
      unitPower: 3,
    },
  ],
  cylinder: [
    { id: 'volume', label: 'Volumen', formulaText: 'V = πr²h', requiredParams: ['r', 'h'], unitPower: 3, usesPi: true },
    {
      id: 'surfaceArea',
      label: 'Área total',
      formulaText: 'A = 2πr(r + h)',
      requiredParams: ['r', 'h'],
      unitPower: 2,
      usesPi: true,
    },
    {
      id: 'lateralArea',
      label: 'Área lateral',
      formulaText: 'A = 2πrh',
      requiredParams: ['r', 'h'],
      unitPower: 2,
      usesPi: true,
    },
  ],
  cone: [
    {
      id: 'volume',
      label: 'Volumen',
      formulaText: 'V = (1/3)πr²h',
      requiredParams: ['r', 'h'],
      unitPower: 3,
      usesPi: true,
      optionalDerivedKeys: ['g'],
    },
    {
      id: 'slantHeight',
      label: 'Generatriz',
      formulaText: 'g = √(r² + h²)',
      requiredParams: ['r', 'h'],
      unitPower: 1,
      unknownParamKeys: ['g'],
    },
    {
      id: 'lateralArea',
      label: 'Área lateral',
      formulaText: 'A = πrg',
      requiredParams: ['r', 'h'],
      unitPower: 2,
      usesPi: true,
      optionalDerivedKeys: ['g'],
    },
    {
      id: 'surfaceArea',
      label: 'Área total',
      formulaText: 'A = πr(r + g)',
      requiredParams: ['r', 'h'],
      unitPower: 2,
      usesPi: true,
      optionalDerivedKeys: ['g'],
    },
  ],
  sphere: [
    { id: 'volume', label: 'Volumen', formulaText: 'V = (4/3)πr³', requiredParams: ['r'], unitPower: 3, usesPi: true },
    { id: 'surfaceArea', label: 'Área superficial', formulaText: 'A = 4πr²', requiredParams: ['r'], unitPower: 2, usesPi: true },
  ],
  hemisphere: [
    { id: 'volume', label: 'Volumen', formulaText: 'V = (2/3)πr³', requiredParams: ['r'], unitPower: 3, usesPi: true },
    { id: 'surfaceArea', label: 'Área total', formulaText: 'A = 3πr²', requiredParams: ['r'], unitPower: 2, usesPi: true },
  ],
  'square-pyramid': [
    {
      id: 'volume',
      label: 'Volumen',
      formulaText: 'V = (1/3)b²h',
      requiredParams: ['b', 'h'],
      unitPower: 3,
      optionalDerivedKeys: ['a'],
    },
    {
      id: 'surfaceArea',
      label: 'Área total',
      formulaText: 'A = b² + 2ba',
      requiredParams: ['b', 'h'],
      unitPower: 2,
      optionalDerivedKeys: ['a'],
    },
    {
      id: 'lateralArea',
      label: 'Área lateral',
      formulaText: 'A = 2ba',
      requiredParams: ['b', 'h'],
      unitPower: 2,
      optionalDerivedKeys: ['a'],
    },
  ],
  'triangular-pyramid': [
    {
      id: 'volume',
      label: 'Volumen',
      formulaText: 'V = (1/3) · (b · h / 2) · H',
      requiredParams: ['b', 'hb', 'H'],
      unitPower: 3,
    },
  ],
};

export function getFigureFormulas(figureId: GeometryFigureId): FigureFormulaDef[] {
  return FIGURE_FORMULAS[figureId] ?? [];
}

export function getDefaultMetricForFigure(figureId: GeometryFigureId): FigureMetricId {
  const formulas = getFigureFormulas(figureId);
  return formulas[0]?.id ?? 'area';
}

export function getFigureFormulaDef(
  figureId: GeometryFigureId,
  metricId?: FigureMetricId
): FigureFormulaDef | undefined {
  const formulas = getFigureFormulas(figureId);
  if (!formulas.length) return undefined;
  return formulas.find((f) => f.id === metricId) ?? formulas[0];
}

/**
 * Sensible default random ranges per figure parameter (always avoiding 1).
 */
export function getDefaultRandomRange(
  figureId: GeometryFigureId,
  paramKey: string
): { min: number; max: number; parity?: 'any' | 'even' | 'odd' } {
  if (paramKey === 'theta') return { min: 30, max: 180, parity: 'even' };
  if (figureId === 'trapezoid' && paramKey === 'B') return { min: 10, max: 18 };
  if (figureId === 'trapezoid' && paramKey === 'b') return { min: 4, max: 9 };
  if (figureId === 'rhombus' && paramKey === 'D') return { min: 10, max: 18, parity: 'even' };
  if (figureId === 'rhombus' && paramKey === 'd') return { min: 4, max: 9, parity: 'even' };
  if (figureId === 'sphere' || figureId === 'hemisphere' || figureId === 'circle' || figureId === 'cylinder' || figureId === 'cone') {
    if (paramKey === 'r') return { min: 2, max: 9 };
    if (paramKey === 'h') return { min: 4, max: 15 };
  }
  if (paramKey === 'b' || paramKey === 'h' || paramKey === 'hb') {
    return { min: 3, max: 12 };
  }
  return { min: 2, max: 12 };
}

/**
 * Builds a complete `paramConfigs` object with every parameter required for the
 * active formula set to clean random integer ranges (one-click randomize).
 */
export function buildRandomParamConfigsForFigure(figure: QuestionFigure): QuestionFigure {
  const formula = getFigureFormulaDef(figure.id, figure.evaluateMetric);
  const def = GEOMETRY_MAP[figure.id];
  if (!def) return figure;
  const required = new Set(formula?.requiredParams ?? def.params.map((p) => p.key));
  const unknownSet = new Set(formula?.unknownParamKeys ?? []);
  const nextConfigs: Record<string, FigureParamConfig> = { ...(figure.paramConfigs ?? {}) };
  const nextLabels: Record<string, string> = { ...figure.labels };

  for (const param of def.params) {
    if (unknownSet.has(param.key)) {
      nextConfigs[param.key] = { mode: 'fixed' };
      nextLabels[param.key] = '?';
    } else if (required.has(param.key)) {
      const range = getDefaultRandomRange(figure.id, param.key);
      nextConfigs[param.key] = {
        mode: 'random',
        min: range.min,
        max: range.max,
        parity: range.parity ?? 'any',
      };
    } else {
      nextConfigs[param.key] = nextConfigs[param.key] ?? { mode: 'fixed' };
    }
  }

  return {
    ...figure,
    unit: figure.unit ?? 'cm',
    evaluateMetric: formula?.id ?? getDefaultMetricForFigure(figure.id),
    paramConfigs: nextConfigs,
    labels: nextLabels,
  };
}

/**
 * Parses a leading positive finite number from a dimension label string
 * such as `"5 cm"`, `"12.5 m"`, `"60°"`, `"4,2 u"`. Rejects symbols like `"r"`.
 */
export function parseDimensionNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*(?:mm|cm|m|u|°|deg|grados)?$/i);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  return val;
}

/** Detects explicit or label-inferred unit for a figure. */
export function detectDimensionUnit(figure: QuestionFigure): FigureUnit {
  if (figure.unit !== undefined) return figure.unit;
  for (const val of Object.values(figure.labels ?? {})) {
    if (!val) continue;
    const m = val.trim().match(/^\d+(?:[.,]\d+)?\s*(mm|cm|m|u)$/i);
    if (m) {
      const found = m[1].toLowerCase();
      if (found === 'mm' || found === 'cm' || found === 'm' || found === 'u') return found;
    }
  }
  return '';
}

export function formatMetricUnit(unit: FigureUnit, power: 1 | 2 | 3): string {
  if (!unit) return '';
  if (power === 1) return unit;
  if (power === 2) return `${unit}²`;
  return `${unit}³`;
}

function formatNumberClean(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val - Math.round(val)) < 1e-9) return String(Math.round(val));
  const decimals = Math.abs(val) >= 100 ? 2 : 2;
  return val.toFixed(decimals).replace(/\.?0+$/, '');
}

function formatAnswerWithUnit(
  numeric: number,
  unitStr: string,
  usePi: boolean
): string {
  if (usePi) {
    const coeff = numeric / Math.PI;
    const coeffStr = formatNumberClean(coeff);
    const body = Math.abs(coeff - 1) < 1e-9 ? 'π' : `${coeffStr}π`;
    return unitStr ? `${body} ${unitStr}` : body;
  }
  const numStr = formatNumberClean(numeric);
  return unitStr ? `${numStr} ${unitStr}` : numStr;
}

/** Formats a numeric random parameter value into its display label on the figure. */
export function formatParamDisplayLabel(
  paramKey: string,
  val: number,
  unit: FigureUnit
): string {
  const numStr = formatNumberClean(val);
  if (paramKey === 'theta') return `${numStr}°`;
  return unit ? `${numStr} ${unit}` : numStr;
}

function buildParamPool(cfg: FigureParamConfig, fallbackMin: number, fallbackMax: number): number[] {
  if (cfg.allowedValues && cfg.allowedValues.length > 0) {
    const out = new Set<number>();
    for (const v of cfg.allowedValues) {
      // Regla global de Atenea: ningún valor aleatorio puede ser 1
      if (Number.isFinite(v) && v > 0 && v !== 1) out.add(v);
    }
    return Array.from(out);
  }
  const rawMin = typeof cfg.min === 'number' && Number.isFinite(cfg.min) ? cfg.min : fallbackMin;
  const rawMax = typeof cfg.max === 'number' && Number.isFinite(cfg.max) ? cfg.max : fallbackMax;
  const lo = Math.max(0.1, Math.min(rawMin, rawMax));
  const hi = Math.max(lo, Math.max(rawMin, rawMax));
  const pool: number[] = [];
  for (let v = Math.ceil(lo); v <= Math.floor(hi); v += 1) {
    // Regla global de Atenea: ningún valor aleatorio puede ser 1
    if (v <= 0 || v === 1) continue;
    if (cfg.parity === 'even' && v % 2 !== 0) continue;
    if (cfg.parity === 'odd' && v % 2 === 0) continue;
    pool.push(v);
  }
  return pool;
}

export interface ResolvedFigureResult {
  figure: QuestionFigure;
  values: Record<string, number>;
  warning?: string;
}

/**
 * Deterministically resolves any random parameters on a `QuestionFigure`,
 * enforces geometric constraints (`B > b`, `D > d`, never `1`), and returns a
 * cloned figure whose `labels` contain the rolled numbers ready for SVG/PDF.
 */
export function resolveFigureParams(
  figure: QuestionFigure,
  rng: () => number
): ResolvedFigureResult {
  const def = GEOMETRY_MAP[figure.id];
  if (!def) return { figure, values: {} };

  const unit = detectDimensionUnit(figure);
  const formula = getFigureFormulaDef(figure.id, figure.evaluateMetric);
  const unknownSet = new Set(formula?.unknownParamKeys ?? []);
  const nextLabels: Record<string, string> = { ...figure.labels };
  const values: Record<string, number> = {};
  let warning: string | undefined;

  const isRandom = (key: string) => figure.paramConfigs?.[key]?.mode === 'random';

  // Build candidate pools for random params
  const pools: Record<string, number[]> = {};
  for (const param of def.params) {
    const cfg = figure.paramConfigs?.[param.key];
    if (cfg?.mode === 'random' && !unknownSet.has(param.key)) {
      const defRange = getDefaultRandomRange(figure.id, param.key);
      let pool = buildParamPool(cfg, defRange.min, defRange.max);
      if (param.key === 'theta') {
        pool = pool.filter((v) => v >= 15 && v <= 345);
        // Prefer clean multiples of 15° or 10° when the range is broad
        const cleanAngles = pool.filter((v) => v % 15 === 0);
        if (cleanAngles.length >= 2) pool = cleanAngles;
      }
      if (pool.length === 0) {
        pool = [Math.max(2, Math.round(defRange.min))];
        warning =
          'Algún rango de la figura no dejó valores válidos (recuerda que ningún valor aleatorio puede ser 1).';
      }
      pools[param.key] = pool;
    } else {
      const fixedVal = parseDimensionNumber(figure.labels[param.key]);
      if (fixedVal !== null && !unknownSet.has(param.key)) {
        values[param.key] = fixedVal;
      }
    }
  }

  // Draw random params respecting geometric invariants (B > b for trapezoid, D > d for rhombus)
  const drawOnce = () => {
    const drawn: Record<string, number> = {};
    for (const key of Object.keys(pools)) {
      const pool = pools[key];
      drawn[key] = pool[Math.floor(rng() * pool.length)];
    }
    return drawn;
  };

  let picked = drawOnce();
  if (figure.id === 'trapezoid' || figure.id === 'rhombus') {
    const bigKey = figure.id === 'trapezoid' ? 'B' : 'D';
    const smallKey = figure.id === 'trapezoid' ? 'b' : 'd';
    let ok = false;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const big = isRandom(bigKey) ? picked[bigKey] : values[bigKey];
      const small = isRandom(smallKey) ? picked[smallKey] : values[smallKey];
      if (big === undefined || small === undefined || big > small) {
        ok = true;
        break;
      }
      picked = drawOnce();
    }
    if (!ok && isRandom(bigKey) && isRandom(smallKey) && picked[bigKey] <= picked[smallKey]) {
      // Ensure big > small deterministically
      const tmp = picked[bigKey];
      picked[bigKey] = Math.max(tmp, picked[smallKey] + 2);
      if (picked[bigKey] === 1) picked[bigKey] = 4;
    }
  }

  for (const [key, val] of Object.entries(picked)) {
    values[key] = val;
    nextLabels[key] = formatParamDisplayLabel(key, val, unit);
  }

  // Keep target unknown labeled cleanly without spoiling the answer
  for (const unk of unknownSet) {
    const cur = nextLabels[unk]?.trim();
    if (!cur || parseDimensionNumber(cur) !== null) {
      nextLabels[unk] = '?';
    }
  }

  // If derived optional param is fixed as numeric, keep it; if blank/symbol while evaluating
  // e.g. cone lateralArea with r & h, compute g quietly for the formula without overwriting user's label unless it's blank
  if (figure.id === 'cone' && values.r !== undefined && values.h !== undefined && values.g === undefined) {
    values.g = Math.sqrt(values.r ** 2 + values.h ** 2);
  }
  if (figure.id === 'square-pyramid' && values.b !== undefined && values.h !== undefined && values.a === undefined) {
    values.a = Math.sqrt((values.b / 2) ** 2 + values.h ** 2);
  }
  if (figure.id === 'right-triangle' && values.b !== undefined && values.h !== undefined && values.c === undefined) {
    values.c = Math.sqrt(values.b ** 2 + values.h ** 2);
  }

  return {
    figure: {
      ...figure,
      labels: nextLabels,
    },
    values,
    warning,
  };
}

export interface FigureEvalResult {
  metricId: FigureMetricId;
  metricLabel: string;
  formulaText: string;
  value: number;
  unitStr: string;
  isExactPi: boolean;
  correctLabel: string;
  distractors: string[];
  resolvedValues: Record<string, number>;
}

/**
 * Evaluates a figure's chosen (or default) formula from its resolved numeric values
 * and creates plausible formula-based distractors for multiple-choice options.
 */
export function evaluateFigureFormula(
  figure: QuestionFigure,
  metricId?: FigureMetricId,
  overrideValues?: Record<string, number>
): { metricId: FigureMetricId; metricLabel: string; formulaText: string; value: number; unitStr: string; isExactPi: boolean; rawDistractors: number[]; resolvedValues: Record<string, number> } | null {
  const formula = getFigureFormulaDef(figure.id, metricId ?? figure.evaluateMetric);
  if (!formula) return null;

  const vals: Record<string, number> = {};
  const def = GEOMETRY_MAP[figure.id];
  if (!def) return null;
  for (const param of def.params) {
    if (overrideValues && Number.isFinite(overrideValues[param.key]) && overrideValues[param.key] > 0) {
      vals[param.key] = overrideValues[param.key];
    } else {
      const parsed = parseDimensionNumber(figure.labels[param.key]);
      if (parsed !== null) vals[param.key] = parsed;
    }
  }

  // Check all required params exist
  for (const req of formula.requiredParams) {
    if (!Number.isFinite(vals[req]) || vals[req] <= 0) return null;
  }

  let value = 0;
  const alts: number[] = [];

  switch (figure.id) {
    case 'square': {
      const { l } = vals;
      if (formula.id === 'area') {
        value = l * l;
        alts.push(4 * l, 2 * l, (l + 1) ** 2, Math.max(1, (l - 1) ** 2), l * (l + 2));
      } else {
        value = 4 * l;
        alts.push(l * l, 2 * l, 3 * l, 4 * (l + 1), 4 * Math.max(1, l - 1));
      }
      break;
    }
    case 'rectangle': {
      const { b, h } = vals;
      if (formula.id === 'area') {
        value = b * h;
        alts.push(2 * (b + h), (b * h) / 2, b + h, (b + 1) * h, b * (h + 1));
      } else {
        value = 2 * (b + h);
        alts.push(b + h, b * h, 2 * b + h, b + 2 * h, 2 * (b + h) + 2);
      }
      break;
    }
    case 'triangle': {
      const { b, h } = vals;
      value = (b * h) / 2;
      alts.push(b * h, b + h, 2 * b * h, ((b + 1) * h) / 2, (b * (h + 1)) / 2);
      break;
    }
    case 'right-triangle': {
      const { b, h } = vals;
      const c = Math.sqrt(b * b + h * h);
      if (formula.id === 'area') {
        value = (b * h) / 2;
        alts.push(b * h, (b * c) / 2, b + h, ((b + 1) * h) / 2);
      } else if (formula.id === 'hypotenuse') {
        value = c;
        alts.push(b + h, b * b + h * h, Math.abs(b - h) + 1, c + 1, c * 1.25);
      } else {
        value = b + h + c;
        alts.push(b + h, (b * h) / 2, b + h + 2 * c, b + c, value + 2);
      }
      break;
    }
    case 'parallelogram': {
      if (formula.id === 'area') {
        const { b, h } = vals;
        value = b * h;
        alts.push((b * h) / 2, 2 * (b + h), b + h, (b + 1) * h);
      } else {
        const { b, a } = vals;
        value = 2 * (b + a);
        alts.push(b + a, b * a, 2 * b + a, value + 2);
      }
      break;
    }
    case 'trapezoid': {
      const { B, b, h } = vals;
      if (B <= b) return null;
      if (formula.id === 'area') {
        value = ((B + b) * h) / 2;
        alts.push((B + b) * h, (B - b) * h / 2, (B * b * h) / 2, B + b + h, ((B + b) * (h + 1)) / 2);
      } else {
        const leg = Math.sqrt(((B - b) / 2) ** 2 + h * h);
        value = B + b + 2 * leg;
        alts.push(B + b + leg, B + b + 2 * h, ((B + b) * h) / 2, value + 2);
      }
      break;
    }
    case 'rhombus': {
      const { D, d } = vals;
      if (D <= d) return null;
      if (formula.id === 'area') {
        value = (D * d) / 2;
        alts.push(D * d, 2 * (D + d), D + d, ((D + 2) * d) / 2);
      } else {
        const side = Math.sqrt((D / 2) ** 2 + (d / 2) ** 2);
        value = 4 * side;
        alts.push(2 * side, (D * d) / 2, 2 * (D + d), D + d);
      }
      break;
    }
    case 'circle': {
      const { r } = vals;
      if (formula.id === 'area') {
        value = Math.PI * r * r;
        alts.push(2 * Math.PI * r, Math.PI * r, (Math.PI * r * r) / 2, 4 * Math.PI * r * r, Math.PI * (r + 1) ** 2);
      } else {
        value = 2 * Math.PI * r;
        alts.push(Math.PI * r * r, Math.PI * r, 4 * Math.PI * r, 2 * Math.PI * (r + 1));
      }
      break;
    }
    case 'sector': {
      const { r, theta } = vals;
      const frac = theta / 360;
      if (formula.id === 'area') {
        value = frac * Math.PI * r * r;
        alts.push(Math.PI * r * r, frac * 2 * Math.PI * r, (theta / 180) * Math.PI * r * r, frac * Math.PI * r);
      } else {
        value = frac * 2 * Math.PI * r;
        alts.push(2 * Math.PI * r, frac * Math.PI * r * r, frac * Math.PI * r, (theta / 180) * 2 * Math.PI * r);
      }
      break;
    }
    case 'regular-pentagon': {
      const { l } = vals;
      if (formula.id === 'perimeter') {
        value = 5 * l;
        alts.push(6 * l, 4 * l, l * l, 5 * (l + 1));
      } else {
        const { a } = vals;
        value = (5 * l * a) / 2;
        alts.push(5 * l * a, 5 * l, (6 * l * a) / 2, l * a);
      }
      break;
    }
    case 'regular-hexagon': {
      const { l } = vals;
      if (formula.id === 'perimeter') {
        value = 6 * l;
        alts.push(5 * l, 4 * l, l * l, 6 * (l + 1));
      } else {
        const { a } = vals;
        value = (6 * l * a) / 2;
        alts.push(6 * l * a, 6 * l, (5 * l * a) / 2, 3 * l * (a + 1));
      }
      break;
    }
    case 'cube': {
      const { a } = vals;
      if (formula.id === 'volume') {
        value = a * a * a;
        alts.push(6 * a * a, a * a, 4 * a * a, 3 * a, (a + 1) ** 3);
      } else {
        value = 6 * a * a;
        alts.push(a * a * a, 4 * a * a, a * a, 12 * a, 6 * (a + 1) ** 2);
      }
      break;
    }
    case 'rectangular-prism': {
      const { l, w, h } = vals;
      if (formula.id === 'volume') {
        value = l * w * h;
        alts.push(2 * (l * w + l * h + w * h), l * w + h, (l * w * h) / 2, (l + 1) * w * h);
      } else {
        value = 2 * (l * w + l * h + w * h);
        alts.push(l * w + l * h + w * h, l * w * h, 4 * (l + w + h), value + 2 * l);
      }
      break;
    }
    case 'triangular-prism': {
      const { b, h, L } = vals;
      value = ((b * h) / 2) * L;
      alts.push(b * h * L, ((b * h) / 2) + L, ((b * h) / 3) * L, b * L + h, (((b + 1) * h) / 2) * L);
      break;
    }
    case 'cylinder': {
      const { r, h } = vals;
      if (formula.id === 'volume') {
        value = Math.PI * r * r * h;
        alts.push(2 * Math.PI * r * h, (Math.PI * r * r * h) / 3, Math.PI * r * h, 2 * Math.PI * r * (r + h));
      } else if (formula.id === 'surfaceArea') {
        value = 2 * Math.PI * r * (r + h);
        alts.push(2 * Math.PI * r * h, Math.PI * r * (r + h), Math.PI * r * r * h, Math.PI * r * r + 2 * Math.PI * r * h);
      } else {
        value = 2 * Math.PI * r * h;
        alts.push(Math.PI * r * h, 2 * Math.PI * r * (r + h), Math.PI * r * r * h, 2 * Math.PI * r * (h + 1));
      }
      break;
    }
    case 'cone': {
      const { r, h } = vals;
      const g = Number.isFinite(vals.g) && vals.g > 0 ? vals.g : Math.sqrt(r * r + h * h);
      if (formula.id === 'volume') {
        value = (Math.PI * r * r * h) / 3;
        alts.push(Math.PI * r * r * h, (Math.PI * r * r * h) / 2, (2 * Math.PI * r * r * h) / 3, Math.PI * r * h);
      } else if (formula.id === 'slantHeight') {
        value = g;
        alts.push(r + h, r * r + h * h, g + 1, Math.max(1, g - 1), Math.abs(h - r) + 1);
      } else if (formula.id === 'lateralArea') {
        value = Math.PI * r * g;
        alts.push(2 * Math.PI * r * g, Math.PI * r * (r + g), Math.PI * r * h, (Math.PI * r * g) / 2);
      } else {
        value = Math.PI * r * (r + g);
        alts.push(Math.PI * r * g, 2 * Math.PI * r * (r + g), Math.PI * r * (r + h), Math.PI * r * r + 2 * Math.PI * r * g);
      }
      break;
    }
    case 'sphere': {
      const { r } = vals;
      if (formula.id === 'volume') {
        value = (4 / 3) * Math.PI * r * r * r;
        alts.push(4 * Math.PI * r * r, (2 / 3) * Math.PI * r * r * r, Math.PI * r * r * r, (4 / 3) * Math.PI * r * r);
      } else {
        value = 4 * Math.PI * r * r;
        alts.push(2 * Math.PI * r * r, (4 / 3) * Math.PI * r * r * r, Math.PI * r * r, 4 * Math.PI * r);
      }
      break;
    }
    case 'hemisphere': {
      const { r } = vals;
      if (formula.id === 'volume') {
        value = (2 / 3) * Math.PI * r * r * r;
        alts.push((4 / 3) * Math.PI * r * r * r, 3 * Math.PI * r * r, 2 * Math.PI * r * r * r, (1 / 3) * Math.PI * r * r * r);
      } else {
        value = 3 * Math.PI * r * r;
        alts.push(2 * Math.PI * r * r, 4 * Math.PI * r * r, Math.PI * r * r, (2 / 3) * Math.PI * r * r * r);
      }
      break;
    }
    case 'square-pyramid': {
      const { b, h } = vals;
      const a = Number.isFinite(vals.a) && vals.a > 0 ? vals.a : Math.sqrt((b / 2) ** 2 + h * h);
      if (formula.id === 'volume') {
        value = (b * b * h) / 3;
        alts.push(b * b * h, (b * b * h) / 2, (b * h) / 3, (2 * b * b * h) / 3);
      } else if (formula.id === 'lateralArea') {
        value = 2 * b * a;
        alts.push(b * b + 2 * b * a, 4 * b * a, b * a, 2 * b * h);
      } else {
        value = b * b + 2 * b * a;
        alts.push(2 * b * a, b * b + 4 * b * a, b * b + 2 * b * h, (b * b * h) / 3);
      }
      break;
    }
    case 'triangular-pyramid': {
      const { b, hb, H } = vals;
      value = (((b * hb) / 2) * H) / 3;
      alts.push((b * hb * H) / 2, (b * hb * H) / 3, b * hb * H, ((b * hb) / 2) * H / 2);
      break;
    }
  }

  if (!Number.isFinite(value) || value <= 0) return null;

  const unit = detectDimensionUnit(figure);
  const unitStr = formatMetricUnit(unit, formula.unitPower);
  const isExactPi = Boolean(formula.usesPi && figure.piMode === 'exactPi');

  return {
    metricId: formula.id,
    metricLabel: formula.label,
    formulaText: formula.formulaText,
    value,
    unitStr,
    isExactPi,
    rawDistractors: alts.filter((n) => Number.isFinite(n) && n > 0),
    resolvedValues: vals,
  };
}

/**
 * Generates formatted correct option label + distinct plausible distractors
 * from an evaluated figure formula.
 */
export function buildFigureOptions(
  figure: QuestionFigure,
  neededDistractors: number,
  rng: () => number,
  overrideValues?: Record<string, number>
): FigureEvalResult | null {
  const ev = evaluateFigureFormula(figure, figure.evaluateMetric, overrideValues);
  if (!ev) return null;

  const correctLabel = formatAnswerWithUnit(ev.value, ev.unitStr, ev.isExactPi);
  const seen = new Set<string>([correctLabel]);
  const pool: string[] = [];

  for (const raw of ev.rawDistractors) {
    const lbl = formatAnswerWithUnit(raw, ev.unitStr, ev.isExactPi);
    if (!seen.has(lbl)) {
      seen.add(lbl);
      pool.push(lbl);
    }
  }

  const picked = shuffleWithRng(pool, rng).slice(0, neededDistractors);

  // Guaranteed distinct positive fallback distractors if formula list ran short
  const baseUnit = ev.isExactPi ? Math.PI : 1;
  const baseVal = ev.value / baseUnit;
  const multipliers = [0.5, 1.5, 1.25, 0.75, 2, 0.6];
  for (const m of multipliers) {
    if (picked.length >= neededDistractors) break;
    const cand = ev.value * m;
    if (cand > 0) {
      const lbl = formatAnswerWithUnit(cand, ev.unitStr, ev.isExactPi);
      if (!seen.has(lbl)) {
        seen.add(lbl);
        picked.push(lbl);
      }
    }
  }
  let bump = 1;
  while (picked.length < neededDistractors) {
    const cand = (Math.max(1, baseVal) + bump * (baseVal >= 20 ? 4 : 2)) * baseUnit;
    const lbl = formatAnswerWithUnit(cand, ev.unitStr, ev.isExactPi);
    if (!seen.has(lbl)) {
      seen.add(lbl);
      picked.push(lbl);
    }
    bump += 1;
  }

  return {
    metricId: ev.metricId,
    metricLabel: ev.metricLabel,
    formulaText: ev.formulaText,
    value: ev.value,
    unitStr: ev.unitStr,
    isExactPi: ev.isExactPi,
    correctLabel,
    distractors: picked,
    resolvedValues: ev.resolvedValues,
  };
}

/**
 * Checks whether a figure can automatically generate multiple-choice options
 * (all required parameters are either random or valid positive numbers).
 */
export function isFigureEvaluatable(figure?: QuestionFigure): boolean {
  if (!figure) return false;
  const formula = getFigureFormulaDef(figure.id, figure.evaluateMetric);
  if (!formula) return false;
  for (const req of formula.requiredParams) {
    const cfg = figure.paramConfigs?.[req];
    if (cfg?.mode === 'random') continue;
    const parsed = parseDimensionNumber(figure.labels[req]);
    if (parsed === null) return false;
  }
  // Respect geometric inequality on fixed trapezoid/rhombus
  if (figure.id === 'trapezoid') {
    const bigCfg = figure.paramConfigs?.B?.mode === 'random';
    const smallCfg = figure.paramConfigs?.b?.mode === 'random';
    if (!bigCfg && !smallCfg) {
      const B = parseDimensionNumber(figure.labels.B);
      const b = parseDimensionNumber(figure.labels.b);
      if (B !== null && b !== null && B <= b) return false;
    }
  }
  if (figure.id === 'rhombus') {
    const bigCfg = figure.paramConfigs?.D?.mode === 'random';
    const smallCfg = figure.paramConfigs?.d?.mode === 'random';
    if (!bigCfg && !smallCfg) {
      const D = parseDimensionNumber(figure.labels.D);
      const d = parseDimensionNumber(figure.labels.d);
      if (D !== null && d !== null && D <= d) return false;
    }
  }
  return true;
}
