import type { jsPDF } from 'jspdf';
import type { MathNode } from '../types/exam';

export interface MathBox {
  width: number;
  ascent: number;
  descent: number;
}

const PT_TO_MM = 0.352778;

export interface PdfMathStyle {
  font?: 'times' | 'helvetica' | 'courier';
  colorRgb?: [number, number, number];
}

const DEFAULT_MATH_RGB: [number, number, number] = [24, 24, 27];

function resolveMathFont(style?: PdfMathStyle): 'times' | 'helvetica' | 'courier' {
  return style?.font ?? 'times';
}

function resolveMathRgb(style?: PdfMathStyle): [number, number, number] {
  return style?.colorRgb ?? DEFAULT_MATH_RGB;
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}

function setSerif(
  doc: jsPDF,
  sizePt: number,
  italic = false,
  bold = false,
  family: 'times' | 'helvetica' | 'courier' = 'times'
) {
  const canItalic = family === 'times';
  const style =
    bold && italic && canItalic
      ? 'bolditalic'
      : bold
        ? 'bold'
        : italic && canItalic
          ? 'italic'
          : 'normal';
  doc.setFont(family, style);
  doc.setFontSize(sizePt);
}

function measureText(
  doc: jsPDF,
  text: string,
  sizePt: number,
  italic = false,
  family: 'times' | 'helvetica' | 'courier' = 'times'
): number {
  setSerif(doc, sizePt, italic, false, family);
  return doc.getTextWidth(text);
}

interface GlyphImage {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}

const glyphCache = new Map<string, GlyphImage | null>();

function isNonAsciiGlyph(sym: string): boolean {
  return /[^\x00-\x7F]/.test(sym);
}

function renderUnicodeGlyph(
  sym: string,
  sizePt: number,
  italic = true,
  family: 'times' | 'helvetica' | 'courier' = 'times',
  colorRgb: [number, number, number] = DEFAULT_MATH_RGB
): GlyphImage | null {
  if (typeof document === 'undefined') return null;
  const colorHex = rgbToHex(colorRgb);
  const key = `${sym}::${sizePt.toFixed(1)}::${italic ? 1 : 0}::${family}::${colorHex}`;
  if (glyphCache.has(key)) return glyphCache.get(key)!;

  try {
    const scale = 6; // ~432 DPI crisp print output
    const pxFont = sizePt * scale;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      glyphCache.set(key, null);
      return null;
    }
    const fontStyle = italic ? 'italic ' : '';
    const cssFam =
      family === 'helvetica'
        ? '"Plus Jakarta Sans", Arial, sans-serif'
        : family === 'courier'
          ? '"IBM Plex Mono", "Courier New", monospace'
          : '"Source Serif 4", "Times New Roman", "DejaVu Serif", Georgia, serif';
    const fontSpec = `${fontStyle}${pxFont}px ${cssFam}`;
    ctx.font = fontSpec;
    const metrics = ctx.measureText(sym);
    const pad = Math.ceil(pxFont * 0.2);
    const widthPx = Math.max(10, Math.ceil(metrics.width) + pad * 2);
    const heightPx = Math.ceil(pxFont * 1.48);
    canvas.width = widthPx;
    canvas.height = heightPx;

    ctx.font = fontSpec;
    ctx.fillStyle = colorHex;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.fillText(sym, widthPx / 2, Math.round(pxFont * 1.08));

    const dataUrl = canvas.toDataURL('image/png');
    const res: GlyphImage = {
      dataUrl,
      widthMm: (widthPx / scale) * PT_TO_MM,
      heightMm: (heightPx / scale) * PT_TO_MM,
    };
    glyphCache.set(key, res);
    return res;
  } catch {
    glyphCache.set(key, null);
    return null;
  }
}

// Symbols drawn with clean vector primitives so printed PDFs never show missing glyphs
const VECTOR_SYMBOLS = new Set([
  '−',
  '-',
  '+',
  '×',
  '·',
  '÷',
  '=',
  '≠',
  '<',
  '>',
  '≤',
  '≥',
  '±',
  '≈',
  '→',
  '⇒',
  '⇔',
  '∞',
  'π',
  '∂',
  '∈',
  '∉',
  '∪',
  '∩',
  '∅',
  '∀',
  '∃',
  '°',
]);

function symbolWidth(sym: string, em: number): number {
  switch (sym) {
    case '·':
    case '°':
      return em * 0.45;
    case '∞':
    case '→':
    case '⇒':
    case '⇔':
      return em * 0.95;
    case 'π':
    case '∂':
      return em * 0.72;
    case '+':
    case '−':
    case '-':
    case '×':
    case '÷':
    case '=':
    case '≠':
    case '<':
    case '>':
    case '≤':
    case '≥':
    case '±':
    case '≈':
      return em * 0.85;
    default:
      return em * 0.8;
  }
}

function drawVectorSymbol(
  doc: jsPDF,
  sym: string,
  x: number,
  baselineY: number,
  em: number,
  style?: PdfMathStyle
): void {
  const family = resolveMathFont(style);
  const rgb = resolveMathRgb(style);
  const w = symbolWidth(sym, em);
  const cx = x + w / 2;
  const cy = baselineY - em * 0.3;
  const r = em * 0.28;
  doc.setLineWidth(Math.max(0.18, em * 0.055));
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
  doc.setLineCap('round');
  doc.setLineJoin('round');

  switch (sym) {
    case '−':
    case '-':
      doc.line(cx - r, cy, cx + r, cy);
      return;
    case '+':
      doc.line(cx - r, cy, cx + r, cy);
      doc.line(cx, cy - r, cx, cy + r);
      return;
    case '×':
      doc.line(cx - r * 0.78, cy - r * 0.78, cx + r * 0.78, cy + r * 0.78);
      doc.line(cx - r * 0.78, cy + r * 0.78, cx + r * 0.78, cy - r * 0.78);
      return;
    case '·':
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.circle(cx, cy, Math.max(0.28, em * 0.075), 'F');
      return;
    case '÷':
      doc.line(cx - r, cy, cx + r, cy);
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.circle(cx, cy - r * 0.58, Math.max(0.26, em * 0.072), 'F');
      doc.circle(cx, cy + r * 0.58, Math.max(0.26, em * 0.072), 'F');
      return;
    case '°':
      doc.circle(cx, baselineY - em * 0.62, em * 0.1, 'S');
      return;
    case '=':
      doc.line(cx - r, cy - r * 0.36, cx + r, cy - r * 0.36);
      doc.line(cx - r, cy + r * 0.36, cx + r, cy + r * 0.36);
      return;
    case '≠':
      doc.line(cx - r, cy - r * 0.36, cx + r, cy - r * 0.36);
      doc.line(cx - r, cy + r * 0.36, cx + r, cy + r * 0.36);
      doc.line(cx - r * 0.55, cy + r * 0.9, cx + r * 0.55, cy - r * 0.9);
      return;
    case '<':
      doc.line(cx + r * 0.85, cy - r * 0.85, cx - r * 0.8, cy);
      doc.line(cx - r * 0.8, cy, cx + r * 0.85, cy + r * 0.85);
      return;
    case '>':
      doc.line(cx - r * 0.85, cy - r * 0.85, cx + r * 0.8, cy);
      doc.line(cx + r * 0.8, cy, cx - r * 0.85, cy + r * 0.85);
      return;
    case '≤':
      doc.line(cx + r * 0.85, cy - r * 0.95, cx - r * 0.8, cy - r * 0.15);
      doc.line(cx - r * 0.8, cy - r * 0.15, cx + r * 0.85, cy + r * 0.5);
      doc.line(cx - r * 0.85, cy + r * 0.95, cx + r * 0.85, cy + r * 0.95);
      return;
    case '≥':
      doc.line(cx - r * 0.85, cy - r * 0.95, cx + r * 0.8, cy - r * 0.15);
      doc.line(cx + r * 0.8, cy - r * 0.15, cx - r * 0.85, cy + r * 0.5);
      doc.line(cx - r * 0.85, cy + r * 0.95, cx + r * 0.85, cy + r * 0.95);
      return;
    case '±':
      doc.line(cx - r * 0.85, cy - r * 0.25, cx + r * 0.85, cy - r * 0.25);
      doc.line(cx, cy - r * 1.0, cx, cy + r * 0.5);
      doc.line(cx - r * 0.85, cy + r * 0.95, cx + r * 0.85, cy + r * 0.95);
      return;
    case '≈':
      doc.lines(
        [
          [r * 0.5, -r * 0.3],
          [r * 0.5, r * 0.3],
          [r * 0.5, -r * 0.3],
        ],
        cx - r * 0.75,
        cy - r * 0.2
      );
      doc.lines(
        [
          [r * 0.5, -r * 0.3],
          [r * 0.5, r * 0.3],
          [r * 0.5, -r * 0.3],
        ],
        cx - r * 0.75,
        cy + r * 0.45
      );
      return;
    case '→':
      doc.line(cx - r * 1.15, cy, cx + r * 1.05, cy);
      doc.line(cx + r * 0.45, cy - r * 0.6, cx + r * 1.05, cy);
      doc.line(cx + r * 0.45, cy + r * 0.6, cx + r * 1.05, cy);
      return;
    case '⇒':
      doc.line(cx - r * 1.1, cy - r * 0.28, cx + r * 0.8, cy - r * 0.28);
      doc.line(cx - r * 1.1, cy + r * 0.28, cx + r * 0.8, cy + r * 0.28);
      doc.line(cx + r * 0.35, cy - r * 0.72, cx + r * 1.05, cy);
      doc.line(cx + r * 0.35, cy + r * 0.72, cx + r * 1.05, cy);
      return;
    case '⇔':
      doc.line(cx - r * 0.85, cy - r * 0.28, cx + r * 0.85, cy - r * 0.28);
      doc.line(cx - r * 0.85, cy + r * 0.28, cx + r * 0.85, cy + r * 0.28);
      doc.line(cx + r * 0.4, cy - r * 0.7, cx + r * 1.08, cy);
      doc.line(cx + r * 0.4, cy + r * 0.7, cx + r * 1.08, cy);
      doc.line(cx - r * 0.4, cy - r * 0.7, cx - r * 1.08, cy);
      doc.line(cx - r * 0.4, cy + r * 0.7, cx - r * 1.08, cy);
      return;
    case '∞':
      doc.ellipse(cx - r * 0.56, cy, r * 0.56, r * 0.42, 'S');
      doc.ellipse(cx + r * 0.56, cy, r * 0.56, r * 0.42, 'S');
      return;
    case 'π':
      doc.line(cx - r * 0.85, cy - r * 0.55, cx + r * 0.9, cy - r * 0.55);
      doc.line(cx - r * 0.35, cy - r * 0.55, cx - r * 0.45, cy + r * 0.85);
      doc.line(cx + r * 0.35, cy - r * 0.55, cx + r * 0.4, cy + r * 0.85);
      return;
    case '∂': {
      const g = renderUnicodeGlyph('∂', em / PT_TO_MM, false, family, rgb);
      if (g) {
        const topY = baselineY - g.heightMm * 0.73;
        doc.addImage(g.dataUrl, 'PNG', x + (w - g.widthMm) / 2, topY, g.widthMm, g.heightMm, undefined, 'FAST');
        return;
      }
      setSerif(doc, em / PT_TO_MM, true, false, family);
      doc.text('d', x + w * 0.15, baselineY);
      return;
    }
    case '∈':
    case '∉':
      doc.lines(
        [
          [-r * 0.9, 0],
          [-r * 0.55, r * 0.65],
          [r * 0.55, r * 0.65],
          [r * 0.9, 0],
        ],
        cx + r * 0.5,
        cy - r * 0.65
      );
      doc.line(cx - r * 0.55, cy, cx + r * 0.55, cy);
      if (sym === '∉') doc.line(cx - r * 0.5, cy + r * 0.9, cx + r * 0.5, cy - r * 0.9);
      return;
    case '∪':
      doc.line(cx - r * 0.65, cy - r * 0.7, cx - r * 0.65, cy + r * 0.3);
      doc.line(cx + r * 0.65, cy - r * 0.7, cx + r * 0.65, cy + r * 0.3);
      doc.lines(
        [
          [r * 0.35, r * 0.45],
          [r * 0.6, 0],
          [r * 0.35, -r * 0.45],
        ],
        cx - r * 0.65,
        cy + r * 0.3
      );
      return;
    case '∩':
      doc.line(cx - r * 0.65, cy + r * 0.75, cx - r * 0.65, cy - r * 0.25);
      doc.line(cx + r * 0.65, cy + r * 0.75, cx + r * 0.65, cy - r * 0.25);
      doc.lines(
        [
          [r * 0.35, -r * 0.45],
          [r * 0.6, 0],
          [r * 0.35, r * 0.45],
        ],
        cx - r * 0.65,
        cy - r * 0.25
      );
      return;
    case '∅':
      doc.circle(cx, cy, r * 0.68, 'S');
      doc.line(cx - r * 0.72, cy + r * 0.78, cx + r * 0.72, cy - r * 0.78);
      return;
    case '∀':
      doc.line(cx - r * 0.7, cy - r * 0.85, cx, cy + r * 0.85);
      doc.line(cx + r * 0.7, cy - r * 0.85, cx, cy + r * 0.85);
      doc.line(cx - r * 0.45, cy - r * 0.1, cx + r * 0.45, cy - r * 0.1);
      return;
    case '∃':
      doc.line(cx - r * 0.6, cy - r * 0.8, cx + r * 0.6, cy - r * 0.8);
      doc.line(cx + r * 0.6, cy - r * 0.8, cx + r * 0.6, cy + r * 0.8);
      doc.line(cx - r * 0.6, cy, cx + r * 0.6, cy);
      doc.line(cx - r * 0.6, cy + r * 0.8, cx + r * 0.6, cy + r * 0.8);
      return;
    default:
      setSerif(doc, em / PT_TO_MM, false, false, family);
      doc.text(sym, x, baselineY);
  }
}

function evalCubicBezier(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number
): [number, number] {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return [
    mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0],
    mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1],
  ];
}

function drawIntegralSign(
  doc: jsPDF,
  x: number,
  topY: number,
  bottomY: number,
  width: number,
  em: number,
  rgb: [number, number, number] = DEFAULT_MATH_RGB
) {
  const h = Math.max(em * 1.4, bottomY - topY);
  const midY = (topY + bottomY) / 2;
  const stemHalfW = Math.max(0.18, Math.min(em * 0.072, width * 0.16));
  const bulbR = Math.max(0.22, stemHalfW * 1.42);

  // Classical serif S-curve (matches Source Serif 4 / Times / TeX \int)
  const topBulb: [number, number] = [x + width * 0.86, topY + bulbR * 0.92];
  const botBulb: [number, number] = [x + width * 0.14, bottomY - bulbR * 0.92];
  const midPt: [number, number] = [x + width * 0.5, midY];

  const up1: [number, number] = [x + width * 0.60, topY - h * 0.015];
  const up2: [number, number] = [x + width * 0.53, topY + h * 0.16];
  const dn1: [number, number] = [x + width * 0.47, bottomY - h * 0.16];
  const dn2: [number, number] = [x + width * 0.40, bottomY + h * 0.015];

  const segsPerHalf = 14;
  const spine: Array<[number, number]> = [];
  for (let i = 0; i <= segsPerHalf; i += 1) {
    spine.push(evalCubicBezier(topBulb, up1, up2, midPt, i / segsPerHalf));
  }
  for (let i = 1; i <= segsPerHalf; i += 1) {
    spine.push(evalCubicBezier(midPt, dn1, dn2, botBulb, i / segsPerHalf));
  }

  // Offset spine along its unit normal with smooth classical calligraphic taper
  const leftEdge: Array<[number, number]> = [];
  const rightEdge: Array<[number, number]> = [];
  const total = spine.length - 1;
  for (let i = 0; i <= total; i += 1) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(total, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    // Normal pointing roughly right/left across the descending curve
    const nx = dy / len;
    const ny = -dx / len;
    const t = i / total;
    const halfW = stemHalfW * (0.34 + 0.66 * Math.pow(Math.sin(Math.PI * t), 0.72));
    leftEdge.push([spine[i][0] + nx * halfW, spine[i][1] + ny * halfW]);
    rightEdge.push([spine[i][0] - nx * halfW, spine[i][1] - ny * halfW]);
  }

  const outline: Array<[number, number]> = [...leftEdge, ...rightEdge.reverse()];
  const relLines: Array<[number, number]> = [];
  for (let i = 1; i < outline.length; i += 1) {
    relLines.push([outline[i][0] - outline[i - 1][0], outline[i][1] - outline[i - 1][1]]);
  }

  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  doc.lines(relLines, outline[0][0], outline[0][1], [1, 1], 'F', true);
  doc.circle(topBulb[0], topBulb[1], bulbR, 'F');
  doc.circle(botBulb[0], botBulb[1], bulbR, 'F');
}

interface IntegralLayout {
  signAsc: number;
  signDesc: number;
  intW: number;
  loB: MathBox;
  hiB: MathBox;
  upperOffsetX: number;
  lowerOffsetX: number;
  upperBaselineOffsetY: number;
  lowerBaselineOffsetY: number;
  bodyB: MathBox;
  bodyOffsetX: number;
  dVarOffsetX: number;
  totalWidth: number;
  ascent: number;
  descent: number;
}

function computeIntegralLayout(
  doc: jsPDF,
  node: Extract<MathNode, { type: 'integral' }>,
  sizePt: number,
  style?: PdfMathStyle
): IntegralLayout {
  const family = resolveMathFont(style);
  const em = sizePt * PT_TO_MM;
  const subSize = sizePt * 0.68;
  const bodyB = measureMathList(doc, node.integrand, sizePt, style);
  const signAsc = Math.max(em * 1.16, bodyB.ascent + em * 0.16);
  const signDesc = Math.max(em * 0.66, bodyB.descent + em * 0.16);
  const signH = signAsc + signDesc;
  const intW = Math.max(em * 0.64, Math.min(em * 0.94, signH * 0.34));

  const emptyBox: MathBox = { width: 0, ascent: 0, descent: 0 };
  const loB = node.definite ? measureMathList(doc, node.lower, subSize, style) : emptyBox;
  const hiB = node.definite ? measureMathList(doc, node.upper, subSize, style) : emptyBox;

  const upperOffsetX = intW * 1.06;
  const lowerOffsetX = intW * 0.70;
  let upperBaselineOffsetY = -signAsc + hiB.ascent * 0.72;
  let lowerBaselineOffsetY = signDesc + loB.ascent * 0.28;

  if (node.definite) {
    const upperBottom = upperBaselineOffsetY + hiB.descent;
    const lowerTop = lowerBaselineOffsetY - loB.ascent;
    const minGap = em * 0.2;
    if (lowerTop - upperBottom < minGap) {
      const push = (minGap - (lowerTop - upperBottom)) / 2;
      upperBaselineOffsetY -= push;
      lowerBaselineOffsetY += push;
    }
  }

  const limRight = node.definite
    ? Math.max(upperOffsetX + hiB.width, lowerOffsetX + loB.width)
    : intW;
  const bodyOffsetX = limRight + (node.definite ? em * 0.22 : em * 0.12);
  const dVarLabel = `d${node.variable}`;
  const dVarW = measureText(doc, dVarLabel, sizePt, true, family);
  const dVarOffsetX = bodyOffsetX + bodyB.width + em * 0.24;

  const ascent = Math.max(
    signAsc,
    bodyB.ascent,
    node.definite ? -upperBaselineOffsetY + hiB.ascent : 0
  );
  const descent = Math.max(
    signDesc,
    bodyB.descent,
    node.definite ? lowerBaselineOffsetY + loB.descent : 0
  );

  return {
    signAsc,
    signDesc,
    intW,
    loB,
    hiB,
    upperOffsetX,
    lowerOffsetX,
    upperBaselineOffsetY,
    lowerBaselineOffsetY,
    bodyB,
    bodyOffsetX,
    dVarOffsetX,
    totalWidth: dVarOffsetX + dVarW,
    ascent,
    descent,
  };
}

function drawSigmaSign(
  doc: jsPDF,
  x: number,
  topY: number,
  bottomY: number,
  width: number,
  rgb: [number, number, number] = DEFAULT_MATH_RGB
) {
  const midY = (topY + bottomY) / 2;
  doc.setLineWidth(Math.max(0.24, (bottomY - topY) * 0.045));
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  doc.setLineCap('round');
  doc.setLineJoin('round');
  doc.line(x + width, topY + 0.6, x + width, topY);
  doc.line(x + width, topY, x, topY);
  doc.line(x, topY, x + width * 0.58, midY);
  doc.line(x + width * 0.58, midY, x, bottomY);
  doc.line(x, bottomY, x + width, bottomY);
  doc.line(x + width, bottomY, x + width, bottomY - 0.6);
}

function drawPiSign(
  doc: jsPDF,
  x: number,
  topY: number,
  bottomY: number,
  width: number,
  rgb: [number, number, number] = DEFAULT_MATH_RGB
) {
  doc.setLineWidth(Math.max(0.24, (bottomY - topY) * 0.045));
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  doc.setLineCap('round');
  doc.line(x, topY, x + width, topY);
  doc.line(x + width * 0.22, topY, x + width * 0.22, bottomY);
  doc.line(x + width * 0.78, topY, x + width * 0.78, bottomY);
}

function drawParen(
  doc: jsPDF,
  char: '(' | ')' | '[' | ']' | '{' | '}' | '|',
  x: number,
  topY: number,
  bottomY: number,
  width: number,
  rgb: [number, number, number] = DEFAULT_MATH_RGB
) {
  const h = bottomY - topY;
  const midY = (topY + bottomY) / 2;
  doc.setLineWidth(Math.max(0.2, h * 0.022));
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  doc.setLineCap('round');

  if (char === '|') {
    doc.line(x + width / 2, topY, x + width / 2, bottomY);
    return;
  }
  if (char === '[') {
    doc.line(x + width * 0.85, topY, x + width * 0.25, topY);
    doc.line(x + width * 0.25, topY, x + width * 0.25, bottomY);
    doc.line(x + width * 0.25, bottomY, x + width * 0.85, bottomY);
    return;
  }
  if (char === ']') {
    doc.line(x + width * 0.15, topY, x + width * 0.75, topY);
    doc.line(x + width * 0.75, topY, x + width * 0.75, bottomY);
    doc.line(x + width * 0.75, bottomY, x + width * 0.15, bottomY);
    return;
  }
  if (char === '(') {
    const segs = 8;
    for (let i = 0; i < segs; i += 1) {
      const t1 = i / segs;
      const t2 = (i + 1) / segs;
      const x1 = x + width * (0.8 - 0.55 * Math.sin(Math.PI * t1));
      const x2 = x + width * (0.8 - 0.55 * Math.sin(Math.PI * t2));
      doc.line(x1, topY + h * t1, x2, topY + h * t2);
    }
    return;
  }
  if (char === ')') {
    const segs = 8;
    for (let i = 0; i < segs; i += 1) {
      const t1 = i / segs;
      const t2 = (i + 1) / segs;
      const x1 = x + width * (0.2 + 0.55 * Math.sin(Math.PI * t1));
      const x2 = x + width * (0.2 + 0.55 * Math.sin(Math.PI * t2));
      doc.line(x1, topY + h * t1, x2, topY + h * t2);
    }
    return;
  }
  if (char === '{') {
    doc.line(x + width * 0.85, topY, x + width * 0.5, topY + h * 0.1);
    doc.line(x + width * 0.5, topY + h * 0.1, x + width * 0.5, midY - h * 0.08);
    doc.line(x + width * 0.5, midY - h * 0.08, x + width * 0.15, midY);
    doc.line(x + width * 0.15, midY, x + width * 0.5, midY + h * 0.08);
    doc.line(x + width * 0.5, midY + h * 0.08, x + width * 0.5, bottomY - h * 0.1);
    doc.line(x + width * 0.5, bottomY - h * 0.1, x + width * 0.85, bottomY);
    return;
  }
  if (char === '}') {
    doc.line(x + width * 0.15, topY, x + width * 0.5, topY + h * 0.1);
    doc.line(x + width * 0.5, topY + h * 0.1, x + width * 0.5, midY - h * 0.08);
    doc.line(x + width * 0.5, midY - h * 0.08, x + width * 0.85, midY);
    doc.line(x + width * 0.85, midY, x + width * 0.5, midY + h * 0.08);
    doc.line(x + width * 0.5, midY + h * 0.08, x + width * 0.5, bottomY - h * 0.1);
    doc.line(x + width * 0.5, bottomY - h * 0.1, x + width * 0.15, bottomY);
  }
}

export function measureMathList(
  doc: jsPDF,
  nodes: MathNode[],
  sizePt: number,
  style?: PdfMathStyle
): MathBox {
  const em = sizePt * PT_TO_MM;
  if (nodes.length === 0) {
    return { width: em * 0.6, ascent: em * 0.72, descent: em * 0.2 };
  }
  let width = 0;
  let ascent = em * 0.72;
  let descent = em * 0.2;
  const gap = em * 0.08;

  nodes.forEach((n, idx) => {
    const b = measureMathNode(doc, n, sizePt, style);
    width += b.width + (idx > 0 ? gap : 0);
    ascent = Math.max(ascent, b.ascent);
    descent = Math.max(descent, b.descent);
  });

  return { width, ascent, descent };
}

function measureMathNode(
  doc: jsPDF,
  node: MathNode,
  sizePt: number,
  style?: PdfMathStyle
): MathBox {
  const family = resolveMathFont(style);
  const rgb = resolveMathRgb(style);
  const em = sizePt * PT_TO_MM;
  const subSize = sizePt * 0.7;

  switch (node.type) {
    case 'slot':
      return {
        width: Math.max(em * 1.1, measureText(doc, node.label, sizePt * 0.9, false, family) + em * 0.5),
        ascent: em * 0.8,
        descent: em * 0.22,
      };
    case 'number':
      return {
        width: measureText(doc, node.value, sizePt, false, family),
        ascent: em * 0.74,
        descent: em * 0.18,
      };
    case 'var':
      if (node.symbol === 'π' || node.symbol === '∞') {
        return { width: symbolWidth(node.symbol, em), ascent: em * 0.72, descent: em * 0.18 };
      }
      if (isNonAsciiGlyph(node.symbol)) {
        const upright = node.symbol === '¶' || node.symbol === 'Ŧ' || /[\u0300-\u036f]/.test(node.symbol);
        const g = renderUnicodeGlyph(node.symbol, sizePt, !upright, family, rgb);
        if (g) {
          return { width: g.widthMm * 0.88, ascent: em * (upright ? 0.92 : 0.78), descent: em * 0.22 };
        }
        return { width: em * 0.78, ascent: em * 0.78, descent: em * 0.2 };
      }
      return {
        width: measureText(doc, node.symbol, sizePt, true, family) + em * 0.06,
        ascent: em * 0.74,
        descent: em * 0.2,
      };
    case 'op': {
      const pad = em * 0.22;
      if (VECTOR_SYMBOLS.has(node.symbol)) {
        return {
          width: symbolWidth(node.symbol, em) + pad * 2,
          ascent: em * 0.72,
          descent: em * 0.18,
        };
      }
      return {
        width: measureText(doc, node.symbol, sizePt, false, family) + pad * 2,
        ascent: em * 0.72,
        descent: em * 0.18,
      };
    }
    case 'text':
      return {
        width: measureText(doc, node.text, sizePt, false, family) + em * 0.16,
        ascent: em * 0.74,
        descent: em * 0.2,
      };
    case 'fraction': {
      const numB = measureMathList(doc, node.num, sizePt * 0.86, style);
      const denB = measureMathList(doc, node.den, sizePt * 0.86, style);
      const padX = em * 0.22;
      const barGap = em * 0.14;
      const axis = em * 0.26;
      return {
        width: Math.max(numB.width, denB.width) + padX * 2,
        ascent: axis + barGap + numB.ascent + numB.descent,
        descent: Math.max(0.2 * em, barGap + denB.ascent + denB.descent - axis),
      };
    }
    case 'power': {
      const b = measureMathList(doc, node.base, sizePt, style);
      const e = measureMathList(doc, node.exp, subSize, style);
      return {
        width: b.width + e.width + em * 0.05,
        ascent: Math.max(b.ascent, b.ascent * 0.65 + e.ascent + e.descent),
        descent: b.descent,
      };
    }
    case 'subscript': {
      const b = measureMathList(doc, node.base, sizePt, style);
      const s = measureMathList(doc, node.sub, subSize, style);
      return {
        width: b.width + s.width + em * 0.05,
        ascent: b.ascent,
        descent: Math.max(b.descent, em * 0.2 + s.descent),
      };
    }
    case 'sqrt': {
      const rad = measureMathList(doc, node.radicand, sizePt, style);
      const idxW =
        node.index && node.index.length > 0
          ? measureMathList(doc, node.index, sizePt * 0.58, style).width + em * 0.05
          : 0;
      const hookW = em * 0.55;
      return {
        width: idxW + hookW + rad.width + em * 0.16,
        ascent: rad.ascent + em * 0.26,
        descent: rad.descent + em * 0.06,
      };
    }
    case 'parens': {
      const c = measureMathList(doc, node.content, sizePt, style);
      const pw = em * 0.36;
      return {
        width: c.width + pw * 2 + em * 0.08,
        ascent: c.ascent + em * 0.1,
        descent: c.descent + em * 0.1,
      };
    }
    case 'factorial': {
      const c = measureMathList(doc, node.content, sizePt, style);
      const bangW = measureText(doc, '!', sizePt, false, family);
      return { width: c.width + bangW + em * 0.1, ascent: c.ascent, descent: c.descent };
    }
    case 'integral': {
      const lay = computeIntegralLayout(doc, node, sizePt, style);
      return {
        width: lay.totalWidth,
        ascent: lay.ascent,
        descent: lay.descent,
      };
    }
    case 'derivative': {
      const isPartial = node.kind === 'partial';
      const opTopW = isPartial
        ? symbolWidth('∂', em * 0.85)
        : measureText(doc, node.kind === 'second' ? 'd²' : 'd', sizePt * 0.85, true, family);
      const opBotW = isPartial
        ? symbolWidth('∂', em * 0.85) + measureText(doc, node.variable, sizePt * 0.85, true, family)
        : measureText(doc, node.kind === 'second' ? `d${node.variable}²` : `d${node.variable}`, sizePt * 0.85, true, family);
      const opW = Math.max(opTopW, opBotW) + em * 0.32;
      const exprB = measureMathList(doc, node.expr, sizePt, style);
      const pw = em * 0.32;
      return {
        width: opW + em * 0.16 + pw * 2 + exprB.width,
        ascent: Math.max(em * 1.05, exprB.ascent + em * 0.1),
        descent: Math.max(em * 0.65, exprB.descent + em * 0.1),
      };
    }
    case 'sum':
    case 'product': {
      const loNodes: MathNode[] = [
        { id: 'v', type: 'var', symbol: node.indexVar },
        { id: 'eq', type: 'op', symbol: '=' },
        ...node.lower,
      ];
      const loB = measureMathList(doc, loNodes, sizePt * 0.64, style);
      const hiB = measureMathList(doc, node.upper, sizePt * 0.64, style);
      const symW = em * 0.95;
      const stackW = Math.max(symW, loB.width, hiB.width);
      const termB = measureMathList(doc, node.term, sizePt, style);
      return {
        width: stackW + em * 0.25 + termB.width,
        ascent: Math.max(em * 0.95 + hiB.ascent + hiB.descent + em * 0.12, termB.ascent),
        descent: Math.max(em * 0.38 + loB.ascent + loB.descent + em * 0.12, termB.descent),
      };
    }
    case 'limit': {
      const limW = measureText(doc, 'lim', sizePt, false, family);
      const appNodes: MathNode[] = [
        { id: 'v', type: 'var', symbol: node.variable },
        { id: 'ar', type: 'op', symbol: '→' },
        ...node.approach,
      ];
      const appB = measureMathList(doc, appNodes, sizePt * 0.64, style);
      const stackW = Math.max(limW, appB.width);
      const exprB = measureMathList(doc, node.expr, sizePt, style);
      return {
        width: stackW + em * 0.25 + exprB.width,
        ascent: Math.max(em * 0.78, exprB.ascent),
        descent: Math.max(em * 0.25 + appB.ascent + appB.descent + em * 0.08, exprB.descent),
      };
    }
    case 'log': {
      const nameW = measureText(doc, node.kind, sizePt, false, family);
      const baseW =
        node.kind === 'log' && node.base && node.base.length > 0
          ? measureMathList(doc, node.base, sizePt * 0.64, style).width
          : 0;
      const argB = measureMathList(doc, node.arg, sizePt, style);
      const pw = em * 0.28;
      return {
        width: nameW + baseW + em * 0.1 + pw * 2 + argB.width,
        ascent: Math.max(em * 0.75, argB.ascent + em * 0.08),
        descent: Math.max(em * 0.32, argB.descent + em * 0.08),
      };
    }
    case 'trig': {
      const nameW = measureText(doc, node.fn === 'sin' ? 'sen' : node.fn, sizePt, false, family);
      const argB = measureMathList(doc, node.arg, sizePt, style);
      const pw = em * 0.28;
      return {
        width: nameW + em * 0.1 + pw * 2 + argB.width,
        ascent: Math.max(em * 0.75, argB.ascent + em * 0.08),
        descent: Math.max(em * 0.22, argB.descent + em * 0.08),
      };
    }
    case 'matrix2': {
      const a = measureMathList(doc, node.a, sizePt * 0.85, style);
      const b = measureMathList(doc, node.b, sizePt * 0.85, style);
      const c = measureMathList(doc, node.c, sizePt * 0.85, style);
      const d = measureMathList(doc, node.d, sizePt * 0.85, style);
      const col1 = Math.max(a.width, c.width);
      const col2 = Math.max(b.width, d.width);
      const colGap = em * 0.55;
      const rowH = Math.max(a.ascent + a.descent, b.ascent + b.descent, c.ascent + c.descent, d.ascent + d.descent) + em * 0.2;
      const pw = em * 0.36;
      return {
        width: pw * 2 + col1 + colGap + col2 + em * 0.16,
        ascent: rowH + em * 0.28,
        descent: rowH - em * 0.28,
      };
    }
    case 'system': {
      const rows = node.eq3 !== undefined ? [node.eq1, node.eq2, node.eq3] : [node.eq1, node.eq2];
      const rowSize = sizePt * 0.9;
      const boxes = rows.map((r) => measureMathList(doc, r, rowSize, style));
      const maxW = Math.max(...boxes.map((b) => b.width));
      const rowGap = em * 0.38;
      const totalH =
        boxes.reduce((sum, b) => sum + b.ascent + b.descent, 0) + (boxes.length - 1) * rowGap;
      const axis = em * 0.28;
      const pw = em * 0.52;
      return {
        width: pw + maxW + em * 0.18,
        ascent: totalH / 2 + axis + em * 0.08,
        descent: Math.max(em * 0.2, totalH / 2 - axis + em * 0.08),
      };
    }
  }
}

export function drawMathList(
  doc: jsPDF,
  nodes: MathNode[],
  x: number,
  baselineY: number,
  sizePt: number,
  style?: PdfMathStyle
): number {
  const em = sizePt * PT_TO_MM;
  if (nodes.length === 0) {
    // Empty placeholder box
    doc.setDrawColor(161, 161, 170);
    doc.setLineWidth(0.18);
    doc.rect(x + em * 0.05, baselineY - em * 0.58, em * 0.5, em * 0.58);
    return em * 0.6;
  }
  let curX = x;
  const gap = em * 0.08;
  nodes.forEach((n, idx) => {
    if (idx > 0) curX += gap;
    curX += drawMathNode(doc, n, curX, baselineY, sizePt, style);
  });
  return curX - x;
}

function drawMathNode(
  doc: jsPDF,
  node: MathNode,
  x: number,
  baselineY: number,
  sizePt: number,
  style?: PdfMathStyle
): number {
  const family = resolveMathFont(style);
  const rgb = resolveMathRgb(style);
  const em = sizePt * PT_TO_MM;
  const subSize = sizePt * 0.7;
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);

  switch (node.type) {
    case 'slot': {
      const box = measureMathNode(doc, node, sizePt, style);
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(147, 197, 253);
      doc.setLineWidth(0.2);
      doc.roundedRect(x, baselineY - em * 0.76, box.width, em * 0.96, 0.8, 0.8, 'FD');
      setSerif(doc, sizePt * 0.88, false, true, family);
      doc.setTextColor(30, 64, 175);
      doc.text(node.label, x + box.width / 2, baselineY, { align: 'center' });
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      return box.width;
    }
    case 'number': {
      setSerif(doc, sizePt, false, false, family);
      doc.text(node.value, x, baselineY);
      return measureText(doc, node.value, sizePt, false, family);
    }
    case 'var': {
      if (node.symbol === 'π' || node.symbol === '∞') {
        drawVectorSymbol(doc, node.symbol, x, baselineY, em, style);
        return symbolWidth(node.symbol, em);
      }
      if (isNonAsciiGlyph(node.symbol)) {
        const upright = node.symbol === '¶' || node.symbol === 'Ŧ' || /[\u0300-\u036f]/.test(node.symbol);
        const g = renderUnicodeGlyph(node.symbol, sizePt, !upright, family, rgb);
        if (g) {
          const topY = baselineY - g.heightMm * 0.73;
          doc.addImage(g.dataUrl, 'PNG', x - g.widthMm * 0.06, topY, g.widthMm, g.heightMm, undefined, 'FAST');
          return g.widthMm * 0.88;
        }
      }
      setSerif(doc, sizePt, true, false, family);
      doc.text(node.symbol, x, baselineY);
      return measureText(doc, node.symbol, sizePt, true, family) + em * 0.06;
    }
    case 'op': {
      const pad = em * 0.22;
      if (VECTOR_SYMBOLS.has(node.symbol)) {
        drawVectorSymbol(doc, node.symbol, x + pad, baselineY, em, style);
        return symbolWidth(node.symbol, em) + pad * 2;
      }
      setSerif(doc, sizePt, false, false, family);
      doc.text(node.symbol, x + pad, baselineY);
      return measureText(doc, node.symbol, sizePt, false, family) + pad * 2;
    }
    case 'text': {
      setSerif(doc, sizePt, false, false, family);
      doc.text(node.text, x + em * 0.08, baselineY);
      return measureText(doc, node.text, sizePt, false, family) + em * 0.16;
    }
    case 'fraction': {
      const numB = measureMathList(doc, node.num, sizePt * 0.86, style);
      const denB = measureMathList(doc, node.den, sizePt * 0.86, style);
      const padX = em * 0.22;
      const barGap = em * 0.14;
      const axis = em * 0.26;
      const totalW = Math.max(numB.width, denB.width) + padX * 2;
      const barY = baselineY - axis;
      // Numerator
      drawMathList(
        doc,
        node.num,
        x + (totalW - numB.width) / 2,
        barY - barGap - numB.descent,
        sizePt * 0.86,
        style
      );
      // Fraction bar
      doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
      doc.setLineWidth(Math.max(0.22, em * 0.055));
      doc.line(x + em * 0.06, barY, x + totalW - em * 0.06, barY);
      // Denominator
      drawMathList(
        doc,
        node.den,
        x + (totalW - denB.width) / 2,
        barY + barGap + denB.ascent,
        sizePt * 0.86,
        style
      );
      return totalW;
    }
    case 'power': {
      const b = measureMathList(doc, node.base, sizePt, style);
      const e = measureMathList(doc, node.exp, subSize, style);
      drawMathList(doc, node.base, x, baselineY, sizePt, style);
      drawMathList(doc, node.exp, x + b.width + em * 0.04, baselineY - b.ascent * 0.62, subSize, style);
      return b.width + e.width + em * 0.05;
    }
    case 'subscript': {
      const b = measureMathList(doc, node.base, sizePt, style);
      const s = measureMathList(doc, node.sub, subSize, style);
      drawMathList(doc, node.base, x, baselineY, sizePt, style);
      drawMathList(doc, node.sub, x + b.width + em * 0.04, baselineY + em * 0.2, subSize, style);
      return b.width + s.width + em * 0.05;
    }
    case 'sqrt': {
      const rad = measureMathList(doc, node.radicand, sizePt, style);
      const idxB =
        node.index && node.index.length > 0
          ? measureMathList(doc, node.index, sizePt * 0.58, style)
          : null;
      const idxW = idxB ? idxB.width + em * 0.05 : 0;
      const hookW = em * 0.55;
      const topY = baselineY - rad.ascent - em * 0.16;
      const botY = baselineY + rad.descent + em * 0.04;
      if (idxB && node.index) {
        drawMathList(doc, node.index, x, baselineY - em * 0.48, sizePt * 0.58, style);
      }
      doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
      doc.setLineWidth(Math.max(0.22, em * 0.055));
      doc.setLineJoin('round');
      const sx = x + idxW;
      doc.line(sx, baselineY - em * 0.22, sx + hookW * 0.28, baselineY - em * 0.28);
      doc.line(sx + hookW * 0.28, baselineY - em * 0.28, sx + hookW * 0.56, botY);
      doc.line(sx + hookW * 0.56, botY, sx + hookW, topY);
      doc.line(sx + hookW, topY, sx + hookW + rad.width + em * 0.12, topY);
      drawMathList(doc, node.radicand, sx + hookW + em * 0.06, baselineY, sizePt, style);
      return idxW + hookW + rad.width + em * 0.16;
    }
    case 'parens': {
      const c = measureMathList(doc, node.content, sizePt, style);
      const pw = em * 0.36;
      const topY = baselineY - c.ascent - em * 0.06;
      const botY = baselineY + c.descent + em * 0.06;
      const leftChar = node.style === '[]' ? '[' : node.style === '{}' ? '{' : node.style === '||' ? '|' : '(';
      const rightChar = node.style === '[]' ? ']' : node.style === '{}' ? '}' : node.style === '||' ? '|' : ')';
      drawParen(doc, leftChar, x, topY, botY, pw, rgb);
      drawMathList(doc, node.content, x + pw + em * 0.04, baselineY, sizePt, style);
      drawParen(doc, rightChar, x + pw + c.width + em * 0.08, topY, botY, pw, rgb);
      return c.width + pw * 2 + em * 0.08;
    }
    case 'factorial': {
      const c = measureMathList(doc, node.content, sizePt, style);
      drawMathList(doc, node.content, x, baselineY, sizePt, style);
      setSerif(doc, sizePt, false, false, family);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      doc.text('!', x + c.width + em * 0.05, baselineY);
      return c.width + measureText(doc, '!', sizePt, false, family) + em * 0.1;
    }
    case 'integral': {
      const lay = computeIntegralLayout(doc, node, sizePt, style);
      const limSize = sizePt * 0.68;
      drawIntegralSign(doc, x, baselineY - lay.signAsc, baselineY + lay.signDesc, lay.intW, em, rgb);
      if (node.definite) {
        drawMathList(doc, node.upper, x + lay.upperOffsetX, baselineY + lay.upperBaselineOffsetY, limSize, style);
        drawMathList(doc, node.lower, x + lay.lowerOffsetX, baselineY + lay.lowerBaselineOffsetY, limSize, style);
      }
      drawMathList(doc, node.integrand, x + lay.bodyOffsetX, baselineY, sizePt, style);
      setSerif(doc, sizePt, true, false, family);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      doc.text(`d${node.variable}`, x + lay.dVarOffsetX, baselineY);
      return lay.totalWidth;
    }
    case 'derivative': {
      const isPartial = node.kind === 'partial';
      const opSize = sizePt * 0.85;
      const opEm = em * 0.85;
      const opTop = node.kind === 'second' ? 'd²' : 'd';
      const opBot = node.kind === 'second' ? `d${node.variable}²` : `d${node.variable}`;
      const pSymW = symbolWidth('∂', opEm);
      const opTopW = isPartial ? pSymW : measureText(doc, opTop, opSize, true, family);
      const opBotW = isPartial
        ? pSymW + measureText(doc, node.variable, opSize, true, family)
        : measureText(doc, opBot, opSize, true, family);
      const opW = Math.max(opTopW, opBotW) + em * 0.32;
      const barY = baselineY - em * 0.26;
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      if (isPartial) {
        drawVectorSymbol(doc, '∂', x + (opW - opTopW) / 2, barY - em * 0.18, opEm, style);
      } else {
        setSerif(doc, opSize, true, false, family);
        doc.text(opTop, x + (opW - opTopW) / 2, barY - em * 0.18);
      }
      doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
      doc.setLineWidth(Math.max(0.22, em * 0.055));
      doc.line(x + em * 0.06, barY, x + opW - em * 0.06, barY);
      if (isPartial) {
        const botX = x + (opW - opBotW) / 2;
        const botY = barY + em * 0.68;
        drawVectorSymbol(doc, '∂', botX, botY, opEm, style);
        setSerif(doc, opSize, true, false, family);
        doc.text(node.variable, botX + pSymW, botY);
      } else {
        setSerif(doc, opSize, true, false, family);
        doc.text(opBot, x + (opW - opBotW) / 2, barY + em * 0.68);
      }
      const exprB = measureMathList(doc, node.expr, sizePt, style);
      const pw = em * 0.32;
      const topY = baselineY - exprB.ascent - em * 0.06;
      const botY = baselineY + exprB.descent + em * 0.06;
      const px = x + opW + em * 0.16;
      drawParen(doc, '(', px, topY, botY, pw, rgb);
      drawMathList(doc, node.expr, px + pw, baselineY, sizePt, style);
      drawParen(doc, ')', px + pw + exprB.width, topY, botY, pw, rgb);
      return px + pw * 2 + exprB.width - x;
    }
    case 'sum':
    case 'product': {
      const loNodes: MathNode[] = [
        { id: 'v', type: 'var', symbol: node.indexVar },
        { id: 'eq', type: 'op', symbol: '=' },
        ...node.lower,
      ];
      const loB = measureMathList(doc, loNodes, sizePt * 0.64, style);
      const hiB = measureMathList(doc, node.upper, sizePt * 0.64, style);
      const symW = em * 0.95;
      const stackW = Math.max(symW, loB.width, hiB.width);
      const topY = baselineY - em * 0.92;
      const botY = baselineY + em * 0.32;
      const symX = x + (stackW - symW) / 2;
      if (node.type === 'sum') drawSigmaSign(doc, symX, topY, botY, symW, rgb);
      else drawPiSign(doc, symX, topY, botY, symW, rgb);
      drawMathList(doc, node.upper, x + (stackW - hiB.width) / 2, topY - hiB.descent - em * 0.12, sizePt * 0.64, style);
      drawMathList(doc, loNodes, x + (stackW - loB.width) / 2, botY + loB.ascent + em * 0.12, sizePt * 0.64, style);
      const termX = x + stackW + em * 0.25;
      const termB = measureMathList(doc, node.term, sizePt, style);
      drawMathList(doc, node.term, termX, baselineY, sizePt, style);
      return termX + termB.width - x;
    }
    case 'limit': {
      const limW = measureText(doc, 'lim', sizePt, false, family);
      const appNodes: MathNode[] = [
        { id: 'v', type: 'var', symbol: node.variable },
        { id: 'ar', type: 'op', symbol: '→' },
        ...node.approach,
      ];
      const appB = measureMathList(doc, appNodes, sizePt * 0.64, style);
      const stackW = Math.max(limW, appB.width);
      setSerif(doc, sizePt, false, false, family);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      doc.text('lim', x + (stackW - limW) / 2, baselineY);
      drawMathList(doc, appNodes, x + (stackW - appB.width) / 2, baselineY + appB.ascent + em * 0.22, sizePt * 0.64, style);
      const exprX = x + stackW + em * 0.25;
      const exprB = measureMathList(doc, node.expr, sizePt, style);
      drawMathList(doc, node.expr, exprX, baselineY, sizePt, style);
      return exprX + exprB.width - x;
    }
    case 'log': {
      setSerif(doc, sizePt, false, false, family);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      doc.text(node.kind, x, baselineY);
      let cx = x + measureText(doc, node.kind, sizePt, false, family);
      if (node.kind === 'log' && node.base && node.base.length > 0) {
        const bw = drawMathList(doc, node.base, cx, baselineY + em * 0.2, sizePt * 0.64, style);
        cx += bw;
      }
      cx += em * 0.1;
      const argB = measureMathList(doc, node.arg, sizePt, style);
      const pw = em * 0.28;
      const topY = baselineY - argB.ascent - em * 0.05;
      const botY = baselineY + argB.descent + em * 0.05;
      drawParen(doc, '(', cx, topY, botY, pw, rgb);
      drawMathList(doc, node.arg, cx + pw, baselineY, sizePt, style);
      drawParen(doc, ')', cx + pw + argB.width, topY, botY, pw, rgb);
      return cx + pw * 2 + argB.width - x;
    }
    case 'trig': {
      const label = node.fn === 'sin' ? 'sen' : node.fn;
      setSerif(doc, sizePt, false, false, family);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      doc.text(label, x, baselineY);
      let cx = x + measureText(doc, label, sizePt, false, family) + em * 0.1;
      const argB = measureMathList(doc, node.arg, sizePt, style);
      const pw = em * 0.28;
      const topY = baselineY - argB.ascent - em * 0.05;
      const botY = baselineY + argB.descent + em * 0.05;
      drawParen(doc, '(', cx, topY, botY, pw, rgb);
      drawMathList(doc, node.arg, cx + pw, baselineY, sizePt, style);
      drawParen(doc, ')', cx + pw + argB.width, topY, botY, pw, rgb);
      return cx + pw * 2 + argB.width - x;
    }
    case 'matrix2': {
      const a = measureMathList(doc, node.a, sizePt * 0.85, style);
      const b = measureMathList(doc, node.b, sizePt * 0.85, style);
      const c = measureMathList(doc, node.c, sizePt * 0.85, style);
      const d = measureMathList(doc, node.d, sizePt * 0.85, style);
      const col1 = Math.max(a.width, c.width);
      const col2 = Math.max(b.width, d.width);
      const colGap = em * 0.55;
      const rowH = Math.max(a.ascent + a.descent, b.ascent + b.descent, c.ascent + c.descent, d.ascent + d.descent) + em * 0.2;
      const pw = em * 0.36;
      const topY = baselineY - rowH - em * 0.2;
      const botY = baselineY + rowH - em * 0.35;
      drawParen(doc, '[', x, topY, botY, pw, rgb);
      const gx = x + pw + em * 0.08;
      const row1Y = baselineY - rowH * 0.45;
      const row2Y = baselineY + rowH * 0.55;
      drawMathList(doc, node.a, gx + (col1 - a.width) / 2, row1Y, sizePt * 0.85, style);
      drawMathList(doc, node.b, gx + col1 + colGap + (col2 - b.width) / 2, row1Y, sizePt * 0.85, style);
      drawMathList(doc, node.c, gx + (col1 - c.width) / 2, row2Y, sizePt * 0.85, style);
      drawMathList(doc, node.d, gx + col1 + colGap + (col2 - d.width) / 2, row2Y, sizePt * 0.85, style);
      drawParen(doc, ']', gx + col1 + colGap + col2 + em * 0.08, topY, botY, pw, rgb);
      return pw * 2 + col1 + colGap + col2 + em * 0.16;
    }
    case 'system': {
      const rows = node.eq3 !== undefined ? [node.eq1, node.eq2, node.eq3] : [node.eq1, node.eq2];
      const rowSize = sizePt * 0.9;
      const boxes = rows.map((r) => measureMathList(doc, r, rowSize, style));
      const maxW = Math.max(...boxes.map((b) => b.width));
      const rowGap = em * 0.38;
      const totalH =
        boxes.reduce((sum, b) => sum + b.ascent + b.descent, 0) + (boxes.length - 1) * rowGap;
      const axis = em * 0.28;
      const topY = baselineY - axis - totalH / 2 - em * 0.04;
      const botY = baselineY - axis + totalH / 2 + em * 0.04;
      const pw = em * 0.52;
      drawParen(doc, '{', x, topY, botY, pw, rgb);
      let curTop = baselineY - axis - totalH / 2;
      const rowX = x + pw + em * 0.1;
      rows.forEach((r, idx) => {
        const b = boxes[idx];
        const rowBaseline = curTop + b.ascent;
        drawMathList(doc, r, rowX, rowBaseline, rowSize, style);
        curTop += b.ascent + b.descent + rowGap;
      });
      return pw + maxW + em * 0.18;
    }
  }
}
