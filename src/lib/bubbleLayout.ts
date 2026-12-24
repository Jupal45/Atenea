import type { BubbleSheetColumnsMode, BubbleSheetDesignConfig } from '../types/exam';

export interface BubbleSheetLayout {
  cols: number;
  rowsPerCol: number;
  colGapMm: number;
  colW: number;
  rowH: number;
  bubbleR: number;
  spacing: number;
  numOffset: number;
  numFontPt: number;
  letterFontPt: number;
}

export interface BubbleSheetLayoutOptions {
  columnsMode?: BubbleSheetColumnsMode;
  bubbleScale?: number;
  rowHeightMaxMm?: number;
  showGridHeader?: boolean;
}

export interface BubbleSheetStudentFieldSlot {
  id: 'name' | 'matricula' | 'group' | 'date' | 'signature';
  label: string;
}

export function getBubbleSheetStudentFields(
  bs?: Partial<BubbleSheetDesignConfig> | null
): BubbleSheetStudentFieldSlot[] {
  const show = bs?.showStudentBox ?? true;
  if (!show) return [];
  const fields: BubbleSheetStudentFieldSlot[] = [];
  if (bs?.showStudentName ?? true) fields.push({ id: 'name', label: 'Nombre:' });
  if (bs?.showStudentMatricula ?? true) fields.push({ id: 'matricula', label: 'Matrícula:' });
  if (bs?.showStudentGroup ?? true) fields.push({ id: 'group', label: 'Grupo:' });
  if (bs?.showStudentDate ?? false) fields.push({ id: 'date', label: 'Fecha:' });
  if (bs?.showStudentSignature ?? true) fields.push({ id: 'signature', label: 'Firma:' });
  return fields;
}

export function computeBubbleSheetStudentBoxHeightMm(
  bs?: Partial<BubbleSheetDesignConfig> | null,
  filledKey = false
): number {
  if (filledKey) return 20;
  const count = getBubbleSheetStudentFields(bs).length;
  if (count === 0) return 0;
  const rows = Math.ceil(count / 2);
  return rows * 8 + 4; // 1 row -> 12mm, 2 rows -> 20mm, 3 rows -> 28mm
}

/**
 * Computes an adaptive or user-chosen multi-column bubble-sheet layout in millimeters
 * so that ALL question bubbles always fit comfortably onto ONE single printed page.
 */
export function computeBubbleSheetLayout(
  totalQuestions: number,
  optionCount: 4 | 5,
  innerWidthMm: number,
  availHeightMm: number,
  options?: BubbleSheetLayoutOptions
): BubbleSheetLayout {
  const safeTotal = Math.max(1, totalQuestions);
  const safeAvailH = Math.max(40, availHeightMm);
  const rowMax = Math.max(4.5, Math.min(12, options?.rowHeightMaxMm ?? 10.2));
  const scale = Math.max(0.65, Math.min(1, options?.bubbleScale ?? 1));
  const forcedCols = options?.columnsMode && options.columnsMode !== 'auto'
    ? Math.max(1, Math.min(5, options.columnsMode))
    : null;

  let bestCols = forcedCols ?? 2;
  if (forcedCols === null) {
    let bestScore = -1;
    for (let cols = 1; cols <= 5; cols += 1) {
      if (cols > safeTotal && cols > 2) continue;
      if (cols === 1) continue;

      const colGapMm = cols >= 4 ? 4 : cols === 3 ? 6 : 10;
      const colW = (innerWidthMm - colGapMm * (cols - 1)) / cols;
      const rowsPerCol = Math.ceil(safeTotal / cols);
      const maxRowH = Math.min(rowMax, safeAvailH / Math.max(1, rowsPerCol));

      const numColW = Math.min(12, Math.max(6.5, colW * 0.19));
      const usableBubblesW = colW - numColW - 2.5;
      const maxSpacingW = usableBubblesW / optionCount;
      const maxBubbleRW = (maxSpacingW * 0.72) / 2;
      const maxBubbleRH = maxRowH * 0.36;
      const bubbleR = Math.min(3.3, maxBubbleRW, maxBubbleRH);

      if (cols > 2 && maxRowH < 3.0) continue;
      if (cols > 2 && bubbleR < 1.15) continue;

      const score = bubbleR - (cols - 2) * 0.08;
      if (score > bestScore) {
        bestScore = score;
        bestCols = cols;
      }
    }
  }

  const cols = bestCols;
  const colGapMm = cols >= 4 ? 4 : cols === 3 ? 6 : cols === 2 ? 10 : 0;
  const colW = (innerWidthMm - colGapMm * (cols - 1)) / cols;
  const rowsPerCol = Math.ceil(safeTotal / cols);
  const rowH = Math.min(rowMax, safeAvailH / Math.max(1, rowsPerCol));

  const numColW = Math.min(14, Math.max(6.5, colW * 0.2));
  const usableBubblesW = colW - numColW - 2.5;
  const spacing = usableBubblesW / optionCount;
  const maxBubbleRW = (spacing * 0.76) / 2;
  const maxBubbleRH = rowH * 0.36;
  const maxAllowedR = Math.max(1.05, Math.min(3.3, maxBubbleRW, maxBubbleRH));
  const bubbleR = Math.max(0.95, maxAllowedR * scale);

  const numOffset = numColW + spacing / 2;
  const numFontPt = Math.max(5.5, Math.min(9.5, rowH * 1.15));
  const letterFontPt = Math.max(4.0, Math.min(7.2, bubbleR * 2.35));

  return {
    cols,
    rowsPerCol,
    colGapMm,
    colW,
    rowH,
    bubbleR,
    spacing,
    numOffset,
    numFontPt,
    letterFontPt,
  };
}

export const BUBBLE_SHEET_FIDUCIAL_MARGIN_MM = 10;
export const BUBBLE_SHEET_FIDUCIAL_SIZE_MM = 4.5;
export const BUBBLE_SHEET_CONTENT_MARGIN_MM = 18;
export const BUBBLE_SHEET_HEADER_H_MM = 6.5;

export interface BubbleSheetGridHeaderOptions {
  studentBoxHeightMm?: number;
  showExampleRow?: boolean;
  showInstructions?: boolean;
  instructionsSizePt?: number;
  showHeaderDivider?: boolean;
}

/**
 * Returns the exact baseline Y (in mm from top of page) of the bubble-grid header strip
 * given instruction line count and optional customization flags, preserving legacy exact
 * spacing when called with default parameters.
 */
export function computeBubbleSheetGridHeaderYMm(
  instructionLineCount: number,
  options?: BubbleSheetGridHeaderOptions
): number {
  const boxH = options?.studentBoxHeightMm ?? 20;
  const showExample = options?.showExampleRow ?? true;
  const showInstr = options?.showInstructions ?? true;
  const instrPt = options?.instructionsSizePt ?? 9.5;
  const lineStepMm = instrPt === 9.5 ? 4.5 : instrPt * 0.352778 * 1.32;

  let y = 42;
  if (boxH > 0) {
    y += boxH + 8; // default 20 + 8 = 28
  }
  if (showExample) {
    y += 7;
  }
  if (showInstr && instructionLineCount > 0) {
    y += instructionLineCount * lineStepMm + 5;
  }
  return y + 9; // divider line + top margin before header strip
}

export interface BubbleCenterMm {
  questionNumber: number; // 1-based
  optionIndex: number; // 0-based (0=A..4=E)
  xMm: number;
  yMm: number;
  radiusMm: number;
}

/**
 * Computes the exact physical center (xMm, yMm) and radius of every bubble circle
 * on Page 2, matching `drawBubbleSheetPage` in `pdfExport.ts` millimeter-for-millimeter.
 */
export function computeBubbleCentersMm(
  pageW: number,
  pageH: number,
  totalQuestions: number,
  optionCount: 4 | 5,
  headerTopY: number,
  options?: BubbleSheetLayoutOptions
): { layout: BubbleSheetLayout; centers: BubbleCenterMm[] } {
  const margin = BUBBLE_SHEET_CONTENT_MARGIN_MM;
  const innerW = pageW - margin * 2;
  const headerH = options?.showGridHeader === false ? 0 : BUBBLE_SHEET_HEADER_H_MM;
  const availH = Math.max(40, pageH - headerTopY - 24 - headerH);
  const layout = computeBubbleSheetLayout(totalQuestions, optionCount, innerW, availH, options);
  const firstRowY = headerTopY + headerH + layout.rowH * 0.52 - 3.2;

  const centers: BubbleCenterMm[] = [];
  for (let i = 0; i < totalQuestions; i += 1) {
    const c = Math.floor(i / layout.rowsPerCol);
    const r = i % layout.rowsPerCol;
    const cx = margin + c * (layout.colW + layout.colGapMm);
    const ry = firstRowY + r * layout.rowH;
    for (let li = 0; li < optionCount; li += 1) {
      centers.push({
        questionNumber: i + 1,
        optionIndex: li,
        xMm: cx + layout.numOffset + li * layout.spacing,
        yMm: ry,
        radiusMm: layout.bubbleR,
      });
    }
  }
  return { layout, centers };
}

