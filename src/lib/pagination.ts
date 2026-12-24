import type { GeneratedQuestion, MathNode } from '../types/exam';
import { DEFAULT_STOP_MESSAGE } from './coverStyle';
import { getFigureBlockHeightMm } from './geometryCatalog';
import { getGraphBlockHeightMm } from './graphEngine';

export type PrintPreviewPage =
  | { kind: 'questions'; pageNum: number; questions: GeneratedQuestion[] }
  | { kind: 'stop'; pageNum: number; message: string };

function maxExpressionDepthHeightMm(nodes: MathNode[]): number {
  if (nodes.length === 0) return 0;
  let h = 9;
  for (const n of nodes) {
    switch (n.type) {
      case 'fraction':
        h = Math.max(h, 15 + Math.max(0, maxExpressionDepthHeightMm(n.num) - 9) * 0.7 + Math.max(0, maxExpressionDepthHeightMm(n.den) - 9) * 0.7);
        break;
      case 'integral': {
        const bodyH = maxExpressionDepthHeightMm(n.integrand);
        const upperH = n.definite ? maxExpressionDepthHeightMm(n.upper) * 0.65 : 0;
        const lowerH = n.definite ? maxExpressionDepthHeightMm(n.lower) * 0.65 : 0;
        h = Math.max(h, Math.max(19, bodyH + 4, upperH + lowerH + 10));
        break;
      }
      case 'sum':
      case 'product':
        h = Math.max(h, 20);
        break;
      case 'matrix2':
        h = Math.max(h, 18);
        break;
      case 'system': {
        const rows = n.eq3 !== undefined ? [n.eq1, n.eq2, n.eq3] : [n.eq1, n.eq2];
        const sumH =
          rows.reduce((sum, r) => sum + Math.max(9, maxExpressionDepthHeightMm(r) * 0.92), 0) +
          (rows.length - 1) * 3.5 +
          2;
        h = Math.max(h, sumH);
        break;
      }
      case 'sqrt':
        h = Math.max(h, 12 + Math.max(0, maxExpressionDepthHeightMm(n.radicand) - 9) * 0.6);
        break;
      case 'power':
      case 'subscript':
        h = Math.max(h, 11);
        break;
      case 'parens':
        h = Math.max(h, maxExpressionDepthHeightMm(n.content) + 2);
        break;
      default:
        break;
    }
  }
  return h;
}

/**
 * Estimates vertical space (in millimeters) a single question occupies on a
 * printed Letter/A4 page, matching `pdfExport.ts` spacing closely.
 */
export function estimateQuestionHeightMm(
  q: GeneratedQuestion,
  showOptionsOnExam: boolean,
  innerWidthMm: number
): number {
  const hasSectionTitle = Boolean(q.sectionTitle?.trim());
  const hasSubjectTag = Boolean(q.subjectTag?.trim());
  const hasContext = Boolean(q.contextText?.trim() || q.contextTitle?.trim());
  let contextH = 0;
  if (hasContext) {
    const ctxChars = Math.max(40, Math.floor((innerWidthMm - 18) / 1.85));
    const ctxLines = Math.max(1, Math.ceil((q.contextText?.trim().length ?? 0) / ctxChars));
    contextH = 8 + (q.contextTitle?.trim() ? 5 : 0) + ctxLines * 4.4 + 4;
  }
  const charsPerLine = Math.max(36, Math.floor((innerWidthMm - 14) / 1.95));
  const stmtText = q.statement.trim() || 'Resuelve:';
  const stmtLines = Math.max(1, Math.ceil(stmtText.length / charsPerLine));
  const hasBodyVisual = Boolean(q.resolvedExpression.length > 0 || q.figure || q.graph);
  const exprH = q.resolvedExpression.length > 0 ? maxExpressionDepthHeightMm(q.resolvedExpression) + 8 : 0;
  const figureH = getFigureBlockHeightMm(q.figure);
  const graphH = getGraphBlockHeightMm(q.graph);
  const hasSideBySideGraph = Boolean(q.graph && q.resolvedExpression.length > 0);
  const bodyVisualH = hasSideBySideGraph
    ? figureH + Math.max(exprH, graphH)
    : exprH + figureH + graphH;
  const isOpen = q.evaluationStatus === 'open';
  const optCols = 2;
  const optColWidthMm = Math.max(20, (innerWidthMm - 10) / optCols - 10);
  const charsPerOptLine = Math.max(18, Math.floor(optColWidthMm / 1.95));
  let optionsBlockH = 0;
  if (showOptionsOnExam && !isOpen && q.options.length > 0) {
    const optionsRows = Math.ceil(q.options.length / optCols);
    for (let r = 0; r < optionsRows; r += 1) {
      let maxLines = 1;
      for (let c = 0; c < optCols; c += 1) {
        const opt = q.options[r * optCols + c];
        if (opt) {
          const lines = Math.max(1, Math.ceil(opt.label.trim().length / charsPerOptLine));
          if (lines > maxLines) {
            maxLines = lines;
          }
        }
      }
      optionsBlockH += maxLines === 1 ? 6.5 : maxLines * 4.5 + 2.2;
    }
    optionsBlockH += 3;
  }
  const preOptionsGap = showOptionsOnExam && !isOpen && hasBodyVisual ? 5 : 0;
  const workH = (q.workSpaceLines || 0) * 6 + (q.workSpaceLines > 0 ? 3 : 0);

  return (
    (hasSectionTitle ? 11 : 0) +
    (hasSubjectTag ? 5.5 : 0) +
    contextH +
    6 +
    stmtLines * 5 +
    bodyVisualH +
    preOptionsGap +
    (isOpen ? 6 : optionsBlockH) +
    workH +
    7
  );
}

/**
 * Splits questions into real Letter/A4 page buckets just like a PDF viewer,
 * honoring both physical page height limits AND explicit `stopAfter` (DETÉNGASE) breaks.
 */
export function paginateQuestionsIntoPages(
  questions: GeneratedQuestion[],
  paperSize: 'letter' | 'a4',
  showOptionsOnExam: boolean
): PrintPreviewPage[] {
  const pageW = paperSize === 'a4' ? 210 : 215.9;
  const pageH = paperSize === 'a4' ? 297 : 279.4;
  const margin = 20;
  const innerW = pageW - margin * 2;
  const startY = 26;
  const maxY = pageH - 22;

  const pages: PrintPreviewPage[] = [];
  let pageNum = 3;
  let y = startY;
  let bucket: GeneratedQuestion[] = [];

  for (const q of questions) {
    const estH = estimateQuestionHeightMm(q, showOptionsOnExam, innerW);

    if (bucket.length > 0 && y + estH > maxY) {
      pages.push({ kind: 'questions', pageNum, questions: bucket });
      pageNum += 1;
      bucket = [];
      y = startY;
    }

    bucket.push(q);
    y += estH;

    if (q.stopAfter) {
      pages.push({ kind: 'questions', pageNum, questions: bucket });
      pageNum += 1;
      bucket = [];
      y = startY;
      pages.push({
        kind: 'stop',
        pageNum,
        message: q.stopMessage?.trim() || DEFAULT_STOP_MESSAGE,
      });
      pageNum += 1;
    }
  }

  if (bucket.length > 0) {
    pages.push({ kind: 'questions', pageNum, questions: bucket });
  }

  return pages;
}
