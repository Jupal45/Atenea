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

/**
 * Computes an adaptive multi-column bubble-sheet layout in millimeters so that
 * ALL question bubbles always fit comfortably onto ONE single printed page.
 */
export function computeBubbleSheetLayout(
  totalQuestions: number,
  optionCount: 4 | 5,
  innerWidthMm: number,
  availHeightMm: number
): BubbleSheetLayout {
  const safeTotal = Math.max(1, totalQuestions);
  const safeAvailH = Math.max(40, availHeightMm);

  // Pick the column count that maximizes usable bubble radius without overflowing height
  let bestCols = 2;
  let bestScore = -1;

  for (let cols = 1; cols <= 5; cols += 1) {
    if (cols > safeTotal && cols > 2) continue;
    // Prefer at least 2 columns for balanced classic exam look (unless <= 10 questions? keep 2 for familiarity)
    if (cols === 1) continue;

    const colGapMm = cols >= 4 ? 4 : cols === 3 ? 6 : 10;
    const colW = (innerWidthMm - colGapMm * (cols - 1)) / cols;
    const rowsPerCol = Math.ceil(safeTotal / cols);
    const maxRowH = Math.min(10.2, safeAvailH / Math.max(1, rowsPerCol));

    // Horizontal space needed for question number + bubbles
    const numColW = Math.min(12, Math.max(6.5, colW * 0.19));
    const usableBubblesW = colW - numColW - 2.5;
    const maxSpacingW = usableBubblesW / optionCount;
    const maxBubbleRW = (maxSpacingW * 0.72) / 2;
    const maxBubbleRH = maxRowH * 0.36;
    const bubbleR = Math.min(3.1, maxBubbleRW, maxBubbleRH);

    // Reject layouts where bubbles become impossibly tiny or overlap
    if (cols > 2 && maxRowH < 3.0) continue;
    if (cols > 2 && bubbleR < 1.15) continue;

    // Slight preference for fewer columns when bubble radius is essentially tied
    const score = bubbleR - (cols - 2) * 0.08;
    if (score > bestScore) {
      bestScore = score;
      bestCols = cols;
    }
  }

  const cols = bestCols;
  const colGapMm = cols >= 4 ? 4 : cols === 3 ? 6 : 10;
  const colW = (innerWidthMm - colGapMm * (cols - 1)) / cols;
  const rowsPerCol = Math.ceil(safeTotal / cols);
  const rowH = Math.min(10.2, safeAvailH / Math.max(1, rowsPerCol));

  const numColW = Math.min(14, Math.max(6.5, colW * 0.2));
  const usableBubblesW = colW - numColW - 2.5;
  const spacing = usableBubblesW / optionCount;
  const maxBubbleRW = (spacing * 0.76) / 2;
  const maxBubbleRH = rowH * 0.36;
  const bubbleR = Math.max(1.05, Math.min(3.1, maxBubbleRW, maxBubbleRH));

  const numOffset = numColW + spacing / 2;
  const numFontPt = Math.max(5.5, Math.min(9.5, rowH * 1.15));
  const letterFontPt = Math.max(4.0, Math.min(7.0, bubbleR * 2.35));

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

/**
 * Returns the exact baseline Y (in mm from top of page) of the horizontal rule
 * right above the bubble grid, given the number of wrapped instruction lines.
 */
export function computeBubbleSheetGridHeaderYMm(instructionLineCount: number): number {
  let y = 42 + 28 + 7; // name box + example row + gap before instructions
  if (instructionLineCount > 0) {
    y += instructionLineCount * 4.5 + 5;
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
  headerTopY: number
): { layout: BubbleSheetLayout; centers: BubbleCenterMm[] } {
  const margin = BUBBLE_SHEET_CONTENT_MARGIN_MM;
  const innerW = pageW - margin * 2;
  const availH = Math.max(40, pageH - headerTopY - 24 - BUBBLE_SHEET_HEADER_H_MM);
  const layout = computeBubbleSheetLayout(totalQuestions, optionCount, innerW, availH);
  const firstRowY = headerTopY + BUBBLE_SHEET_HEADER_H_MM + layout.rowH * 0.52 - 3.2;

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

