import type {
  BubbleSheetColumnsMode,
  BubbleSheetDesignConfig,
  BubbleSheetHeaderAlign,
  BubbleSheetShape,
  CoverTextFont,
  PdfDesignConfig,
  PdfMathFont,
  PdfSealColorMode,
} from '../types/exam';
import { COVER_FONT_OPTIONS } from './coverStyle';

export interface PdfColorPreset {
  id: string;
  name: string;
  description: string;
  colors: Pick<
    PdfDesignConfig,
    | 'primaryTextColor'
    | 'secondaryTextColor'
    | 'accentColor'
    | 'mathColor'
    | 'coverTitleColor'
    | 'dividerColor'
  >;
}

export const PDF_COLOR_PRESETS: PdfColorPreset[] = [
  {
    id: 'atenea',
    name: 'Editorial Suiza',
    description: 'Tinta oscura y azul marino institucional',
    colors: {
      primaryTextColor: '#18181B',
      secondaryTextColor: '#52525B',
      accentColor: '#1D3557',
      mathColor: '#18181B',
      coverTitleColor: '#18181B',
      dividerColor: '#E4E4E7',
    },
  },
  {
    id: 'monochrome',
    name: 'Monocromo Clásico',
    description: 'Negro puro para impresión láser de alto contraste',
    colors: {
      primaryTextColor: '#000000',
      secondaryTextColor: '#3F3F46',
      accentColor: '#18181B',
      mathColor: '#000000',
      coverTitleColor: '#000000',
      dividerColor: '#D4D4D8',
    },
  },
  {
    id: 'cobalt',
    name: 'Azul Académico',
    description: 'Encabezados y fórmulas con acento azul cobalto',
    colors: {
      primaryTextColor: '#0F172A',
      secondaryTextColor: '#475569',
      accentColor: '#1E40AF',
      mathColor: '#0F172A',
      coverTitleColor: '#1E3A8A',
      dividerColor: '#CBD5E1',
    },
  },
  {
    id: 'burgundy',
    name: 'Borgoña Universitario',
    description: 'Detalles en tono vino sobre grafito neutro',
    colors: {
      primaryTextColor: '#18181B',
      secondaryTextColor: '#52525B',
      accentColor: '#7F1D1D',
      mathColor: '#18181B',
      coverTitleColor: '#7F1D1D',
      dividerColor: '#E4E4E7',
    },
  },
  {
    id: 'forest',
    name: 'Verde Politécnico',
    description: 'Acento verde bosque discreto para ciencias',
    colors: {
      primaryTextColor: '#18181B',
      secondaryTextColor: '#52525B',
      accentColor: '#14532D',
      mathColor: '#18181B',
      coverTitleColor: '#14532D',
      dividerColor: '#E4E4E7',
    },
  },
];

export const PDF_MATH_FONT_OPTIONS: Array<{
  id: PdfMathFont;
  label: string;
  pdfFamily: 'times' | 'helvetica' | 'courier';
}> = [
  { id: 'serif', label: 'Clásica matemática (Serif)', pdfFamily: 'times' },
  { id: 'sans', label: 'Limpia moderna (Sans)', pdfFamily: 'helvetica' },
  { id: 'mono', label: 'Técnica monoespaciada (Mono)', pdfFamily: 'courier' },
];

export const SEAL_CODE_PALETTE: string[] = [
  '#1D3557', // Azul institucional
  '#7F1D1D', // Borgoña
  '#14532D', // Verde bosque
  '#1E40AF', // Azul cobalto
  '#581C87', // Púrpura académico
  '#0F766E', // Verde azulado
  '#9A3412', // Terracota
  '#3730A3', // Índigo
  '#9F1239', // Carmesí
  '#854D0E', // Ámbar oscuro
  '#334155', // Pizarra
  '#0369A1', // Azul cerúleo
];

export function deriveSealColorFromCode(uniqueCode: string): string {
  const clean = (uniqueCode || '').trim().toUpperCase();
  if (!clean) return SEAL_CODE_PALETTE[0];
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % SEAL_CODE_PALETTE.length;
  return SEAL_CODE_PALETTE[idx];
}

export function resolveSealColorHex(
  design: Pick<PdfDesignConfig, 'sealColorMode' | 'accentColor' | 'sealCustomColor'>,
  uniqueCode: string
): string {
  if (design.sealColorMode === 'custom') {
    return normalizeHexColor(design.sealCustomColor, '#1D3557');
  }
  if (design.sealColorMode === 'exam') {
    return normalizeHexColor(design.accentColor, '#1D3557');
  }
  return deriveSealColorFromCode(uniqueCode);
}

export interface DiscreetSealGeometry {
  cx: number;
  cy: number;
  r: number;
  dx: number;
  dy: number;
  inwardDepthMm: number;
  arcDeg: number;
  p0: { x: number; y: number };
  c1: { x: number; y: number };
  c2: { x: number; y: number };
  p1: { x: number; y: number };
  c3: { x: number; y: number };
  c4: { x: number; y: number };
  p2: { x: number; y: number };
}

/**
 * Computes exact cubic Bézier points for a discreet pure-color circular-segment seal
 * on the upper-middle right edge of the cover page. By shifting the circle center past
 * the right margin (`dx = 6.5 mm` with `r = 14 mm`), the visible arc spans ~124.7° (< 180°,
 * strictly less than a half circle) and protrudes only 7.5 mm inward.
 */
export function computeDiscreetSealGeometry(
  pageW: number,
  pageH: number
): DiscreetSealGeometry {
  const r = 14;
  const dx = 6.5;
  const cx = pageW + dx;
  const cy = pageH * 0.36;
  const dy = Math.sqrt(r * r - dx * dx);
  const theta = Math.acos(dx / r);
  const halfArc = theta / 2;
  const s = r * (4 / 3) * Math.tan(halfArc / 2);
  const sinT = dy / r;
  const cosT = dx / r;

  const p0 = { x: pageW, y: cy + dy };
  const c1 = { x: pageW - s * sinT, y: cy + dy - s * cosT };
  const p1 = { x: cx - r, y: cy };
  const c2 = { x: cx - r, y: cy + s };
  const c3 = { x: cx - r, y: cy - s };
  const p2 = { x: pageW, y: cy - dy };
  const c4 = { x: pageW - s * sinT, y: cy - dy + s * cosT };

  return {
    cx,
    cy,
    r,
    dx,
    dy,
    inwardDepthMm: r - dx,
    arcDeg: (2 * theta * 180) / Math.PI,
    p0,
    c1,
    c2,
    p1,
    c3,
    c4,
    p2,
  };
}

export function createDefaultBubbleSheetDesign(): BubbleSheetDesignConfig {
  return {
    title: 'Hoja de respuestas',
    keyTitle: 'Hoja de respuestas — CLAVE',
    subtitle: '',
    idBoxLabel: 'CÓDIGO ID',
    footerLabel: 'Hoja de respuestas',

    showSubtitle: true,
    showIdBox: true,
    showIdBoxBorder: false,
    showStudentBox: true,
    showStudentName: true,
    showStudentMatricula: true,
    showStudentGroup: true,
    showStudentDate: false,
    showStudentSignature: true,
    showExampleRow: true,
    showInstructions: true,
    showHeaderDivider: true,
    showGridHeader: true,
    showZebraStripes: true,
    showRowDividers: false,
    showBubbleLetters: true,
    showFiducials: true,
    showFooter: true,
    showPageNumber: true,

    titleColor: '#18181B',
    textColor: '#18181B',
    secondaryTextColor: '#52525B',
    borderColor: '#D4D4D8',
    dividerColor: '#18181B',
    headerBgColor: '#F4F4F5',
    zebraBgColor: '#FAFAFA',
    bubbleStrokeColor: '#3F3F46',
    bubbleLetterColor: '#A1A1AA',
    filledBubbleColor: '#18181B',
    idBoxBgColor: '#FFFFFF',
    idBoxBorderColor: '#18181B',

    titleFont: 'sans',
    bodyFont: 'sans',
    instructionsFont: 'serif',
    titleSizePt: 15,
    subtitleSizePt: 9.5,
    instructionsSizePt: 9.5,

    columnsMode: 'auto',
    bubbleScale: 1,
    bubbleStrokeWidthMm: 0.25,
    rowHeightMaxMm: 10.2,
    bubbleShape: 'circle',
    headerAlignment: 'left',
  };
}

export function normalizeBubbleSheetDesign(
  raw?: Partial<BubbleSheetDesignConfig> | null
): BubbleSheetDesignConfig {
  const base = createDefaultBubbleSheetDesign();
  if (!raw || typeof raw !== 'object') return base;

  const validFonts = new Set<CoverTextFont>(COVER_FONT_OPTIONS.map((f) => f.id));
  const validShapes = new Set<BubbleSheetShape>(['circle', 'rounded', 'square']);
  const validHeaderAligns = new Set<BubbleSheetHeaderAlign>(['left', 'center']);
  const validCols = new Set<BubbleSheetColumnsMode>(['auto', 1, 2, 3, 4, 5]);
  const safeText = (val: unknown, fallback: string, maxLen = 80) =>
    typeof val === 'string' ? val.slice(0, maxLen) : fallback;

  return {
    title: safeText(raw.title, base.title, 60),
    keyTitle: safeText(raw.keyTitle, base.keyTitle, 60),
    subtitle: safeText(raw.subtitle, base.subtitle, 100),
    idBoxLabel: safeText(raw.idBoxLabel, base.idBoxLabel, 24),
    footerLabel: safeText(raw.footerLabel, base.footerLabel, 60),

    showSubtitle: raw.showSubtitle ?? base.showSubtitle,
    showIdBox: raw.showIdBox ?? base.showIdBox,
    showIdBoxBorder: raw.showIdBoxBorder ?? base.showIdBoxBorder,
    showStudentBox: raw.showStudentBox ?? base.showStudentBox,
    showStudentName: raw.showStudentName ?? base.showStudentName,
    showStudentMatricula: raw.showStudentMatricula ?? base.showStudentMatricula,
    showStudentGroup: raw.showStudentGroup ?? base.showStudentGroup,
    showStudentDate: raw.showStudentDate ?? base.showStudentDate,
    showStudentSignature: raw.showStudentSignature ?? base.showStudentSignature,
    showExampleRow: raw.showExampleRow ?? base.showExampleRow,
    showInstructions: raw.showInstructions ?? base.showInstructions,
    showHeaderDivider: raw.showHeaderDivider ?? base.showHeaderDivider,
    showGridHeader: raw.showGridHeader ?? base.showGridHeader,
    showZebraStripes: raw.showZebraStripes ?? base.showZebraStripes,
    showRowDividers: raw.showRowDividers ?? base.showRowDividers,
    showBubbleLetters: raw.showBubbleLetters ?? base.showBubbleLetters,
    showFiducials: raw.showFiducials ?? base.showFiducials,
    showFooter: raw.showFooter ?? base.showFooter,
    showPageNumber: raw.showPageNumber ?? base.showPageNumber,

    titleColor: normalizeHexColor(raw.titleColor, base.titleColor),
    textColor: normalizeHexColor(raw.textColor, base.textColor),
    secondaryTextColor: normalizeHexColor(raw.secondaryTextColor, base.secondaryTextColor),
    borderColor: normalizeHexColor(raw.borderColor, base.borderColor),
    dividerColor: normalizeHexColor(raw.dividerColor, base.dividerColor),
    headerBgColor: normalizeHexColor(raw.headerBgColor, base.headerBgColor),
    zebraBgColor: normalizeHexColor(raw.zebraBgColor, base.zebraBgColor),
    bubbleStrokeColor: normalizeHexColor(raw.bubbleStrokeColor, base.bubbleStrokeColor),
    bubbleLetterColor: normalizeHexColor(raw.bubbleLetterColor, base.bubbleLetterColor),
    filledBubbleColor: normalizeHexColor(raw.filledBubbleColor, base.filledBubbleColor),
    idBoxBgColor: normalizeHexColor(raw.idBoxBgColor, base.idBoxBgColor),
    idBoxBorderColor: normalizeHexColor(raw.idBoxBorderColor, base.idBoxBorderColor),

    titleFont: validFonts.has(raw.titleFont as CoverTextFont)
      ? (raw.titleFont as CoverTextFont)
      : base.titleFont,
    bodyFont: validFonts.has(raw.bodyFont as CoverTextFont)
      ? (raw.bodyFont as CoverTextFont)
      : base.bodyFont,
    instructionsFont: validFonts.has(raw.instructionsFont as CoverTextFont)
      ? (raw.instructionsFont as CoverTextFont)
      : base.instructionsFont,
    titleSizePt: clampNumber(raw.titleSizePt, 10, 24, base.titleSizePt),
    subtitleSizePt: clampNumber(raw.subtitleSizePt, 7, 14, base.subtitleSizePt),
    instructionsSizePt: clampNumber(raw.instructionsSizePt, 7, 13, base.instructionsSizePt),

    columnsMode: validCols.has(raw.columnsMode as BubbleSheetColumnsMode)
      ? (raw.columnsMode as BubbleSheetColumnsMode)
      : base.columnsMode,
    bubbleScale: clampNumber(raw.bubbleScale, 0.65, 1, base.bubbleScale),
    bubbleStrokeWidthMm: clampNumber(raw.bubbleStrokeWidthMm, 0.15, 0.6, base.bubbleStrokeWidthMm),
    rowHeightMaxMm: clampNumber(raw.rowHeightMaxMm, 4.5, 12, base.rowHeightMaxMm),
    bubbleShape: validShapes.has(raw.bubbleShape as BubbleSheetShape)
      ? (raw.bubbleShape as BubbleSheetShape)
      : base.bubbleShape,
    headerAlignment: validHeaderAligns.has(raw.headerAlignment as BubbleSheetHeaderAlign)
      ? (raw.headerAlignment as BubbleSheetHeaderAlign)
      : base.headerAlignment,
  };
}

export function createDefaultPdfDesign(): PdfDesignConfig {
  return {
    includeCover: true,
    includeBubbleSheet: true,
    showCoverMetadata: true,
    showCoverStudentBox: true,
    showCoverInstructions: true,
    showPageHeader: true,
    showPageFooter: true,
    showUniqueId: true,
    showSectionHeaders: true,
    showQuestionPoints: true,
    showQuestionDivider: true,
    showWorkSpaceLines: true,

    showRightEdgeSeal: false,
    sealColorMode: 'auto',
    sealCustomColor: '#1D3557',

    primaryTextColor: '#18181B',
    secondaryTextColor: '#52525B',
    accentColor: '#1D3557',
    mathColor: '#18181B',
    coverTitleColor: '#18181B',
    dividerColor: '#E4E4E7',

    headingFont: 'sans',
    bodyFont: 'serif',
    mathFont: 'serif',
    chromeFont: 'sans',

    statementSizePt: 11,
    mathSizePt: 12,
    optionsSizePt: 10.5,
    sectionTitleSizePt: 10,
    chromeSizePt: 8,
    marginMm: 20,
    questionGapMm: 9,
    optionsGapMm: 5,
    optionsColumns: 2,

    bubbleSheet: createDefaultBubbleSheetDesign(),
  };
}

export function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.toUpperCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

export function hexToRgb(hex: string, fallback: [number, number, number] = [24, 24, 27]): [number, number, number] {
  const normalized = normalizeHexColor(hex, '');
  if (!normalized) return fallback;
  const num = parseInt(normalized.slice(1), 16);
  if (Number.isNaN(num)) return fallback;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizePdfDesign(raw?: Partial<PdfDesignConfig> | null): PdfDesignConfig {
  const base = createDefaultPdfDesign();
  if (!raw || typeof raw !== 'object') return base;

  const validFonts = new Set<CoverTextFont>(COVER_FONT_OPTIONS.map((f) => f.id));
  const validMathFonts = new Set<PdfMathFont>(['serif', 'sans', 'mono']);
  const validSealModes = new Set<PdfSealColorMode>(['auto', 'exam', 'custom']);

  return {
    includeCover: raw.includeCover ?? base.includeCover,
    includeBubbleSheet: raw.includeBubbleSheet ?? base.includeBubbleSheet,
    showCoverMetadata: raw.showCoverMetadata ?? base.showCoverMetadata,
    showCoverStudentBox: raw.showCoverStudentBox ?? base.showCoverStudentBox,
    showCoverInstructions: raw.showCoverInstructions ?? base.showCoverInstructions,
    showPageHeader: raw.showPageHeader ?? base.showPageHeader,
    showPageFooter: raw.showPageFooter ?? base.showPageFooter,
    showUniqueId: raw.showUniqueId ?? base.showUniqueId,
    showSectionHeaders: raw.showSectionHeaders ?? base.showSectionHeaders,
    showQuestionPoints: raw.showQuestionPoints ?? base.showQuestionPoints,
    showQuestionDivider: raw.showQuestionDivider ?? base.showQuestionDivider,
    showWorkSpaceLines: raw.showWorkSpaceLines ?? base.showWorkSpaceLines,

    showRightEdgeSeal: raw.showRightEdgeSeal ?? base.showRightEdgeSeal,
    sealColorMode: validSealModes.has(raw.sealColorMode as PdfSealColorMode)
      ? (raw.sealColorMode as PdfSealColorMode)
      : base.sealColorMode,
    sealCustomColor: normalizeHexColor(raw.sealCustomColor, base.sealCustomColor),

    primaryTextColor: normalizeHexColor(raw.primaryTextColor, base.primaryTextColor),
    secondaryTextColor: normalizeHexColor(raw.secondaryTextColor, base.secondaryTextColor),
    accentColor: normalizeHexColor(raw.accentColor, base.accentColor),
    mathColor: normalizeHexColor(raw.mathColor, base.mathColor),
    coverTitleColor: normalizeHexColor(raw.coverTitleColor, base.coverTitleColor),
    dividerColor: normalizeHexColor(raw.dividerColor, base.dividerColor),

    headingFont: validFonts.has(raw.headingFont as CoverTextFont)
      ? (raw.headingFont as CoverTextFont)
      : base.headingFont,
    bodyFont: validFonts.has(raw.bodyFont as CoverTextFont)
      ? (raw.bodyFont as CoverTextFont)
      : base.bodyFont,
    mathFont: validMathFonts.has(raw.mathFont as PdfMathFont)
      ? (raw.mathFont as PdfMathFont)
      : base.mathFont,
    chromeFont: validFonts.has(raw.chromeFont as CoverTextFont)
      ? (raw.chromeFont as CoverTextFont)
      : base.chromeFont,

    statementSizePt: clampNumber(raw.statementSizePt, 9, 15, base.statementSizePt),
    mathSizePt: clampNumber(raw.mathSizePt, 9, 18, base.mathSizePt),
    optionsSizePt: clampNumber(raw.optionsSizePt, 8, 14, base.optionsSizePt),
    sectionTitleSizePt: clampNumber(raw.sectionTitleSizePt, 8, 16, base.sectionTitleSizePt),
    chromeSizePt: clampNumber(raw.chromeSizePt, 6.5, 11, base.chromeSizePt),
    marginMm: clampNumber(raw.marginMm, 12, 30, base.marginMm),
    questionGapMm: clampNumber(raw.questionGapMm, 4, 16, base.questionGapMm),
    optionsGapMm: clampNumber(raw.optionsGapMm, 2, 12, base.optionsGapMm),
    optionsColumns: raw.optionsColumns === 1 ? 1 : 2,

    bubbleSheet: normalizeBubbleSheetDesign(raw.bubbleSheet),
  };
}

export function getPdfPageStructure(design?: Partial<PdfDesignConfig> | null): {
  coverPageNumber: number | null;
  bubbleSheetPageNumber: number | null;
  questionsStartPageNumber: number;
} {
  const d = normalizePdfDesign(design);
  let next = 1;
  const coverPageNumber = d.includeCover ? next++ : null;
  const bubbleSheetPageNumber = d.includeBubbleSheet ? next++ : null;
  return {
    coverPageNumber,
    bubbleSheetPageNumber,
    questionsStartPageNumber: next,
  };
}

export function mathFontToPdfFamily(font: PdfMathFont): 'times' | 'helvetica' | 'courier' {
  if (font === 'sans') return 'helvetica';
  if (font === 'mono') return 'courier';
  return 'times';
}
