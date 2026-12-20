import type { jsPDF } from 'jspdf';
import type { QuestionFigure } from '../types/exam';
import {
  buildFigureScene,
  FIGURE_SIZE_DIMENSIONS_MM,
  GEOMETRY_MAP,
  type FigureScene,
} from './geometryCatalog';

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

function pdfStyleFor(fill?: string, stroke?: string): 'F' | 'S' | 'FD' | null {
  if (fill && stroke) return 'FD';
  if (fill) return 'F';
  if (stroke) return 'S';
  return null;
}

/**
 * Renders a declarative `FigureScene` as crisp native vector primitives in jsPDF,
 * matching `GeometryFigureSvg` coordinate-for-coordinate.
 */
export function drawFigureScenePdf(
  doc: jsPDF,
  scene: FigureScene,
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
    if (prim.kind === 'polygon') {
      if (prim.points.length < 2) continue;
      const style = pdfStyleFor(prim.fill, prim.stroke);
      if (!style) continue;
      if (prim.fill) {
        const [r, g, b] = hexToRgb(prim.fill);
        doc.setFillColor(r, g, b);
      }
      if (prim.stroke) {
        const [r, g, b] = hexToRgb(prim.stroke);
        doc.setDrawColor(r, g, b);
        doc.setLineWidth(Math.max(0.18, (prim.strokeWidth ?? 1.2) * sStroke * 0.65));
      }
      doc.setLineDashPattern(prim.dashed ? [1.2, 1.0] : [], 0);
      const startX = x + prim.points[0].x * sx;
      const startY = y + prim.points[0].y * sy;
      const deltas: number[][] = [];
      for (let i = 1; i < prim.points.length; i += 1) {
        deltas.push([
          (prim.points[i].x - prim.points[i - 1].x) * sx,
          (prim.points[i].y - prim.points[i - 1].y) * sy,
        ]);
      }
      doc.lines(deltas, startX, startY, [1, 1], style, true);
      continue;
    }

    if (prim.kind === 'line') {
      const [r, g, b] = hexToRgb(prim.stroke ?? '#18181B');
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(Math.max(0.16, (prim.strokeWidth ?? 1.0) * sStroke * 0.65));
      doc.setLineDashPattern(prim.dashed ? [1.2, 1.0] : [], 0);
      doc.line(x + prim.x1 * sx, y + prim.y1 * sy, x + prim.x2 * sx, y + prim.y2 * sy);
      continue;
    }

    if (prim.kind === 'circle') {
      const style = pdfStyleFor(prim.fill, prim.stroke);
      if (!style) continue;
      if (prim.fill) {
        const [r, g, b] = hexToRgb(prim.fill);
        doc.setFillColor(r, g, b);
      }
      if (prim.stroke) {
        const [r, g, b] = hexToRgb(prim.stroke);
        doc.setDrawColor(r, g, b);
        doc.setLineWidth(Math.max(0.16, (prim.strokeWidth ?? 1.2) * sStroke * 0.65));
      }
      doc.setLineDashPattern(prim.dashed ? [1.2, 1.0] : [], 0);
      doc.circle(x + prim.cx * sx, y + prim.cy * sy, prim.r * sStroke, style);
      continue;
    }

    if (prim.kind === 'path') {
      const style = pdfStyleFor(prim.fill, prim.stroke);
      if (!style || prim.cubics.length === 0) continue;
      if (prim.fill) {
        const [r, g, b] = hexToRgb(prim.fill);
        doc.setFillColor(r, g, b);
      }
      if (prim.stroke) {
        const [r, g, b] = hexToRgb(prim.stroke);
        doc.setDrawColor(r, g, b);
        doc.setLineWidth(Math.max(0.16, (prim.strokeWidth ?? 1.2) * sStroke * 0.65));
      }
      doc.setLineDashPattern(prim.dashed ? [1.2, 1.0] : [], 0);

      // Build relative cubic bezier tuples for jsPDF.lines
      const startX = x + prim.start.x * sx;
      const startY = y + prim.start.y * sy;
      let curX = prim.start.x;
      let curY = prim.start.y;
      const segs: number[][] = [];
      for (const [c1x, c1y, c2x, c2y, ex, ey] of prim.cubics) {
        segs.push([
          (c1x - curX) * sx,
          (c1y - curY) * sy,
          (c2x - curX) * sx,
          (c2y - curY) * sy,
          (ex - curX) * sx,
          (ey - curY) * sy,
        ]);
        curX = ex;
        curY = ey;
      }
      doc.lines(segs, startX, startY, [1, 1], style, Boolean(prim.closed));
      continue;
    }

    if (prim.kind === 'text') {
      doc.setLineDashPattern([], 0);
      const [r, g, b] = hexToRgb(prim.color ?? '#18181B');
      doc.setTextColor(r, g, b);
      doc.setFont('times', prim.italic ? 'italic' : 'normal');
      // Convert scene font unit to pt matching SVG visual proportion
      const fontPt = Math.max(7, Math.min(13, (prim.fontSize ?? 6.2) * sStroke * 2.55));
      doc.setFontSize(fontPt);
      const cleanText = prim.text.replace(/θ/g, 'theta').replace(/π/g, 'pi');
      doc.text(cleanText, x + prim.x * sx, y + prim.y * sy, {
        align: prim.align ?? 'center',
      });
    }
  }

  doc.setLineDashPattern([], 0);
  doc.restoreGraphicsState?.();
}

/**
 * Draws a question's attached 2D/3D figure (plus optional caption) on the PDF
 * and returns the vertical space consumed in millimeters.
 */
export function drawQuestionFigurePdf(
  doc: jsPDF,
  figure: QuestionFigure,
  contentLeftMm: number,
  contentWidthMm: number,
  topYMm: number
): number {
  if (!GEOMETRY_MAP[figure.id]) return 0;
  const dims = FIGURE_SIZE_DIMENSIONS_MM[figure.size] ?? FIGURE_SIZE_DIMENSIONS_MM.md;
  const widthMm = Math.min(dims.widthMm, contentWidthMm - 4);
  const heightMm = widthMm * (dims.heightMm / dims.widthMm);
  const fx =
    figure.align === 'center'
      ? contentLeftMm + (contentWidthMm - widthMm) / 2
      : contentLeftMm + 4;
  const scene = buildFigureScene(figure);
  drawFigureScenePdf(doc, scene, fx, topYMm, widthMm, heightMm);

  let usedH = heightMm + 2;
  const caption = figure.caption?.trim();
  if (caption) {
    doc.setFont('times', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    const tx = figure.align === 'center' ? contentLeftMm + contentWidthMm / 2 : fx + widthMm / 2;
    doc.text(caption, tx, topYMm + heightMm + 3.2, {
      align: 'center',
      maxWidth: contentWidthMm - 8,
    });
    usedH += 4.5;
  }
  return usedH + 2.5;
}
