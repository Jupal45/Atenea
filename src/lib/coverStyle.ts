import type {
  CoverExtraText,
  CoverExtraTextPosition,
  CoverTextAlign,
  CoverTextFont,
  CoverTextKey,
  CoverTextStyle,
  CoverTypography,
} from '../types/exam';

export const DEFAULT_STOP_MESSAGE = 'No continúe más hasta que se le indique.';

export interface CoverFontOption {
  id: CoverTextFont;
  label: string;
  group: 'Clásica (Serif)' | 'Moderna (Sans)' | 'Técnica (Mono)' | 'Display y Caligráfica';
  cssFamily: string;
  pdfFallback: 'times' | 'helvetica' | 'courier';
  /** Built-in PDF font can render natively without rasterizing */
  isNativePdf?: boolean;
  /** Optional relative tracking adjustment (in em) applied in previews and rasterized PDF text */
  letterSpacingEm?: number;
}

export const COVER_FONT_OPTIONS: CoverFontOption[] = [
  {
    id: 'serif',
    label: 'Source Serif 4',
    group: 'Clásica (Serif)',
    cssFamily: '"Source Serif 4", Georgia, serif',
    pdfFallback: 'times',
    isNativePdf: true,
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    group: 'Clásica (Serif)',
    cssFamily: '"Playfair Display", Georgia, serif',
    pdfFallback: 'times',
  },
  {
    id: 'merriweather',
    label: 'Merriweather',
    group: 'Clásica (Serif)',
    cssFamily: '"Merriweather", Georgia, serif',
    pdfFallback: 'times',
  },
  {
    id: 'garamond',
    label: 'EB Garamond',
    group: 'Clásica (Serif)',
    cssFamily: '"EB Garamond", Georgia, serif',
    pdfFallback: 'times',
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    group: 'Clásica (Serif)',
    cssFamily: '"Cinzel", Georgia, serif',
    pdfFallback: 'times',
  },
  {
    id: 'serifa',
    label: 'Serifa',
    group: 'Clásica (Serif)',
    cssFamily: '"Serifa", "Serifa BT", "Arvo", Georgia, serif',
    pdfFallback: 'times',
    letterSpacingEm: -0.015,
  },
  {
    id: 'rockwell',
    label: 'Rockwell',
    group: 'Clásica (Serif)',
    cssFamily: '"Rockwell", "Rockwell Nova", "Rokkitt", "Arvo", Georgia, serif',
    pdfFallback: 'times',
  },
  {
    id: 'sans',
    label: 'Plus Jakarta Sans',
    group: 'Moderna (Sans)',
    cssFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
    pdfFallback: 'helvetica',
    isNativePdf: true,
  },
  {
    id: 'inter',
    label: 'Inter',
    group: 'Moderna (Sans)',
    cssFamily: '"Inter", system-ui, sans-serif',
    pdfFallback: 'helvetica',
  },
  {
    id: 'montserrat',
    label: 'Montserrat',
    group: 'Moderna (Sans)',
    cssFamily: '"Montserrat", system-ui, sans-serif',
    pdfFallback: 'helvetica',
  },
  {
    id: 'oswald',
    label: 'Oswald',
    group: 'Moderna (Sans)',
    cssFamily: '"Oswald", system-ui, sans-serif',
    pdfFallback: 'helvetica',
  },
  {
    id: 'raleway',
    label: 'Raleway',
    group: 'Moderna (Sans)',
    cssFamily: '"Raleway", system-ui, sans-serif',
    pdfFallback: 'helvetica',
  },
  {
    id: 'mono',
    label: 'IBM Plex Mono',
    group: 'Técnica (Mono)',
    cssFamily: '"IBM Plex Mono", ui-monospace, monospace',
    pdfFallback: 'courier',
    isNativePdf: true,
  },
  {
    id: 'jetbrains',
    label: 'JetBrains Mono',
    group: 'Técnica (Mono)',
    cssFamily: '"JetBrains Mono", ui-monospace, monospace',
    pdfFallback: 'courier',
  },
  {
    id: 'spacemono',
    label: 'Space Mono',
    group: 'Técnica (Mono)',
    cssFamily: '"Space Mono", ui-monospace, monospace',
    pdfFallback: 'courier',
  },
  {
    id: 'americantypewriter',
    label: 'American Typewriter',
    group: 'Técnica (Mono)',
    cssFamily: '"American Typewriter", "Courier Prime", "Courier New", serif',
    pdfFallback: 'courier',
  },
  {
    id: 'abril',
    label: 'Abril Fatface',
    group: 'Display y Caligráfica',
    cssFamily: '"Abril Fatface", Georgia, serif',
    pdfFallback: 'times',
  },
  {
    id: 'caveat',
    label: 'Caveat',
    group: 'Display y Caligráfica',
    cssFamily: '"Caveat", cursive',
    pdfFallback: 'times',
  },
  {
    id: 'dancing',
    label: 'Dancing Script',
    group: 'Display y Caligráfica',
    cssFamily: '"Dancing Script", cursive',
    pdfFallback: 'times',
  },
];

export const COVER_FONT_GROUPS: CoverFontOption['group'][] = [
  'Clásica (Serif)',
  'Moderna (Sans)',
  'Técnica (Mono)',
  'Display y Caligráfica',
];

export function getCoverFontOption(font: CoverTextFont): CoverFontOption {
  return COVER_FONT_OPTIONS.find((f) => f.id === font) ?? COVER_FONT_OPTIONS[0];
}

export const COVER_TEXT_META: Record<
  CoverTextKey,
  { label: string; minPt: number; maxPt: number; defaultPt: number }
> = {
  institution: { label: 'Institución', minPt: 6, maxPt: 100, defaultPt: 10 },
  title: { label: 'Título', minPt: 8, maxPt: 100, defaultPt: 28 },
  subtitle: { label: 'Subtítulo', minPt: 6, maxPt: 100, defaultPt: 15 },
  instructions: { label: 'Instrucciones', minPt: 6, maxPt: 100, defaultPt: 10.5 },
};

export function createDefaultCoverTypography(): CoverTypography {
  return {
    institution: { font: 'sans', sizePt: 10, align: 'left', bold: true },
    title: { font: 'serif', sizePt: 28, align: 'left', bold: true },
    subtitle: { font: 'serif', sizePt: 15, align: 'left', bold: false },
    instructions: { font: 'serif', sizePt: 10.5, align: 'left', bold: false },
  };
}

export function mergeCoverTypography(
  partial?: Partial<CoverTypography> | null
): CoverTypography {
  const base = createDefaultCoverTypography();
  if (!partial) return base;
  return {
    institution: { ...base.institution, ...(partial.institution ?? {}) },
    title: { ...base.title, ...(partial.title ?? {}) },
    subtitle: { ...base.subtitle, ...(partial.subtitle ?? {}) },
    instructions: { ...base.instructions, ...(partial.instructions ?? {}) },
  };
}

export const COVER_EXTRA_TEXT_POSITIONS: Array<{ id: CoverExtraTextPosition; label: string }> = [
  { id: 'header', label: 'Encabezado' },
  { id: 'after-institution', label: 'Bajo institución' },
  { id: 'footer', label: 'Pie de portada' },
];

export function createDefaultExtraTextStyle(): CoverTextStyle {
  return {
    font: 'serif',
    sizePt: 11,
    align: 'left',
    bold: false,
  };
}

export function normalizeCoverExtraTexts(raw?: unknown): CoverExtraText[] {
  if (!Array.isArray(raw)) return [];
  const validFonts = new Set<CoverTextFont>(COVER_FONT_OPTIONS.map((o) => o.id));
  const validAligns = new Set<CoverTextAlign>(['left', 'center', 'right']);
  const validPositions = new Set<CoverExtraTextPosition>(['header', 'after-institution', 'footer']);
  const baseStyle = createDefaultExtraTextStyle();

  const out: CoverExtraText[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Partial<CoverExtraText>;
    const rawStyle = (obj.style ?? {}) as Partial<CoverTextStyle>;
    const sizeNum = Number(rawStyle.sizePt);
    const sizePt = Number.isFinite(sizeNum) ? Math.max(6, Math.min(100, sizeNum)) : baseStyle.sizePt;
    const font = validFonts.has(rawStyle.font as CoverTextFont)
      ? (rawStyle.font as CoverTextFont)
      : baseStyle.font;
    const align = validAligns.has(rawStyle.align as CoverTextAlign)
      ? (rawStyle.align as CoverTextAlign)
      : baseStyle.align;
    const position = validPositions.has(obj.position as CoverExtraTextPosition)
      ? (obj.position as CoverExtraTextPosition)
      : 'after-institution';

    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `extra_${idx + 1}`,
      text: typeof obj.text === 'string' ? obj.text : '',
      style: {
        font,
        sizePt,
        align,
        bold: Boolean(rawStyle.bold),
      },
      position,
    });
  });
  return out;
}

export function fontFamilyCssFor(font: CoverTextFont): string {
  return getCoverFontOption(font).cssFamily;
}

export function letterSpacingEmFor(font: CoverTextFont): number {
  return getCoverFontOption(font).letterSpacingEm ?? 0;
}

export function isCornerLogoAlign(
  align: string | undefined
): align is 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' {
  return (
    align === 'top-left' ||
    align === 'top-right' ||
    align === 'bottom-left' ||
    align === 'bottom-right'
  );
}

export function fontClassFor(font: CoverTextFont): string {
  if (
    font === 'mono' ||
    font === 'jetbrains' ||
    font === 'spacemono' ||
    font === 'americantypewriter'
  ) {
    return 'font-mono';
  }
  if (
    font === 'sans' ||
    font === 'inter' ||
    font === 'montserrat' ||
    font === 'oswald' ||
    font === 'raleway'
  ) {
    return 'font-sans';
  }
  return 'math-serif';
}

export function alignClassFor(align: CoverTextAlign): string {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return 'text-left';
}

export function ruleMarginClassFor(align: CoverTextAlign): string {
  if (align === 'center') return 'mx-auto';
  if (align === 'right') return 'ml-auto';
  return '';
}

export function pdfFontFor(font: CoverTextFont): 'times' | 'helvetica' | 'courier' {
  return getCoverFontOption(font).pdfFallback;
}

export interface LogoBoxMm {
  widthMm: number;
  heightMm: number;
  clamped: boolean;
}

/**
 * Computes exact rendered logo dimensions in millimeters while strictly preserving
 * aspect ratio. Wide horizontal logos shrink their height proportionally when
 * capped at `maxWidthMm`, so they never distort or reserve empty vertical space.
 */
export function computeLogoBoxMm(
  sizeMm: number,
  aspectRatio: number | undefined,
  maxWidthMm: number
): LogoBoxMm {
  const safeRatio =
    typeof aspectRatio === 'number' && Number.isFinite(aspectRatio) && aspectRatio > 0
      ? aspectRatio
      : 1;
  const requestedH = Math.max(10, Math.min(48, Number(sizeMm) || 18));
  const safeMaxW = Math.max(10, maxWidthMm);
  const rawW = requestedH * safeRatio;
  if (rawW > safeMaxW) {
    return {
      widthMm: safeMaxW,
      heightMm: safeMaxW / safeRatio,
      clamped: true,
    };
  }
  return {
    widthMm: rawW,
    heightMm: requestedH,
    clamped: false,
  };
}

