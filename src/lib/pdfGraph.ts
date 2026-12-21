import type { jsPDF } from 'jspdf';
import type { QuestionGraph } from '../types/exam';
import {
  buildGraphScene,
  GRAPH_SIZE_DIMENSIONS_MM,
  type GraphScene,
} from './graphEngine';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [24, 24, 27];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function sanitizeGraphPdfText(raw: string): string {
  return raw
    .replace(/−/g, '-')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/₀/g, '0')
    .replace(/ˣ/g, '^x')
    .replace(/π/g, 'pi')
    .replace(/θ/g, 'theta')
    .replace(/√/g, 'sqrt')
    .replace(/∫/g, 'int')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~=')
    .replace(/×|·/g, '*');
}

/**
 * Renders a declarative `GraphScene` as native vector primitives in jsPDF,
 * matching `QuestionGraphSvg` coordinate-for-coordinate.
 */
export function drawGraphScenePdf(
  doc: jsPDF,
  scene: GraphScene,
  x: number,
  y: number,
  widthMm: number,
  heightMm: number
) {
  const sx = widthMm / scene.width;
  const sy = heightMm / scene.height;
  const sStroke = Math.min(sx, sy);

  doc.saveGraphicsState?.();
  doc.setLineCap('round');
  doc.setLineJoin('round');

  for (const prim of scene.primitives) {
    if (prim.kind === 'rect') {
      const style =
        prim.fill && prim.stroke ? 'FD' : prim.fill ? 'F' : prim.stroke ? 'S' : null;
      if (!style) continue;
      if (prim.fill) {
        const [r, g, b] = hexToRgb(prim.fill);
        doc.setFillColor(r, g, b);
      }
      if (prim.stroke) {
        const [r, g, b] = hexToRgb(prim.stroke);
        doc.setDrawColor(r, g, b);
        doc.setLineWidth(Math.max(0.14, (prim.strokeWidth ?? 0.45) * sStroke * 0.72));
      }
      doc.setLineDashPattern([], 0);
      doc.rect(x + prim.x * sx, y + prim.y * sy, prim.w * sx, prim.h * sy, style);
      continue;
    }

    if (prim.kind === 'polygon') {
      if (prim.points.length < 3) continue;
      const [r, g, b] = hexToRgb(prim.fill);
      doc.setFillColor(r, g, b);
      doc.setLineDashPattern([], 0);
      const startX = x + prim.points[0].x * sx;
      const startY = y + prim.points[0].y * sy;
      const deltas: number[][] = [];
      for (let i = 1; i < prim.points.length; i += 1) {
        deltas.push([
          (prim.points[i].x - prim.points[i - 1].x) * sx,
          (prim.points[i].y - prim.points[i - 1].y) * sy,
        ]);
      }
      doc.lines(deltas, startX, startY, [1, 1], 'F', true);
      continue;
    }

    if (prim.kind === 'line') {
      const [r, g, b] = hexToRgb(prim.stroke);
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(Math.max(0.12, prim.strokeWidth * sStroke * 0.72));
      doc.setLineDashPattern(prim.dashed ? [1.4, 1.0] : [], 0);
      doc.line(x + prim.x1 * sx, y + prim.y1 * sy, x + prim.x2 * sx, y + prim.y2 * sy);
      continue;
    }

    if (prim.kind === 'polyline') {
      if (prim.points.length < 2) continue;
      const [r, g, b] = hexToRgb(prim.stroke);
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(Math.max(0.22, prim.strokeWidth * sStroke * 0.72));
      doc.setLineDashPattern(prim.dashed ? [1.4, 1.0] : [], 0);
      const startX = x + prim.points[0].x * sx;
      const startY = y + prim.points[0].y * sy;
      const deltas: number[][] = [];
      for (let i = 1; i < prim.points.length; i += 1) {
        deltas.push([
          (prim.points[i].x - prim.points[i - 1].x) * sx,
          (prim.points[i].y - prim.points[i - 1].y) * sy,
        ]);
      }
      doc.lines(deltas, startX, startY, [1, 1], 'S', false);
      continue;
    }

    if (prim.kind === 'circle') {
      const style =
        prim.fill && prim.stroke ? 'FD' : prim.fill ? 'F' : prim.stroke ? 'S' : null;
      if (!style) continue;
      if (prim.fill) {
        const [r, g, b] = hexToRgb(prim.fill);
        doc.setFillColor(r, g, b);
      }
      if (prim.stroke) {
        const [r, g, b] = hexToRgb(prim.stroke);
        doc.setDrawColor(r, g, b);
        doc.setLineWidth(Math.max(0.18, (prim.strokeWidth ?? 0.6) * sStroke * 0.72));
      }
      doc.setLineDashPattern([], 0);
      doc.circle(x + prim.cx * sx, y + prim.cy * sy, prim.r * sStroke, style);
      continue;
    }

    if (prim.kind === 'text') {
      doc.setLineDashPattern([], 0);
      const [r, g, b] = hexToRgb(prim.color);
      doc.setTextColor(r, g, b);
      doc.setFont('times', prim.italic ? 'italic' : 'normal');
      const fontPt = Math.max(5.8, Math.min(11.5, prim.fontSize * sStroke * 2.55));
      doc.setFontSize(fontPt);
      doc.text(sanitizeGraphPdfText(prim.text), x + prim.x * sx, y + prim.y * sy, {
        align: prim.align ?? 'center',
      });
    }
  }

  doc.setLineDashPattern([], 0);
  doc.restoreGraphicsState?.();
}

/**
 * Draws a question's attached Cartesian graph (plus optional caption) at an
 * explicit box position and width, returning both the plot height and total height.
 */
export function drawQuestionGraphAtPdf(
  doc: jsPDF,
  graph: QuestionGraph,
  gx: number,
  topYMm: number,
  widthMm: number
): { widthMm: number; heightMm: number; totalHeightMm: number } {
  const dims = GRAPH_SIZE_DIMENSIONS_MM[graph.size] ?? GRAPH_SIZE_DIMENSIONS_MM.md;
  const heightMm = widthMm * (dims.heightMm / dims.widthMm);
  const scene = buildGraphScene(graph);
  drawGraphScenePdf(doc, scene, gx, topYMm, widthMm, heightMm);

  let usedH = heightMm + 2;
  const caption = graph.caption?.trim();
  if (caption) {
    doc.setFont('times', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    doc.text(sanitizeGraphPdfText(caption), gx + widthMm / 2, topYMm + heightMm + 3.2, {
      align: 'center',
      maxWidth: Math.max(20, widthMm),
    });
    usedH += 4.5;
  }
  return { widthMm, heightMm, totalHeightMm: usedH + 2.5 };
}

/**
 * Draws a question's attached Cartesian graph (plus optional caption) on the PDF
 * and returns the vertical space consumed in millimeters.
 */
export function drawQuestionGraphPdf(
  doc: jsPDF,
  graph: QuestionGraph,
  contentLeftMm: number,
  contentWidthMm: number,
  topYMm: number
): number {
  const dims = GRAPH_SIZE_DIMENSIONS_MM[graph.size] ?? GRAPH_SIZE_DIMENSIONS_MM.md;
  const widthMm = Math.min(dims.widthMm, contentWidthMm - 4);
  const gx =
    graph.align === 'center'
      ? contentLeftMm + (contentWidthMm - widthMm) / 2
      : contentLeftMm + 4;
  return drawQuestionGraphAtPdf(doc, graph, gx, topYMm, widthMm).totalHeightMm;
}
