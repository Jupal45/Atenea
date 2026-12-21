import type {
  FigureAlign,
  FigureSize,
  GeometryDimension,
  GeometryFigureId,
  QuestionFigure,
} from '../types/exam';

export interface FigureParamDef {
  key: string;
  /** Human-readable Spanish field label in the editor */
  label: string;
  /** Default mathematical symbol shown on the figure */
  defaultSymbol: string;
  /** Example value hint for input placeholder */
  placeholder: string;
}

export interface GeometryFigureDef {
  id: GeometryFigureId;
  name: string;
  dimension: GeometryDimension;
  formulaHint: string;
  description: string;
  params: FigureParamDef[];
}

export const FIGURE_VIEWBOX_W = 120;
export const FIGURE_VIEWBOX_H = 90;

export const FIGURE_SIZE_DIMENSIONS_MM: Record<FigureSize, { widthMm: number; heightMm: number }> = {
  sm: { widthMm: 46, heightMm: 34.5 },
  md: { widthMm: 64, heightMm: 48 },
  lg: { widthMm: 86, heightMm: 64.5 },
};

export const GEOMETRY_CATALOG: GeometryFigureDef[] = [
  // ---- 2D: Figuras planas ----
  {
    id: 'square',
    name: 'Cuadrado',
    dimension: '2d',
    formulaHint: 'A = l² · P = 4l',
    description: 'Cuatro lados iguales y ángulos rectos.',
    params: [{ key: 'l', label: 'Lado (l)', defaultSymbol: 'l', placeholder: 'Ej. 6 cm' }],
  },
  {
    id: 'rectangle',
    name: 'Rectángulo',
    dimension: '2d',
    formulaHint: 'A = b · h',
    description: 'Base y altura con ángulos rectos.',
    params: [
      { key: 'b', label: 'Base (b)', defaultSymbol: 'b', placeholder: 'Ej. 10 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 6 cm' },
    ],
  },
  {
    id: 'triangle',
    name: 'Triángulo',
    dimension: '2d',
    formulaHint: 'A = (b · h) / 2',
    description: 'Triángulo con altura perpendicular trazada.',
    params: [
      { key: 'b', label: 'Base (b)', defaultSymbol: 'b', placeholder: 'Ej. 12 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 8 cm' },
    ],
  },
  {
    id: 'right-triangle',
    name: 'Triángulo rectángulo',
    dimension: '2d',
    formulaHint: 'A = (b · h) / 2 · c² = b² + h²',
    description: 'Ángulo recto marcado con catetos e hipotenusa.',
    params: [
      { key: 'b', label: 'Cateto base (b)', defaultSymbol: 'b', placeholder: 'Ej. 3 cm' },
      { key: 'h', label: 'Cateto altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 4 cm' },
      { key: 'c', label: 'Hipotenusa (c)', defaultSymbol: 'c', placeholder: 'Ej. 5 cm' },
    ],
  },
  {
    id: 'parallelogram',
    name: 'Paralelogramo',
    dimension: '2d',
    formulaHint: 'A = b · h',
    description: 'Lados opuestos paralelos con altura punteada.',
    params: [
      { key: 'b', label: 'Base (b)', defaultSymbol: 'b', placeholder: 'Ej. 10 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 5 cm' },
      { key: 'a', label: 'Lado oblicuo (a)', defaultSymbol: 'a', placeholder: 'Ej. 6 cm' },
    ],
  },
  {
    id: 'trapezoid',
    name: 'Trapecio',
    dimension: '2d',
    formulaHint: 'A = (B + b) · h / 2',
    description: 'Bases paralelas mayor y menor con altura.',
    params: [
      { key: 'B', label: 'Base mayor (B)', defaultSymbol: 'B', placeholder: 'Ej. 14 cm' },
      { key: 'b', label: 'Base menor (b)', defaultSymbol: 'b', placeholder: 'Ej. 8 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 6 cm' },
    ],
  },
  {
    id: 'rhombus',
    name: 'Rombo',
    dimension: '2d',
    formulaHint: 'A = (D · d) / 2',
    description: 'Diagonales perpendiculares mayor y menor.',
    params: [
      { key: 'D', label: 'Diagonal mayor (D)', defaultSymbol: 'D', placeholder: 'Ej. 12 cm' },
      { key: 'd', label: 'Diagonal menor (d)', defaultSymbol: 'd', placeholder: 'Ej. 8 cm' },
    ],
  },
  {
    id: 'circle',
    name: 'Círculo',
    dimension: '2d',
    formulaHint: 'A = πr² · P = 2πr',
    description: 'Circunferencia con centro y radio señalado.',
    params: [{ key: 'r', label: 'Radio (r)', defaultSymbol: 'r', placeholder: 'Ej. 5 cm' }],
  },
  {
    id: 'sector',
    name: 'Sector circular',
    dimension: '2d',
    formulaHint: 'A = (θ / 360°) · πr²',
    description: 'Fracción circular con ángulo central y radio.',
    params: [
      { key: 'r', label: 'Radio (r)', defaultSymbol: 'r', placeholder: 'Ej. 6 cm' },
      { key: 'theta', label: 'Ángulo (θ)', defaultSymbol: 'θ', placeholder: 'Ej. 60°' },
    ],
  },
  {
    id: 'regular-pentagon',
    name: 'Pentágono regular',
    dimension: '2d',
    formulaHint: 'A = (P · a) / 2',
    description: 'Cinco lados iguales con apotema marcada.',
    params: [
      { key: 'l', label: 'Lado (l)', defaultSymbol: 'l', placeholder: 'Ej. 6 cm' },
      { key: 'a', label: 'Apotema (a)', defaultSymbol: 'a', placeholder: 'Ej. 4.1 cm' },
    ],
  },
  {
    id: 'regular-hexagon',
    name: 'Hexágono regular',
    dimension: '2d',
    formulaHint: 'A = (P · a) / 2',
    description: 'Seis lados iguales con apotema marcada.',
    params: [
      { key: 'l', label: 'Lado (l)', defaultSymbol: 'l', placeholder: 'Ej. 5 cm' },
      { key: 'a', label: 'Apotema (a)', defaultSymbol: 'a', placeholder: 'Ej. 4.3 cm' },
    ],
  },

  // ---- 3D: Cuerpos geométricos ----
  {
    id: 'cube',
    name: 'Cubo',
    dimension: '3d',
    formulaHint: 'V = a³ · Área total = 6a²',
    description: 'Poliedro de seis caras cuadradas con aristas ocultas.',
    params: [{ key: 'a', label: 'Arista (a)', defaultSymbol: 'a', placeholder: 'Ej. 5 cm' }],
  },
  {
    id: 'rectangular-prism',
    name: 'Prisma rectangular',
    dimension: '3d',
    formulaHint: 'V = l · w · h',
    description: 'Ortoedro en perspectiva con largo, ancho y altura.',
    params: [
      { key: 'l', label: 'Largo (l)', defaultSymbol: 'l', placeholder: 'Ej. 8 cm' },
      { key: 'w', label: 'Ancho (w)', defaultSymbol: 'w', placeholder: 'Ej. 4 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 5 cm' },
    ],
  },
  {
    id: 'triangular-prism',
    name: 'Prisma triangular',
    dimension: '3d',
    formulaHint: 'V = (b · h / 2) · L',
    description: 'Bases triangulares paralelas con longitud L.',
    params: [
      { key: 'b', label: 'Base (b)', defaultSymbol: 'b', placeholder: 'Ej. 6 cm' },
      { key: 'h', label: 'Altura base (h)', defaultSymbol: 'h', placeholder: 'Ej. 4 cm' },
      { key: 'L', label: 'Largo (L)', defaultSymbol: 'L', placeholder: 'Ej. 10 cm' },
    ],
  },
  {
    id: 'cylinder',
    name: 'Cilindro',
    dimension: '3d',
    formulaHint: 'V = πr²h · Área = 2πr(r + h)',
    description: 'Bases circulares con radio y altura.',
    params: [
      { key: 'r', label: 'Radio (r)', defaultSymbol: 'r', placeholder: 'Ej. 4 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 10 cm' },
    ],
  },
  {
    id: 'cone',
    name: 'Cono',
    dimension: '3d',
    formulaHint: 'V = (1/3)πr²h',
    description: 'Base circular, vértice superior, altura y generatriz.',
    params: [
      { key: 'r', label: 'Radio (r)', defaultSymbol: 'r', placeholder: 'Ej. 3 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 4 cm' },
      { key: 'g', label: 'Generatriz (g)', defaultSymbol: 'g', placeholder: 'Ej. 5 cm' },
    ],
  },
  {
    id: 'sphere',
    name: 'Esfera',
    dimension: '3d',
    formulaHint: 'V = (4/3)πr³ · A = 4πr²',
    description: 'Sólido redondo con ecuador en perspectiva y radio.',
    params: [{ key: 'r', label: 'Radio (r)', defaultSymbol: 'r', placeholder: 'Ej. 6 cm' }],
  },
  {
    id: 'hemisphere',
    name: 'Semiesfera',
    dimension: '3d',
    formulaHint: 'V = (2/3)πr³ · Área = 3πr²',
    description: 'Media esfera con base circular y radio.',
    params: [{ key: 'r', label: 'Radio (r)', defaultSymbol: 'r', placeholder: 'Ej. 6 cm' }],
  },
  {
    id: 'square-pyramid',
    name: 'Pirámide cuadrangular',
    dimension: '3d',
    formulaHint: 'V = (1/3)b²h',
    description: 'Base cuadrada con altura interior y apotema lateral.',
    params: [
      { key: 'b', label: 'Lado base (b)', defaultSymbol: 'b', placeholder: 'Ej. 6 cm' },
      { key: 'h', label: 'Altura (h)', defaultSymbol: 'h', placeholder: 'Ej. 8 cm' },
      { key: 'a', label: 'Apotema lateral (a)', defaultSymbol: 'a', placeholder: 'Ej. 8.5 cm' },
    ],
  },
  {
    id: 'triangular-pyramid',
    name: 'Pirámide triangular',
    dimension: '3d',
    formulaHint: 'V = (1/3) · A base · H',
    description: 'Tetraedro / pirámide de base triangular con altura H.',
    params: [
      { key: 'b', label: 'Base (b)', defaultSymbol: 'b', placeholder: 'Ej. 6 cm' },
      { key: 'hb', label: 'Altura de la base', defaultSymbol: 'h', placeholder: 'Ej. 5 cm' },
      { key: 'H', label: 'Altura (H)', defaultSymbol: 'H', placeholder: 'Ej. 9 cm' },
    ],
  },
];

export const GEOMETRY_MAP: Record<GeometryFigureId, GeometryFigureDef> = Object.fromEntries(
  GEOMETRY_CATALOG.map((def) => [def.id, def])
) as Record<GeometryFigureId, GeometryFigureDef>;

export function getFigureDef(id: GeometryFigureId): GeometryFigureDef | undefined {
  return GEOMETRY_MAP[id];
}

export function createDefaultQuestionFigure(
  id: GeometryFigureId,
  existing?: Partial<Pick<QuestionFigure, 'size' | 'align' | 'caption' | 'showLabels' | 'shaded'>>
): QuestionFigure {
  const def = getFigureDef(id);
  const labels: Record<string, string> = {};
  if (def) {
    for (const p of def.params) {
      labels[p.key] = p.defaultSymbol;
    }
  }
  return {
    id,
    labels,
    caption: existing?.caption ?? '',
    size: existing?.size ?? 'md',
    align: existing?.align ?? 'center',
    showLabels: existing?.showLabels ?? true,
    shaded: existing?.shaded ?? false,
  };
}

export function normalizeQuestionFigure(raw: unknown): QuestionFigure | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<QuestionFigure>;
  if (!obj.id || !GEOMETRY_MAP[obj.id]) return undefined;
  const def = GEOMETRY_MAP[obj.id];
  const labels: Record<string, string> = {};
  const rawLabels = obj.labels && typeof obj.labels === 'object' ? obj.labels : {};
  for (const p of def.params) {
    const val = (rawLabels as Record<string, unknown>)[p.key];
    labels[p.key] = typeof val === 'string' ? val : p.defaultSymbol;
  }
  const size: FigureSize =
    obj.size === 'sm' || obj.size === 'md' || obj.size === 'lg' ? obj.size : 'md';
  const align: FigureAlign = obj.align === 'left' || obj.align === 'center' ? obj.align : 'center';
  const unit =
    obj.unit === '' ||
    obj.unit === 'u' ||
    obj.unit === 'mm' ||
    obj.unit === 'cm' ||
    obj.unit === 'm'
      ? obj.unit
      : undefined;
  const validMetrics = new Set([
    'area',
    'perimeter',
    'volume',
    'surfaceArea',
    'lateralArea',
    'hypotenuse',
    'arcLength',
    'slantHeight',
  ]);
  const evaluateMetric =
    typeof obj.evaluateMetric === 'string' && validMetrics.has(obj.evaluateMetric)
      ? (obj.evaluateMetric as QuestionFigure['evaluateMetric'])
      : undefined;
  const piMode = obj.piMode === 'exactPi' || obj.piMode === 'decimal' ? obj.piMode : undefined;

  let paramConfigs: QuestionFigure['paramConfigs'];
  if (obj.paramConfigs && typeof obj.paramConfigs === 'object') {
    const cleaned: NonNullable<QuestionFigure['paramConfigs']> = {};
    for (const p of def.params) {
      const rawCfg = (obj.paramConfigs as Record<string, unknown>)[p.key];
      if (!rawCfg || typeof rawCfg !== 'object') continue;
      const rc = rawCfg as Record<string, unknown>;
      const mode = rc.mode === 'random' ? 'random' : 'fixed';
      const min = typeof rc.min === 'number' && Number.isFinite(rc.min) ? rc.min : undefined;
      const max = typeof rc.max === 'number' && Number.isFinite(rc.max) ? rc.max : undefined;
      const parity =
        rc.parity === 'even' || rc.parity === 'odd' || rc.parity === 'any'
          ? rc.parity
          : undefined;
      const allowedValues = Array.isArray(rc.allowedValues)
        ? rc.allowedValues.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v !== 1)
        : undefined;
      cleaned[p.key] = {
        mode,
        ...(min !== undefined ? { min } : {}),
        ...(max !== undefined ? { max } : {}),
        ...(parity ? { parity } : {}),
        ...(allowedValues && allowedValues.length > 0 ? { allowedValues } : {}),
      };
    }
    if (Object.keys(cleaned).length > 0) paramConfigs = cleaned;
  }

  return {
    id: obj.id,
    labels,
    ...(paramConfigs ? { paramConfigs } : {}),
    ...(unit !== undefined ? { unit } : {}),
    ...(evaluateMetric ? { evaluateMetric } : {}),
    ...(piMode ? { piMode } : {}),
    caption: typeof obj.caption === 'string' ? obj.caption : '',
    size,
    align,
    showLabels: obj.showLabels !== false,
    shaded: false,
  };
}

/** Total vertical space reserved on a PDF page for a question's figure block (mm). */
export function getFigureBlockHeightMm(figure?: QuestionFigure): number {
  if (!figure || !GEOMETRY_MAP[figure.id]) return 0;
  const dims = FIGURE_SIZE_DIMENSIONS_MM[figure.size] ?? FIGURE_SIZE_DIMENSIONS_MM.md;
  const captionH = figure.caption?.trim() ? 5.5 : 0;
  return dims.heightMm + captionH + 5;
}

/* -------------------------------------------------------------------------- */
/* Declarative 1:1 vector scene primitives shared by SVG & jsPDF              */
/* -------------------------------------------------------------------------- */

export interface ScenePoint {
  x: number;
  y: number;
}

export interface ScenePolygon {
  kind: 'polygon';
  points: ScenePoint[];
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
}

export interface SceneLine {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
}

export interface SceneCubicPath {
  kind: 'path';
  /** Start point */
  start: ScenePoint;
  /** Sequence of cubic bezier segments: [cp1x, cp1y, cp2x, cp2y, ex, ey] */
  cubics: Array<[number, number, number, number, number, number]>;
  closed?: boolean;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
}

export interface SceneCircle {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
}

export interface SceneText {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  align?: 'left' | 'center' | 'right';
  color?: string;
  italic?: boolean;
  fontSize?: number;
}

export type ScenePrimitive =
  | ScenePolygon
  | SceneLine
  | SceneCubicPath
  | SceneCircle
  | SceneText;

export interface FigureScene {
  width: number;
  height: number;
  primitives: ScenePrimitive[];
}

const INK = '#18181B';
const MUTED = '#52525B';
const NAVY = '#18181B';
const FILL_WHITE = '#FFFFFF';

const KAPPA = 0.5522847498;

/** Generates cubic bezier segments for an axis-aligned ellipse half/full arc. */
function ellipseArcCubics(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  which: 'full' | 'top' | 'bottom'
): { start: ScenePoint; cubics: Array<[number, number, number, number, number, number]>; closed: boolean } {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  if (which === 'top') {
    return {
      start: { x: cx - rx, y: cy },
      cubics: [
        [cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry],
        [cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy],
      ],
      closed: false,
    };
  }
  if (which === 'bottom') {
    return {
      start: { x: cx - rx, y: cy },
      cubics: [
        [cx - rx, cy + ky, cx - kx, cy + ry, cx, cy + ry],
        [cx + kx, cy + ry, cx + rx, cy + ky, cx + rx, cy],
      ],
      closed: false,
    };
  }
  return {
    start: { x: cx + rx, y: cy },
    cubics: [
      [cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry],
      [cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy],
      [cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry],
      [cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy],
    ],
    closed: true,
  };
}

/** Small square marker indicating a 90° angle at corner (x, y). */
function rightAngleLines(
  x: number,
  y: number,
  dx: number,
  dy: number,
  color = NAVY
): SceneLine[] {
  return [
    { kind: 'line', x1: x + dx, y1: y, x2: x + dx, y2: y + dy, stroke: color, strokeWidth: 0.9 },
    { kind: 'line', x1: x, y1: y + dy, x2: x + dx, y2: y + dy, stroke: color, strokeWidth: 0.9 },
  ];
}

function regularPolygonPoints(cx: number, cy: number, r: number, sides: number, startAngleRad: number): ScenePoint[] {
  const pts: ScenePoint[] = [];
  for (let i = 0; i < sides; i += 1) {
    const a = startAngleRad + (i * 2 * Math.PI) / sides;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

/** Small circular arc path from angle a1 to a2 (radians, SVG y-down). */
function circularArcPath(
  cx: number,
  cy: number,
  r: number,
  a1: number,
  a2: number,
  color = NAVY
): SceneCubicPath {
  const steps = Math.max(1, Math.ceil(Math.abs(a2 - a1) / (Math.PI / 2)));
  const dt = (a2 - a1) / steps;
  const k = (4 / 3) * Math.tan(dt / 4);
  const start: ScenePoint = { x: cx + r * Math.cos(a1), y: cy + r * Math.sin(a1) };
  const cubics: Array<[number, number, number, number, number, number]> = [];
  for (let i = 0; i < steps; i += 1) {
    const t0 = a1 + i * dt;
    const t1 = t0 + dt;
    const x0 = cx + r * Math.cos(t0);
    const y0 = cy + r * Math.sin(t0);
    const x3 = cx + r * Math.cos(t1);
    const y3 = cy + r * Math.sin(t1);
    const c1x = x0 - k * r * Math.sin(t0);
    const c1y = y0 + k * r * Math.cos(t0);
    const c2x = x3 + k * r * Math.sin(t1);
    const c2y = y3 - k * r * Math.cos(t1);
    cubics.push([c1x, c1y, c2x, c2y, x3, y3]);
  }
  return { kind: 'path', start, cubics, stroke: color, strokeWidth: 0.95 };
}

/** Resolves a parameter's display label (honoring explicit empty string to hide that label). */
function resolveLabel(figure: QuestionFigure, key: string): string {
  const def = GEOMETRY_MAP[figure.id];
  const raw = figure.labels[key];
  if (typeof raw === 'string') return raw.trim();
  const param = def?.params.find((p) => p.key === key);
  return param?.defaultSymbol ?? '';
}

function addLabel(
  out: ScenePrimitive[],
  figure: QuestionFigure,
  key: string,
  x: number,
  y: number,
  align: 'left' | 'center' | 'right' = 'center',
  color = INK,
  fontSize = 6.2
) {
  if (figure.showLabels === false) return;
  const text = resolveLabel(figure, key);
  if (!text) return;
  out.push({ kind: 'text', x, y, text, align, color, italic: true, fontSize });
}

/**
 * Produces a normalized declarative vector scene (`120 × 90`) shared 1:1 by
 * both `GeometryFigureSvg` (browser preview/gallery) and `pdfGeometry` (jsPDF).
 */
export function buildFigureScene(figure: QuestionFigure): FigureScene {
  const p: ScenePrimitive[] = [];
  const fLight = FILL_WHITE;
  const fMid = FILL_WHITE;
  const fDark = FILL_WHITE;

  switch (figure.id) {
    /* ---------------------------- 2D SHAPES ----------------------------- */
    case 'square': {
      p.push({
        kind: 'polygon',
        points: [
          { x: 35, y: 18 },
          { x: 85, y: 18 },
          { x: 85, y: 68 },
          { x: 35, y: 68 },
        ],
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.35,
      });
      addLabel(p, figure, 'l', 60, 79, 'center');
      break;
    }

    case 'rectangle': {
      p.push({
        kind: 'polygon',
        points: [
          { x: 20, y: 24 },
          { x: 96, y: 24 },
          { x: 96, y: 66 },
          { x: 20, y: 66 },
        ],
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.35,
      });
      addLabel(p, figure, 'b', 58, 76.5, 'center');
      addLabel(p, figure, 'h', 101, 47, 'left', INK);
      break;
    }

    case 'triangle': {
      p.push({
        kind: 'polygon',
        points: [
          { x: 20, y: 68 },
          { x: 100, y: 68 },
          { x: 52, y: 17 },
        ],
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.4,
      });
      p.push({ kind: 'line', x1: 52, y1: 17, x2: 52, y2: 68, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push(...rightAngleLines(52, 68, 5, -5, NAVY));
      addLabel(p, figure, 'b', 60, 79, 'center');
      addLabel(p, figure, 'h', 55, 46, 'left', NAVY);
      break;
    }

    case 'right-triangle': {
      p.push({
        kind: 'polygon',
        points: [
          { x: 26, y: 69 },
          { x: 92, y: 69 },
          { x: 26, y: 19 },
        ],
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.4,
      });
      p.push(...rightAngleLines(26, 69, 6, -6, NAVY));
      addLabel(p, figure, 'b', 59, 79.5, 'center');
      addLabel(p, figure, 'h', 21.5, 46, 'right', NAVY);
      addLabel(p, figure, 'c', 64, 41, 'left');
      break;
    }

    case 'parallelogram': {
      p.push({
        kind: 'polygon',
        points: [
          { x: 20, y: 66 },
          { x: 84, y: 66 },
          { x: 102, y: 24 },
          { x: 38, y: 24 },
        ],
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.4,
      });
      p.push({ kind: 'line', x1: 38, y1: 24, x2: 38, y2: 66, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push(...rightAngleLines(38, 66, 5, -5, NAVY));
      addLabel(p, figure, 'b', 52, 77, 'center');
      addLabel(p, figure, 'h', 41.5, 47, 'left', NAVY);
      addLabel(p, figure, 'a', 96.5, 47, 'left');
      break;
    }

    case 'trapezoid': {
      p.push({
        kind: 'polygon',
        points: [
          { x: 18, y: 68 },
          { x: 102, y: 68 },
          { x: 82, y: 24 },
          { x: 38, y: 24 },
        ],
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.4,
      });
      p.push({ kind: 'line', x1: 38, y1: 24, x2: 38, y2: 68, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push(...rightAngleLines(38, 68, 5, -5, NAVY));
      addLabel(p, figure, 'b', 60, 18.5, 'center');
      addLabel(p, figure, 'B', 60, 79, 'center');
      addLabel(p, figure, 'h', 41.5, 48, 'left', NAVY);
      break;
    }

    case 'rhombus': {
      p.push({
        kind: 'polygon',
        points: [
          { x: 60, y: 12 },
          { x: 102, y: 45 },
          { x: 60, y: 78 },
          { x: 18, y: 45 },
        ],
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.4,
      });
      // Diagonals
      p.push({ kind: 'line', x1: 18, y1: 45, x2: 102, y2: 45, stroke: NAVY, strokeWidth: 1.0, dashed: true });
      p.push({ kind: 'line', x1: 60, y1: 12, x2: 60, y2: 78, stroke: NAVY, strokeWidth: 1.0, dashed: true });
      p.push(...rightAngleLines(60, 45, 4.5, -4.5, NAVY));
      addLabel(p, figure, 'D', 82, 41.5, 'center', NAVY);
      addLabel(p, figure, 'd', 63.5, 29, 'left', NAVY);
      break;
    }

    case 'circle': {
      p.push({ kind: 'circle', cx: 60, cy: 45, r: 30, fill: fLight, stroke: INK, strokeWidth: 1.4 });
      p.push({ kind: 'line', x1: 60, y1: 45, x2: 90, y2: 45, stroke: NAVY, strokeWidth: 1.25 });
      p.push({ kind: 'circle', cx: 60, cy: 45, r: 1.5, fill: INK });
      addLabel(p, figure, 'r', 75, 40.5, 'center', NAVY);
      break;
    }

    case 'sector': {
      const cx = 42;
      const cy = 66;
      const r = 46;
      const a1 = -Math.PI * 0.43; // ~-77 deg
      const a2 = -Math.PI * 0.03; // ~-5 deg
      const x1 = cx + r * Math.cos(a1);
      const y1 = cy + r * Math.sin(a1);
      const x2 = cx + r * Math.cos(a2);
      const y2 = cy + r * Math.sin(a2);
      const arc = circularArcPath(cx, cy, r, a1, a2, INK);
      // Shaded wedge
      p.push({
        kind: 'path',
        start: { x: cx, y: cy },
        cubics: [
          [cx, cy, x1, y1, x1, y1],
          ...arc.cubics,
          [x2, y2, cx, cy, cx, cy],
        ],
        closed: true,
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.4,
      });
      // Angle arc
      p.push(circularArcPath(cx, cy, 13, a1, a2, NAVY));
      p.push({ kind: 'circle', cx, cy, r: 1.4, fill: INK });
      addLabel(p, figure, 'r', 66, 70, 'center', NAVY);
      addLabel(p, figure, 'theta', 60, 51, 'left', NAVY);
      break;
    }

    case 'regular-pentagon': {
      const cx = 60;
      const cy = 47;
      const r = 31;
      const pts = regularPolygonPoints(cx, cy, r, 5, -Math.PI / 2);
      p.push({ kind: 'polygon', points: pts, fill: fLight, stroke: INK, strokeWidth: 1.4 });
      const midBottomX = (pts[2].x + pts[3].x) / 2;
      const midBottomY = (pts[2].y + pts[3].y) / 2;
      p.push({ kind: 'line', x1: cx, y1: cy, x2: midBottomX, y2: midBottomY, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push(...rightAngleLines(midBottomX, midBottomY, 4, -4, NAVY));
      p.push({ kind: 'circle', cx, cy, r: 1.4, fill: INK });
      addLabel(p, figure, 'a', cx + 3.5, (cy + midBottomY) / 2 + 2, 'left', NAVY);
      addLabel(p, figure, 'l', 60, midBottomY + 9.5, 'center');
      break;
    }

    case 'regular-hexagon': {
      const cx = 60;
      const cy = 44;
      const r = 30;
      const pts = regularPolygonPoints(cx, cy, r, 6, 0);
      p.push({ kind: 'polygon', points: pts, fill: fLight, stroke: INK, strokeWidth: 1.4 });
      const midBottomX = (pts[1].x + pts[2].x) / 2;
      const midBottomY = (pts[1].y + pts[2].y) / 2;
      p.push({ kind: 'line', x1: cx, y1: cy, x2: midBottomX, y2: midBottomY, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push(...rightAngleLines(midBottomX, midBottomY, 4, -4, NAVY));
      p.push({ kind: 'circle', cx, cy, r: 1.4, fill: INK });
      addLabel(p, figure, 'a', cx + 3.5, (cy + midBottomY) / 2 + 2, 'left', NAVY);
      addLabel(p, figure, 'l', 60, midBottomY + 10, 'center');
      break;
    }

    /* ---------------------------- 3D SOLIDS ----------------------------- */
    case 'cube': {
      // Front face (x: 32..72, y: 31..71), offset (18, -14)
      const ox = 18;
      const oy = -14;
      const f = [
        { x: 32, y: 31 },
        { x: 72, y: 31 },
        { x: 72, y: 71 },
        { x: 32, y: 71 },
      ];
      const b = f.map((pt) => ({ x: pt.x + ox, y: pt.y + oy }));
      // Shaded visible faces
      p.push({ kind: 'polygon', points: f, fill: fMid, stroke: INK, strokeWidth: 1.35 });
      p.push({ kind: 'polygon', points: [f[0], b[0], b[1], f[1]], fill: fLight, stroke: INK, strokeWidth: 1.35 });
      p.push({ kind: 'polygon', points: [f[1], b[1], b[2], f[2]], fill: fDark, stroke: INK, strokeWidth: 1.35 });
      // Hidden edges rendered subtly on top of fills (textbook dashed convention)
      p.push({ kind: 'line', x1: b[3].x, y1: b[3].y, x2: f[3].x, y2: f[3].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      p.push({ kind: 'line', x1: b[3].x, y1: b[3].y, x2: b[0].x, y2: b[0].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      p.push({ kind: 'line', x1: b[3].x, y1: b[3].y, x2: b[2].x, y2: b[2].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      addLabel(p, figure, 'a', 52, 81, 'center');
      break;
    }

    case 'rectangular-prism': {
      const f = [
        { x: 20, y: 36 },
        { x: 74, y: 36 },
        { x: 74, y: 71 },
        { x: 20, y: 71 },
      ];
      const ox = 24;
      const oy = -16;
      const b = f.map((pt) => ({ x: pt.x + ox, y: pt.y + oy }));
      // Visible faces
      p.push({ kind: 'polygon', points: f, fill: fMid, stroke: INK, strokeWidth: 1.35 });
      p.push({ kind: 'polygon', points: [f[0], b[0], b[1], f[1]], fill: fLight, stroke: INK, strokeWidth: 1.35 });
      p.push({ kind: 'polygon', points: [f[1], b[1], b[2], f[2]], fill: fDark, stroke: INK, strokeWidth: 1.35 });
      // Hidden edges
      p.push({ kind: 'line', x1: b[3].x, y1: b[3].y, x2: f[3].x, y2: f[3].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      p.push({ kind: 'line', x1: b[3].x, y1: b[3].y, x2: b[0].x, y2: b[0].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      p.push({ kind: 'line', x1: b[3].x, y1: b[3].y, x2: b[2].x, y2: b[2].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      addLabel(p, figure, 'l', 47, 81, 'center');
      addLabel(p, figure, 'w', 89, 67, 'left');
      addLabel(p, figure, 'h', 102, 40, 'left', NAVY);
      break;
    }

    case 'triangular-prism': {
      const f = [
        { x: 18, y: 70 },
        { x: 64, y: 70 },
        { x: 41, y: 31 },
      ];
      const ox = 36;
      const oy = -15;
      const b = f.map((pt) => ({ x: pt.x + ox, y: pt.y + oy }));
      // Visible faces first
      p.push({ kind: 'polygon', points: [f[1], b[1], b[2], f[2]], fill: fDark, stroke: INK, strokeWidth: 1.35 });
      p.push({ kind: 'polygon', points: f, fill: fLight, stroke: INK, strokeWidth: 1.35 });
      // Back hidden edges visible through faces
      p.push({ kind: 'line', x1: f[0].x, y1: f[0].y, x2: b[0].x, y2: b[0].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      p.push({ kind: 'line', x1: b[0].x, y1: b[0].y, x2: b[1].x, y2: b[1].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      p.push({ kind: 'line', x1: b[0].x, y1: b[0].y, x2: b[2].x, y2: b[2].y, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      // Height on front triangle
      p.push({ kind: 'line', x1: 41, y1: 31, x2: 41, y2: 70, stroke: NAVY, strokeWidth: 1.0, dashed: true });
      p.push(...rightAngleLines(41, 70, 4.5, -4.5, NAVY));
      addLabel(p, figure, 'b', 41, 80.5, 'center');
      addLabel(p, figure, 'h', 44, 53, 'left', NAVY);
      addLabel(p, figure, 'L', 84, 67, 'left');
      break;
    }

    case 'cylinder': {
      const cx = 56;
      const topY = 21;
      const botY = 69;
      const rx = 25;
      const ry = 10.2;
      const botTop = ellipseArcCubics(cx, botY, rx, ry, 'top');
      const botBot = ellipseArcCubics(cx, botY, rx, ry, 'bottom');
      const topFull = ellipseArcCubics(cx, topY, rx, ry, 'full');

      // White lateral body silhouette
      p.push({
        kind: 'path',
        start: { x: cx - rx, y: topY },
        cubics: [
          [cx - rx, topY, cx - rx, botY, cx - rx, botY],
          ...botBot.cubics,
          [cx + rx, botY, cx + rx, topY, cx + rx, topY],
        ],
        closed: true,
        fill: fMid,
      });
      // Hidden back arc of bottom base
      p.push({ kind: 'path', start: botTop.start, cubics: botTop.cubics, stroke: MUTED, strokeWidth: 0.95, dashed: true });
      // Visible front arc + vertical sides
      p.push({ kind: 'path', start: botBot.start, cubics: botBot.cubics, stroke: INK, strokeWidth: 1.4 });
      p.push({ kind: 'line', x1: cx - rx, y1: topY, x2: cx - rx, y2: botY, stroke: INK, strokeWidth: 1.4 });
      p.push({ kind: 'line', x1: cx + rx, y1: topY, x2: cx + rx, y2: botY, stroke: INK, strokeWidth: 1.4 });
      // Top cap ellipse
      p.push({ kind: 'path', start: topFull.start, cubics: topFull.cubics, closed: true, fill: fLight, stroke: INK, strokeWidth: 1.4 });
      // Radius line on top cap
      p.push({ kind: 'line', x1: cx, y1: topY, x2: cx + rx, y2: topY, stroke: NAVY, strokeWidth: 1.15 });
      p.push({ kind: 'circle', cx, cy: topY, r: 1.4, fill: INK });
      // Placed cleanly inside top ellipse face below radius line so wide labels never cross rim
      addLabel(p, figure, 'r', cx + rx * 0.48, topY + 6.0, 'center', NAVY, 5.7);
      addLabel(p, figure, 'h', cx + rx + 5.5, (topY + botY) / 2 + 2, 'left', NAVY);
      break;
    }

    case 'cone': {
      const cx = 56;
      const apexY = 14;
      const baseY = 67;
      const rx = 28;
      const ry = 10.5;
      const back = ellipseArcCubics(cx, baseY, rx, ry, 'top');
      const front = ellipseArcCubics(cx, baseY, rx, ry, 'bottom');

      p.push({
        kind: 'path',
        start: { x: cx, y: apexY },
        cubics: [
          [cx, apexY, cx - rx, baseY, cx - rx, baseY],
          ...front.cubics,
          [cx + rx, baseY, cx, apexY, cx, apexY],
        ],
        closed: true,
        fill: fLight,
      });
      // Hidden back ellipse arc + internal axis height & radius
      p.push({ kind: 'path', start: back.start, cubics: back.cubics, stroke: MUTED, strokeWidth: 0.95, dashed: true });
      p.push({ kind: 'line', x1: cx, y1: apexY, x2: cx, y2: baseY, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push({ kind: 'line', x1: cx, y1: baseY, x2: cx + rx, y2: baseY, stroke: NAVY, strokeWidth: 1.1, dashed: true });
      p.push(...rightAngleLines(cx, baseY, 4.5, -4.5, NAVY));
      p.push({ kind: 'circle', cx, cy: baseY, r: 1.3, fill: INK });
      // Visible silhouette
      p.push({ kind: 'path', start: front.start, cubics: front.cubics, stroke: INK, strokeWidth: 1.4 });
      p.push({ kind: 'line', x1: cx, y1: apexY, x2: cx - rx, y2: baseY, stroke: INK, strokeWidth: 1.4 });
      p.push({ kind: 'line', x1: cx, y1: apexY, x2: cx + rx, y2: baseY, stroke: INK, strokeWidth: 1.4 });
      addLabel(p, figure, 'h', cx - 4.8, 45, 'right', NAVY);
      addLabel(p, figure, 'r', cx + rx * 0.48, baseY + 6.0, 'center', NAVY, 5.7);
      addLabel(p, figure, 'g', cx + rx * 0.55 + 4, 41, 'left');
      break;
    }

    case 'sphere': {
      const cx = 60;
      const cy = 45;
      const r = 30;
      const eqBack = ellipseArcCubics(cx, cy, r, 9.5, 'top');
      const eqFront = ellipseArcCubics(cx, cy, r, 9.5, 'bottom');
      p.push({ kind: 'circle', cx, cy, r, fill: fLight, stroke: INK, strokeWidth: 1.4 });
      p.push({ kind: 'path', start: eqBack.start, cubics: eqBack.cubics, stroke: MUTED, strokeWidth: 0.95, dashed: true });
      p.push({ kind: 'path', start: eqFront.start, cubics: eqFront.cubics, stroke: INK, strokeWidth: 1.05 });
      p.push({ kind: 'line', x1: cx, y1: cy, x2: cx + r * 0.84, y2: cy - r * 0.42, stroke: NAVY, strokeWidth: 1.25 });
      p.push({ kind: 'circle', cx, cy, r: 1.5, fill: INK });
      addLabel(p, figure, 'r', cx + 9.5, cy - 11.5, 'center', NAVY);
      break;
    }

    case 'hemisphere': {
      const cx = 60;
      const cy = 57;
      const rx = 34;
      const ry = 11.2;
      const dome = ellipseArcCubics(cx, cy, rx, rx * 0.96, 'top');
      const rimFull = ellipseArcCubics(cx, cy, rx, ry, 'full');
      const back = ellipseArcCubics(cx, cy, rx, ry, 'top');
      const front = ellipseArcCubics(cx, cy, rx, ry, 'bottom');
      // Dome fill + outline
      p.push({
        kind: 'path',
        start: dome.start,
        cubics: dome.cubics,
        closed: false,
        fill: fLight,
        stroke: INK,
        strokeWidth: 1.4,
      });
      // Base ellipse white fill (closed smooth path)
      p.push({
        kind: 'path',
        start: rimFull.start,
        cubics: rimFull.cubics,
        closed: true,
        fill: fMid,
      });
      // Hidden rim + visible front rim
      p.push({ kind: 'path', start: back.start, cubics: back.cubics, stroke: MUTED, strokeWidth: 0.95, dashed: true });
      p.push({ kind: 'path', start: front.start, cubics: front.cubics, stroke: INK, strokeWidth: 1.4 });
      p.push({ kind: 'line', x1: cx, y1: cy, x2: cx + rx, y2: cy, stroke: NAVY, strokeWidth: 1.2 });
      p.push({ kind: 'circle', cx, cy, r: 1.4, fill: INK });
      addLabel(p, figure, 'r', cx + rx * 0.48, cy + 6.2, 'center', NAVY, 5.7);
      break;
    }

    case 'square-pyramid': {
      const apex = { x: 60, y: 12 };
      const fl = { x: 24, y: 71 };
      const fr = { x: 74, y: 71 };
      const br = { x: 96, y: 55 };
      const bl = { x: 46, y: 55 };
      const center = { x: (fl.x + br.x) / 2, y: (fl.y + br.y) / 2 };
      const midRight = { x: (fr.x + br.x) / 2, y: (fr.y + br.y) / 2 };
      // Shaded front & side visible faces
      p.push({ kind: 'polygon', points: [apex, fl, fr], fill: fLight, stroke: INK, strokeWidth: 1.35 });
      p.push({ kind: 'polygon', points: [apex, fr, br], fill: fDark, stroke: INK, strokeWidth: 1.35 });
      // Hidden base & back edge
      p.push({ kind: 'line', x1: fl.x, y1: fl.y, x2: bl.x, y2: bl.y, stroke: MUTED, strokeWidth: 0.9, dashed: true });
      p.push({ kind: 'line', x1: bl.x, y1: bl.y, x2: br.x, y2: br.y, stroke: MUTED, strokeWidth: 0.9, dashed: true });
      p.push({ kind: 'line', x1: apex.x, y1: apex.y, x2: bl.x, y2: bl.y, stroke: MUTED, strokeWidth: 0.9, dashed: true });
      // Internal height + slant apothem
      p.push({ kind: 'line', x1: apex.x, y1: apex.y, x2: center.x, y2: center.y, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push({ kind: 'line', x1: apex.x, y1: apex.y, x2: midRight.x, y2: midRight.y, stroke: MUTED, strokeWidth: 0.95, dashed: true });
      p.push(...rightAngleLines(center.x, center.y, 4.2, -4.2, NAVY));
      addLabel(p, figure, 'b', (fl.x + fr.x) / 2, 81, 'center');
      addLabel(p, figure, 'h', center.x - 4.2, 50, 'right', NAVY);
      addLabel(p, figure, 'a', (apex.x + midRight.x) / 2 + 6, 40, 'left');
      break;
    }

    case 'triangular-pyramid': {
      const apex = { x: 58, y: 12 };
      const fl = { x: 22, y: 69 };
      const fr = { x: 74, y: 74 };
      const br = { x: 96, y: 54 };
      const centroid = {
        x: (fl.x + fr.x + br.x) / 3,
        y: (fl.y + fr.y + br.y) / 3,
      };
      // Visible faces
      p.push({ kind: 'polygon', points: [apex, fl, fr], fill: fLight, stroke: INK, strokeWidth: 1.35 });
      p.push({ kind: 'polygon', points: [apex, fr, br], fill: fDark, stroke: INK, strokeWidth: 1.35 });
      // Hidden rear base edge & internal height
      p.push({ kind: 'line', x1: fl.x, y1: fl.y, x2: br.x, y2: br.y, stroke: MUTED, strokeWidth: 0.9, dashed: true });
      p.push({ kind: 'line', x1: apex.x, y1: apex.y, x2: centroid.x, y2: centroid.y, stroke: NAVY, strokeWidth: 1.05, dashed: true });
      p.push(...rightAngleLines(centroid.x, centroid.y, 4.2, -4.2, NAVY));
      // Altitude tick on base triangle (dashed)
      p.push({ kind: 'line', x1: fr.x, y1: fr.y, x2: (fl.x + br.x) / 2, y2: (fl.y + br.y) / 2, stroke: MUTED, strokeWidth: 0.85, dashed: true });
      addLabel(p, figure, 'b', 47, 81.5, 'center');
      addLabel(p, figure, 'H', centroid.x - 3.5, 45, 'right', NAVY);
      addLabel(p, figure, 'hb', 68, 63, 'left', MUTED);
      break;
    }
  }

  return {
    width: FIGURE_VIEWBOX_W,
    height: FIGURE_VIEWBOX_H,
    primitives: p,
  };
}
