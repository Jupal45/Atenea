import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type {
  CoverLogo,
  CoverTextAlign,
  CoverTextFont,
  Exam,
  GeneratedExamVersion,
  PdfDesignConfig,
} from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import {
  BUBBLE_SHEET_CONTENT_MARGIN_MM,
  BUBBLE_SHEET_FIDUCIAL_MARGIN_MM,
  BUBBLE_SHEET_FIDUCIAL_SIZE_MM,
  BUBBLE_SHEET_HEADER_H_MM,
  computeBubbleSheetGridHeaderYMm,
  computeBubbleSheetLayout,
} from './bubbleLayout';
import {
  computeLogoBoxMm,
  DEFAULT_STOP_MESSAGE,
  getCoverFontOption,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
  pdfFontFor,
} from './coverStyle';
import { astToPlainText } from './mathAst';
import { getFigureBlockHeightMm } from './geometryCatalog';
import { computeGraphWithOperationLayoutMm, getGraphBlockHeightMm } from './graphEngine';
import {
  getPdfPageStructure,
  hexToRgb,
  mathFontToPdfFamily,
  normalizePdfDesign,
  resolveSealColorHex,
} from './pdfDesign';
import { drawQuestionFigurePdf } from './pdfGeometry';
import { drawQuestionGraphAtPdf, drawQuestionGraphPdf } from './pdfGraph';
import { drawMathList, measureMathList, type PdfMathStyle } from './pdfMath';

const PT_TO_MM = 0.352778;

const PDF_SYMBOL_REPLACEMENTS: Array<[RegExp, string]> = [
  [/−/g, '-'],
  [/≤/g, '<='],
  [/≥/g, '>='],
  [/≠/g, '!='],
  [/≈/g, '~='],
  [/→/g, '->'],
  [/⇒/g, '=>'],
  [/⇔/g, '<=>'],
  [/∞/g, 'inf'],
  [/π/g, 'pi'],
  [/∂/g, 'd'],
  [/∫/g, 'int'],
  [/∑/g, 'sum'],
  [/∏/g, 'prod'],
  [/√/g, 'sqrt'],
  [/·/g, '*'],
  [/∈/g, ' in '],
  [/∉/g, ' not in '],
  [/∪/g, ' U '],
  [/∩/g, ' n '],
  [/∅/g, '{}'],
  [/∀/g, 'para todo '],
  [/∃/g, 'existe '],
  [/α/g, 'alfa'],
  [/β/g, 'beta'],
  [/γ/g, 'gamma'],
  [/δ/g, 'delta'],
  [/ε/g, 'epsilon'],
  [/θ/g, 'theta'],
  [/λ/g, 'lambda'],
  [/μ/g, 'mu'],
  [/σ/g, 'sigma'],
  [/φ/g, 'phi'],
  [/ω/g, 'omega'],
  [/Δ/g, 'Delta'],
  [/Σ/g, 'Sigma'],
  [/Π/g, 'Pi'],
  [/Ω/g, 'Omega'],
  [/ℝ/g, 'R'],
  [/ℤ/g, 'Z'],
  [/ℕ/g, 'N'],
  [/ℚ/g, 'Q'],
  [/ℂ/g, 'C'],
  [/ᵢ/g, '_i'],
  [/ⱼ/g, '_j'],
  [/ₖ/g, '_k'],
  [/ₙ/g, '_n'],
  [/₀/g, '_0'],
  [/₁/g, '_1'],
  [/₂/g, '_2'],
  [/₃/g, '_3'],
  [/₄/g, '_4'],
  [/₅/g, '_5'],
  [/₆/g, '_6'],
  [/₇/g, '_7'],
  [/₈/g, '_8'],
  [/₉/g, '_9'],
];

/**
 * Replaces Unicode math characters unsupported by jsPDF's built-in WinAnsi fonts
 * with readable ASCII equivalents while preserving Spanish accents, ×, ÷, ±, °, and ².
 */
export function sanitizePdfText(text: string): string {
  let out = text;
  for (const [pattern, replacement] of PDF_SYMBOL_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

async function ensureCoverFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  try {
    await document.fonts.ready;
  } catch {
    // Continue gracefully
  }
}

interface CachedRasterBlock {
  dataUrl: string;
  imgW: number;
  imgH: number;
  padXMm: number;
  padYMm: number;
  heightMm: number;
}

const rasterTextCache = new Map<string, CachedRasterBlock>();

/**
 * Draws a styled text block onto the PDF. Built-in Serif/Sans/Mono use fast vector
 * text; custom Google Fonts / Serifa are rasterized at high DPI (~300 DPI) with
 * in-memory caching so both Cover and Questions match the chosen typeface.
 */
function drawCoverTextBlock(
  doc: jsPDF,
  text: string,
  font: CoverTextFont,
  sizePt: number,
  align: CoverTextAlign,
  weight: 'normal' | 'bold',
  italic: boolean,
  colorRgb: [number, number, number],
  boxLeft: number,
  boxWidth: number,
  topY: number,
  lineHeightFactor: number,
  measureOnly = false
): number {
  const fontOpt = getCoverFontOption(font);
  const anchorX =
    align === 'center' ? boxLeft + boxWidth / 2 : align === 'right' ? boxLeft + boxWidth : boxLeft;

  // Rasterize non-native web fonts via offscreen canvas for pixel-faithful print output
  if (!fontOpt.isNativePdf && typeof document !== 'undefined') {
    try {
      const cacheKey = `${text}|${font}|${sizePt}|${align}|${weight}|${italic ? 1 : 0}|${colorRgb.join(',')}|${boxWidth.toFixed(2)}|${lineHeightFactor}`;
      const cached = rasterTextCache.get(cacheKey);
      if (cached) {
        if (!measureOnly) {
          const xOff =
            align === 'center'
              ? boxLeft + boxWidth / 2 - cached.imgW / 2
              : align === 'right'
                ? boxLeft + boxWidth - cached.imgW + cached.padXMm
                : boxLeft - cached.padXMm;
          doc.addImage(
            cached.dataUrl,
            'PNG',
            xOff,
            topY - cached.padYMm,
            cached.imgW,
            cached.imgH,
            undefined,
            'FAST'
          );
        }
        return cached.heightMm;
      }

      const scale = sizePt >= 16 ? 4 : 3.5; // Crisp high-DPI print resolution
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const pxFont = sizePt * scale;
        const maxPxW = (boxWidth / PT_TO_MM) * scale;
        const fontSpec = `${italic ? 'italic ' : ''}${weight} ${pxFont}px ${fontOpt.cssFamily}`;
        ctx.font = fontSpec;

        // Word-wrap to innerW
        const paragraphs = text.split('\n');
        const lines: string[] = [];
        for (const para of paragraphs) {
          const words = para.split(/\s+/).filter(Boolean);
          if (words.length === 0) {
            lines.push('');
            continue;
          }
          let cur = words[0];
          for (let i = 1; i < words.length; i += 1) {
            const candidate = `${cur} ${words[i]}`;
            if (ctx.measureText(candidate).width <= maxPxW) {
              cur = candidate;
            } else {
              lines.push(cur);
              cur = words[i];
            }
          }
          lines.push(cur);
        }

        const totalHeightMm = lines.length * sizePt * PT_TO_MM * lineHeightFactor;
        if (measureOnly) {
          return totalHeightMm;
        }
        const linePx = pxFont * lineHeightFactor;
        const padX = Math.ceil(pxFont * 0.12);
        const padY = Math.ceil(pxFont * 0.25);
        canvas.width = Math.max(20, Math.ceil(maxPxW) + padX * 2);
        canvas.height = Math.max(20, Math.ceil(lines.length * linePx) + padY * 2);

        ctx.font = fontSpec;
        ctx.fillStyle = `rgb(${colorRgb[0]}, ${colorRgb[1]}, ${colorRgb[2]})`;
        ctx.textBaseline = 'top';
        ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
        const tx =
          align === 'center' ? canvas.width / 2 : align === 'right' ? canvas.width - padX : padX;
        lines.forEach((ln, idx) => {
          ctx.fillText(ln, tx, padY + idx * linePx);
        });

        const dataUrl = canvas.toDataURL('image/png');
        const imgW = (canvas.width / scale) * PT_TO_MM;
        const imgH = (canvas.height / scale) * PT_TO_MM;
        const padXMm = (padX / scale) * PT_TO_MM;
        const padYMm = (padY / scale) * PT_TO_MM;

        if (rasterTextCache.size > 300) {
          rasterTextCache.clear();
        }
        rasterTextCache.set(cacheKey, {
          dataUrl,
          imgW,
          imgH,
          padXMm,
          padYMm,
          heightMm: totalHeightMm,
        });

        const xOff =
          align === 'center'
            ? boxLeft + boxWidth / 2 - imgW / 2
            : align === 'right'
              ? boxLeft + boxWidth - imgW + padXMm
              : boxLeft - padXMm;
        doc.addImage(
          dataUrl,
          'PNG',
          xOff,
          topY - padYMm,
          imgW,
          imgH,
          undefined,
          'FAST'
        );
        return totalHeightMm;
      }
    } catch {
      // Fall through to native vector font gracefully
    }
  }

  const pdfFam = pdfFontFor(font);
  const style =
    weight === 'bold' && italic
      ? pdfFam === 'times'
        ? 'bolditalic'
        : 'bold'
      : weight === 'bold'
        ? 'bold'
        : italic && pdfFam === 'times'
          ? 'italic'
          : 'normal';
  doc.setFont(pdfFam, style);
  doc.setFontSize(sizePt);
  doc.setTextColor(colorRgb[0], colorRgb[1], colorRgb[2]);
  const lines = doc.splitTextToSize(text, boxWidth);
  if (!measureOnly) {
    doc.text(lines, anchorX, topY + sizePt * PT_TO_MM * 0.78, { align });
  }
  return lines.length * sizePt * PT_TO_MM * lineHeightFactor;
}

function drawInlineBaselineText(
  doc: jsPDF,
  text: string,
  font: CoverTextFont,
  sizePt: number,
  align: CoverTextAlign,
  weight: 'normal' | 'bold',
  italic: boolean,
  colorRgb: [number, number, number],
  boxLeft: number,
  boxWidth: number,
  baselineY: number,
  lineHeightFactor = 1.32
): number {
  const topY = baselineY - sizePt * PT_TO_MM * 0.78;
  return drawCoverTextBlock(
    doc,
    text,
    font,
    sizePt,
    align,
    weight,
    italic,
    colorRgb,
    boxLeft,
    boxWidth,
    topY,
    lineHeightFactor,
    false
  );
}

function safeFileSlug(title: string): string {
  const cleaned = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'examen';
}

interface LoadedLogoDims {
  widthPx: number;
  heightPx: number;
}

async function measureLogoDimensions(logos: CoverLogo[]): Promise<Record<string, LoadedLogoDims>> {
  const map: Record<string, LoadedLogoDims> = {};
  if (typeof Image === 'undefined') return map;
  await Promise.all(
    logos.map(
      (logo) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            map[logo.id] = {
              widthPx: img.naturalWidth || 1,
              heightPx: img.naturalHeight || 1,
            };
            resolve();
          };
          img.onerror = () => resolve();
          img.src = logo.dataUrl;
        })
    )
  );
  return map;
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.includes('image/png')) return 'PNG';
  if (dataUrl.includes('image/webp')) return 'WEBP';
  return 'JPEG';
}

/**
 * Draws a pure solid-color semicircular seal flush with the right edge of the cover page.
 * Its fill color comes from either the exam's unique code hash, the exam's
 * accent color, or a custom user-picked seal color.
 */
function drawRightEdgeSeal(
  doc: jsPDF,
  exam: Exam,
  version: GeneratedExamVersion,
  pageW: number,
  pageH: number
) {
  const design = normalizePdfDesign(exam.pdfDesign);
  if (!design.showRightEdgeSeal) return;

  const sealHex = resolveSealColorHex(design, version.uniqueCode);
  const sealRgb = hexToRgb(sealHex, [29, 53, 87]);
  const cx = pageW;
  const cy = pageH / 2;
  const r = 19;
  const k = 0.5522847498;

  // Pure solid-color filled left-pointing semicircle strictly inside [0..pageW]
  doc.setFillColor(sealRgb[0], sealRgb[1], sealRgb[2]);
  doc.moveTo(cx, cy - r);
  doc.curveTo(cx - r * k, cy - r, cx - r, cy - r * k, cx - r, cy);
  doc.curveTo(cx - r, cy + r * k, cx - r * k, cy + r, cx, cy + r);
  doc.lineTo(cx, cy - r);
  doc.fill();
}

function drawCoverPage(
  doc: jsPDF,
  exam: Exam,
  version: GeneratedExamVersion,
  pageW: number,
  pageH: number,
  logoDims: Record<string, LoadedLogoDims>,
  coverMeta?: { questionCount: number; totalPoints: number }
) {
  const { cover } = exam;
  const design = normalizePdfDesign(exam.pdfDesign);
  const primaryRgb = hexToRgb(design.primaryTextColor, [24, 24, 27]);
  const secondaryRgb = hexToRgb(design.secondaryTextColor, [82, 82, 91]);
  const accentRgb = hexToRgb(design.accentColor, [29, 53, 87]);
  const coverTitleRgb = hexToRgb(design.coverTitleColor, primaryRgb);
  const dividerRgb = hexToRgb(design.dividerColor, [228, 228, 231]);
  const margin = 22;
  const innerW = pageW - margin * 2;

  // Frame by selected cover style
  if (cover.style === 'academic') {
    doc.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.setLineWidth(0.5);
    doc.rect(12, 12, pageW - 24, pageH - 24);
    doc.setLineWidth(0.18);
    doc.rect(14, 14, pageW - 28, pageH - 28);
  } else if (cover.style === 'editorial') {
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(0, 0, 10, pageH, 'F');
  } else {
    doc.setDrawColor(dividerRgb[0], dividerRgb[1], dividerRgb[2]);
    doc.setLineWidth(0.25);
    doc.line(margin, 20, pageW - margin, 20);
  }

  let y = 24;

  const typo = mergeCoverTypography(cover.typography);
  const extraTexts = normalizeCoverExtraTexts(cover.extraTexts);
  const headerExtras = extraTexts.filter((t) => t.position === 'header' && t.text.trim());
  const afterInstExtras = extraTexts.filter(
    (t) => t.position === 'after-institution' && t.text.trim()
  );
  const footerExtras = extraTexts.filter((t) => t.position === 'footer' && t.text.trim());

  const logos = cover.logos ?? [];
  const leftLogos = logos.filter((l) => l.align === 'left');
  const centerLogos = logos.filter((l) => l.align === 'center');
  const rightLogos = logos.filter((l) => l.align === 'right');

  const drawVersionBadgeAt = (bx: number, by: number, bw: number, bh: number) => {
    doc.setDrawColor(24, 24, 27);
    doc.setLineWidth(0.35);
    doc.rect(bx, by, bw, bh);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(113, 113, 122);
    doc.text('VERSIÓN', bx + bw / 2, by + 3.8, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(24, 24, 27);
    doc.text(version.versionCode, bx + bw / 2, by + 8.8, { align: 'center' });
  };

  // Optional header extras sit cleanly above the title + logo band
  if (cover.showVersionCode && rightLogos.length > 0 && headerExtras.length === 0) {
    const badgeW = 24;
    const badgeH = 10.5;
    drawVersionBadgeAt(pageW - margin - badgeW, 18, badgeW, badgeH);
    y = 32;
  }

  for (const item of headerExtras) {
    const h = drawCoverTextBlock(
      doc,
      item.text.trim(),
      item.style.font,
      item.style.sizePt,
      item.style.align,
      item.style.bold ? 'bold' : 'normal',
      false,
      secondaryRgb,
      margin,
      innerW,
      y,
      1.24
    );
    y += h + 2;
  }

  if (cover.showVersionCode && rightLogos.length > 0 && headerExtras.length > 0) {
    const badgeW = 24;
    const badgeH = 10.5;
    drawVersionBadgeAt(pageW - margin - badgeW, y, badgeW, badgeH);
    y += badgeH + 3;
  }

  // Size left/right/center logo groups so left & right logos flank the title
  // and stay vertically centered with the title line itself.
  const gap = 3.5;
  const sideMaxW =
    leftLogos.length > 0 && rightLogos.length > 0
      ? innerW * 0.27
      : innerW * 0.34;
  const sizeGroup = (list: CoverLogo[], maxGroupW: number) => {
    if (list.length === 0) return [] as Array<{ logo: CoverLogo; w: number; h: number }>;
    const totalGap = Math.max(0, list.length - 1) * gap;
    const perLogoMaxW = list.length === 1 ? maxGroupW : Math.max(12, (maxGroupW - totalGap) / list.length);
    return list.map((logo) => {
      const d = logoDims[logo.id];
      const ratio = d ? d.widthPx / d.heightPx : logo.aspectRatio ?? 1;
      const box = computeLogoBoxMm(logo.sizeMm, ratio, perLogoMaxW);
      return { logo, w: box.widthMm, h: box.heightMm };
    });
  };

  const leftSized = sizeGroup(leftLogos, sideMaxW);
  const rightSized = sizeGroup(rightLogos, sideMaxW);
  const centerSized = sizeGroup(centerLogos, innerW * 0.52);

  // If centered logos are present, place them directly above the title centered
  if (centerSized.length > 0) {
    const maxCenterH = centerSized.reduce((acc, it) => Math.max(acc, it.h), 0);
    const totalCenterW =
      centerSized.reduce((acc, it) => acc + it.w, 0) +
      Math.max(0, centerSized.length - 1) * gap;
    let cx = margin + (innerW - totalCenterW) / 2;
    centerSized.forEach(({ logo, w, h }) => {
      try {
        doc.addImage(
          logo.dataUrl,
          getImageFormat(logo.dataUrl),
          cx,
          y + (maxCenterH - h) / 2,
          w,
          h,
          undefined,
          'FAST'
        );
      } catch {
        // Skip corrupt image gracefully
      }
      cx += w + gap;
    });
    y += maxCenterH + 3.5;
  }

  const leftGroupW =
    leftSized.reduce((acc, it) => acc + it.w, 0) + Math.max(0, leftSized.length - 1) * gap;
  const rightGroupW =
    rightSized.reduce((acc, it) => acc + it.w, 0) + Math.max(0, rightSized.length - 1) * gap;
  const badgeW = 24;
  const badgeH = 11;
  const badgeInTitleBand = cover.showVersionCode && rightLogos.length === 0;
  const badgeOnLeft = badgeInTitleBand && leftLogos.length === 0 && rightLogos.length > 0;

  let titleLeft = margin + (leftGroupW > 0 ? leftGroupW + 4 : 0);
  let titleRight = pageW - margin - (rightGroupW > 0 ? rightGroupW + 4 : 0);
  if (badgeInTitleBand) {
    if (badgeOnLeft) titleLeft += badgeW + 4;
    else titleRight -= badgeW + 4;
  }
  const titleWidth = Math.max(46, titleRight - titleLeft);
  if (titleRight - titleLeft < 46) {
    titleLeft = margin;
    titleRight = pageW - margin;
  }

  const titleStyle = typo.title;
  const titleText = cover.title.trim() || 'Examen de matemáticas';
  const titleH = drawCoverTextBlock(
    doc,
    titleText,
    titleStyle.font,
    titleStyle.sizePt,
    titleStyle.align,
    titleStyle.bold ? 'bold' : 'normal',
    false,
    coverTitleRgb,
    titleLeft,
    titleWidth,
    y,
    1.12,
    true
  );

  const maxLeftH = leftSized.reduce((acc, it) => Math.max(acc, it.h), 0);
  const maxRightH = rightSized.reduce((acc, it) => Math.max(acc, it.h), 0);
  const bandH = Math.max(titleH, maxLeftH, maxRightH, badgeInTitleBand ? badgeH : 0);

  // Draw left logos vertically centered with the title
  let lx = margin;
  leftSized.forEach(({ logo, w, h }) => {
    try {
      doc.addImage(
        logo.dataUrl,
        getImageFormat(logo.dataUrl),
        lx,
        y + (bandH - h) / 2,
        w,
        h,
        undefined,
        'FAST'
      );
    } catch {
      // Skip corrupt image gracefully
    }
    lx += w + gap;
  });

  // Draw right logos vertically centered with the title
  let rx = pageW - margin - rightGroupW;
  rightSized.forEach(({ logo, w, h }) => {
    try {
      doc.addImage(
        logo.dataUrl,
        getImageFormat(logo.dataUrl),
        rx,
        y + (bandH - h) / 2,
        w,
        h,
        undefined,
        'FAST'
      );
    } catch {
      // Skip corrupt image gracefully
    }
    rx += w + gap;
  });

  // Draw version badge vertically centered with the title when no right logos occupy that spot
  if (badgeInTitleBand) {
    const bx = badgeOnLeft ? margin : pageW - margin - badgeW;
    drawVersionBadgeAt(bx, y + (bandH - badgeH) / 2, badgeW, badgeH);
  }

  // Draw title vertically centered in the exact same band
  drawCoverTextBlock(
    doc,
    titleText,
    titleStyle.font,
    titleStyle.sizePt,
    titleStyle.align,
    titleStyle.bold ? 'bold' : 'normal',
    false,
    coverTitleRgb,
    titleLeft,
    titleWidth,
    y + (bandH - titleH) / 2,
    1.12
  );

  y += bandH + 3;

  if (cover.subtitle.trim()) {
    const subStyle = typo.subtitle;
    const subH = drawCoverTextBlock(
      doc,
      cover.subtitle.trim(),
      subStyle.font,
      subStyle.sizePt,
      subStyle.align,
      subStyle.bold ? 'bold' : 'normal',
      true,
      secondaryRgb,
      margin,
      innerW,
      y,
      1.2
    );
    y += subH + 2;
  }

  if (cover.institution.trim()) {
    const instStyle = typo.institution;
    const h = drawCoverTextBlock(
      doc,
      cover.institution.trim().toUpperCase(),
      instStyle.font,
      instStyle.sizePt,
      instStyle.align,
      instStyle.bold ? 'bold' : 'normal',
      false,
      secondaryRgb,
      margin,
      innerW,
      y,
      1.22
    );
    y += h + 2.5;
  }

  for (const item of afterInstExtras) {
    const h = drawCoverTextBlock(
      doc,
      item.text.trim(),
      item.style.font,
      item.style.sizePt,
      item.style.align,
      item.style.bold ? 'bold' : 'normal',
      false,
      secondaryRgb,
      margin,
      innerW,
      y,
      1.24
    );
    y += h + 2;
  }

  y += 8;

  // Exam metadata grid
  if (design.showCoverMetadata) {
    const metaItems: Array<[string, string]> = [];
    if (cover.author.trim()) metaItems.push(['Docente', cover.author.trim()]);
    if (cover.duration.trim()) metaItems.push(['Duración', cover.duration.trim()]);
    const totalPoints =
      coverMeta?.totalPoints ??
      exam.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0);
    const questionCount = coverMeta?.questionCount ?? exam.questions.length;
    metaItems.push([
      'Puntaje total',
      cover.totalScoreLabel.trim() || `${totalPoints} ${totalPoints === 1 ? 'pt' : 'pts'}`,
    ]);
    metaItems.push(['Reactivos', String(questionCount)]);

    const colW = innerW / 2;
    metaItems.forEach(([label, val], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const mx = margin + col * colW;
      const my = y + row * 14;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
      doc.text(label, mx, my);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      doc.text(val, mx, my + 5.2, { maxWidth: colW - 8 });
    });
    y += Math.ceil(metaItems.length / 2) * 14 + 12;
  }

  // Student fillable fields
  const activeFields = cover.studentFields.filter((f) => f.enabled);
  if (design.showCoverStudentBox && activeFields.length > 0 && y < pageH - 65) {
    doc.setDrawColor(dividerRgb[0], dividerRgb[1], dividerRgb[2]);
    doc.setLineWidth(0.3);
    const boxH = 12 + activeFields.length * 13;
    doc.rect(margin, y, innerW, boxH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text('DATOS DEL ESTUDIANTE', margin + 6, y + 7.5);
    activeFields.forEach((field, idx) => {
      const fy = y + 17 + idx * 13;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
      doc.text(`${field.label}:`, margin + 6, fy);
      doc.setDrawColor(161, 161, 170);
      doc.setLineWidth(0.25);
      doc.line(margin + 46, fy + 0.5, pageW - margin - 6, fy + 0.5);
    });
    y += boxH + 14;
  }

  // Instructions block
  if (design.showCoverInstructions && cover.instructions.trim() && y < pageH - 36) {
    const instrStyle = typo.instructions;
    const instrAnchorX =
      instrStyle.align === 'center'
        ? pageW / 2
        : instrStyle.align === 'right'
          ? pageW - margin
          : margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text('INSTRUCCIONES GENERALES', instrAnchorX, y, {
      align: instrStyle.align,
    });
    y += 4;
    drawCoverTextBlock(
      doc,
      cover.instructions.trim(),
      instrStyle.font,
      instrStyle.sizePt,
      instrStyle.align,
      instrStyle.bold ? 'bold' : 'normal',
      false,
      primaryRgb,
      margin,
      innerW,
      y,
      1.32
    );
  }

  // Optional footer extra texts stacked cleanly above the discreet footer row
  if (footerExtras.length > 0) {
    const heights = footerExtras.map((item) =>
      drawCoverTextBlock(
        doc,
        item.text.trim(),
        item.style.font,
        item.style.sizePt,
        item.style.align,
        item.style.bold ? 'bold' : 'normal',
        false,
        secondaryRgb,
        margin,
        innerW,
        0,
        1.24,
        true
      )
    );
    const totalH = heights.reduce((acc, h) => acc + h, 0) + Math.max(0, heights.length - 1) * 2;
    let fy = pageH - 22 - totalH;
    footerExtras.forEach((item, idx) => {
      drawCoverTextBlock(
        doc,
        item.text.trim(),
        item.style.font,
        item.style.sizePt,
        item.style.align,
        item.style.bold ? 'bold' : 'normal',
        false,
        secondaryRgb,
        margin,
        innerW,
        fy,
        1.24
      );
      fy += heights[idx] + 2;
    });
  }

  // Discreet 5-character exam ID code on the cover footer
  if (design.showPageFooter) {
    if (design.includeBubbleSheet) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
      doc.text('La hoja de respuestas (alveolos) se encuentra en la página 2.', margin, pageH - 16);
    }
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
    doc.text(
      design.showUniqueId ? `ID: ${version.uniqueCode} · Atenea` : 'Atenea',
      pageW - margin,
      pageH - 16,
      { align: 'right' }
    );
  }

  drawRightEdgeSeal(doc, exam, version, pageW, pageH);
}

function drawBubbleSheetPage(
  doc: jsPDF,
  exam: Exam,
  version: GeneratedExamVersion,
  pageW: number,
  pageH: number,
  filledKey = false,
  pageNumber = 2
) {
  const design = normalizePdfDesign(exam.pdfDesign);
  const accentRgb = hexToRgb(design.accentColor, [29, 53, 87]);
  const margin = BUBBLE_SHEET_CONTENT_MARGIN_MM;
  const innerW = pageW - margin * 2;
  const optionCount = exam.exportSettings.optionCount;
  const letters = OPTION_LETTERS.slice(0, optionCount);

  // OMR Corner alignment fiducials
  const fm = BUBBLE_SHEET_FIDUCIAL_MARGIN_MM;
  const fid = BUBBLE_SHEET_FIDUCIAL_SIZE_MM;
  doc.setFillColor(24, 24, 27);
  doc.rect(fm, fm, fid, fid, 'F');
  doc.rect(pageW - fm - fid, fm, fid, fid, 'F');
  doc.rect(fm, pageH - fm - fid, fid, fid, 'F');
  doc.rect(pageW - fm - fid, pageH - fm - fid, fid, fid, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(24, 24, 27);
  doc.text(filledKey ? 'Hoja de respuestas — CLAVE' : 'Hoja de respuestas', margin, 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  doc.text(exam.cover.title.trim() || 'Examen de matemáticas', margin, 32.5, {
    maxWidth: innerW - 36,
  });

  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.35);
  doc.rect(pageW - margin - 32, 18, 32, 17.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(113, 113, 122);
  doc.text(filledKey ? 'CLAVE CORRECTA' : 'VERSIÓN', pageW - margin - 16, 22, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(24, 24, 27);
  doc.text(version.versionCode, pageW - margin - 16, 28, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text(`ID: ${version.uniqueCode}`, pageW - margin - 16, 33.2, { align: 'center' });

  let y = 42;
  doc.setDrawColor(filledKey ? accentRgb[0] : 212, filledKey ? accentRgb[1] : 212, filledKey ? accentRgb[2] : 216);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, innerW, 20);
  if (filledKey) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text('CLAVE DE REFERENCIA PARA REVISIÓN AUTOMÁTICA', margin + 4, y + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text(
      `Versión ${version.versionCode}  ·  ID: ${version.uniqueCode}  ·  Los alveolos rellenados corresponden a las respuestas correctas.`,
      margin + 4,
      y + 14.5,
      { maxWidth: innerW - 8 }
    );
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    doc.text('Nombre:', margin + 4, y + 7.5);
    doc.line(margin + 20, y + 8, pageW - margin - 52, y + 8);
    doc.text('Matrícula:', pageW - margin - 48, y + 7.5);
    doc.line(pageW - margin - 32, y + 8, pageW - margin - 4, y + 8);
    doc.text('Grupo:', margin + 4, y + 15.5);
    doc.line(margin + 17, y + 16, margin + 56, y + 16);
    doc.text('Firma:', margin + 62, y + 15.5);
    doc.line(margin + 74, y + 16, pageW - margin - 4, y + 16);
  }
  y += 28;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(24, 24, 27);
  doc.text('Cómo rellenar los alveolos:', margin, y);

  const sampleY = y - 1;
  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.3);
  doc.setFillColor(24, 24, 27);
  doc.circle(margin + 46, sampleY, 2.3, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Correcto', margin + 50.5, y);

  doc.circle(margin + 70, sampleY, 2.3, 'S');
  doc.line(margin + 68.5, sampleY - 1.5, margin + 71.5, sampleY + 1.5);
  doc.line(margin + 71.5, sampleY - 1.5, margin + 68.5, sampleY + 1.5);
  doc.text('Incorrecto', margin + 74.5, y);

  doc.circle(margin + 96, sampleY, 2.3, 'S');
  doc.setFillColor(161, 161, 170);
  doc.circle(margin + 96, sampleY, 0.9, 'F');
  doc.text('Incompleto', margin + 100.5, y);

  y += 7;
  let instructionLineCount = 0;
  if (exam.cover.answerSheetInstructions.trim()) {
    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(82, 82, 91);
    const instrLines = doc.splitTextToSize(exam.cover.answerSheetInstructions.trim(), innerW);
    instructionLineCount = instrLines.length;
    doc.text(instrLines, margin, y);
  }
  const gridRuleY = computeBubbleSheetGridHeaderYMm(instructionLineCount) - 9;

  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.35);
  doc.line(margin, gridRuleY, pageW - margin, gridRuleY);
  y = gridRuleY + 9;

  const totalQ = version.questions.length;
  const headerH = BUBBLE_SHEET_HEADER_H_MM;
  const availH = Math.max(40, pageH - y - 24 - headerH);
  const layout = computeBubbleSheetLayout(totalQ, optionCount, innerW, availH);

  for (let c = 0; c < layout.cols; c += 1) {
    const startIdx = c * layout.rowsPerCol;
    if (startIdx >= totalQ && c > 0) continue;
    const cx = margin + c * (layout.colW + layout.colGapMm);
    doc.setFillColor(244, 244, 245);
    doc.rect(cx, y - 4, layout.colW, headerH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.min(7.5, Math.max(5.5, layout.numFontPt * 0.85)));
    doc.setTextColor(82, 82, 91);
    doc.text('#', cx + 2.5, y + 0.5);
    letters.forEach((letter, li) => {
      const bx = cx + layout.numOffset + li * layout.spacing;
      doc.text(letter, bx, y + 0.5, { align: 'center' });
    });
  }
  y += headerH + layout.rowH * 0.52 - 3.2;

  for (let i = 0; i < totalQ; i += 1) {
    const c = Math.floor(i / layout.rowsPerCol);
    const r = i % layout.rowsPerCol;
    const cx = margin + c * (layout.colW + layout.colGapMm);
    const ry = y + r * layout.rowH;

    if (r % 2 === 1) {
      doc.setFillColor(250, 250, 250);
      doc.rect(cx, ry - layout.rowH * 0.5, layout.colW, layout.rowH, 'F');
    }

    doc.setFont('courier', 'bold');
    doc.setFontSize(layout.numFontPt);
    doc.setTextColor(24, 24, 27);
    doc.text(String(i + 1).padStart(2, '0'), cx + 2.2, ry + layout.numFontPt * 0.12);

    const qItem = version.questions[i];
    if (qItem?.evaluationStatus === 'open') {
      const startX = cx + layout.numOffset - layout.bubbleR;
      const endX = cx + layout.numOffset + (optionCount - 1) * layout.spacing + layout.bubbleR;
      const midX = (startX + endX) / 2;
      doc.setFont('times', 'italic');
      doc.setFontSize(Math.min(8.5, Math.max(5.5, layout.numFontPt * 0.9)));
      doc.setTextColor(113, 113, 122);
      doc.text('Abierta', midX, ry + layout.numFontPt * 0.1, { align: 'center' });
    } else {
      letters.forEach((letter, li) => {
        const bx = cx + layout.numOffset + li * layout.spacing;
        const isCorrectFilled = filledKey && qItem?.correctLetter === letter;
        if (isCorrectFilled) {
          doc.setFillColor(24, 24, 27);
          doc.setDrawColor(24, 24, 27);
          doc.setLineWidth(Math.min(0.3, Math.max(0.18, layout.bubbleR * 0.11)));
          doc.circle(bx, ry, layout.bubbleR, 'FD');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(layout.letterFontPt);
          doc.setTextColor(255, 255, 255);
          doc.text(letter, bx, ry + layout.letterFontPt * 0.125, { align: 'center' });
        } else {
          doc.setDrawColor(63, 63, 70);
          doc.setLineWidth(Math.min(0.3, Math.max(0.18, layout.bubbleR * 0.11)));
          doc.circle(bx, ry, layout.bubbleR, 'S');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(layout.letterFontPt);
          doc.setTextColor(161, 161, 170);
          doc.text(letter, bx, ry + layout.letterFontPt * 0.125, { align: 'center' });
        }
      });
    }
  }

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    filledKey
      ? `ID: ${version.uniqueCode} · Versión ${version.versionCode} · Clave de referencia`
      : `ID: ${version.uniqueCode} · Versión ${version.versionCode} · Hoja de respuestas`,
    margin,
    pageH - 12
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(161, 161, 170);
  doc.text(filledKey ? 'Clave' : `Página ${pageNumber}`, pageW - margin, pageH - 12, { align: 'right' });
}

function drawQuestionsPages(
  doc: jsPDF,
  exam: Exam,
  version: GeneratedExamVersion,
  pageW: number,
  pageH: number,
  startPageNum = 3,
  needsInitialAddPage = true
) {
  const design = normalizePdfDesign(exam.pdfDesign);
  const primaryRgb = hexToRgb(design.primaryTextColor, [24, 24, 27]);
  const secondaryRgb = hexToRgb(design.secondaryTextColor, [82, 82, 91]);
  const accentRgb = hexToRgb(design.accentColor, [29, 53, 87]);
  const mathRgb = hexToRgb(design.mathColor, primaryRgb);
  const dividerRgb = hexToRgb(design.dividerColor, [228, 228, 231]);

  const mathStyle: PdfMathStyle = {
    font: mathFontToPdfFamily(design.mathFont),
    colorRgb: mathRgb,
  };

  const margin = design.marginMm;
  const innerW = pageW - margin * 2;
  const topStartY = design.showPageHeader ? 26 : Math.max(16, design.marginMm);
  const maxY = pageH - (design.showPageFooter ? 22 : Math.max(14, design.marginMm));
  let localPage = startPageNum;
  let y = topStartY;

  const drawPageChrome = (pageNum: number) => {
    if (design.showPageHeader) {
      drawInlineBaselineText(
        doc,
        exam.cover.title.trim() || 'Examen',
        design.chromeFont,
        design.chromeSizePt,
        'left',
        'normal',
        false,
        secondaryRgb,
        margin,
        Math.max(40, innerW - 35),
        13,
        1.2
      );
      drawInlineBaselineText(
        doc,
        `Versión ${version.versionCode}`,
        design.chromeFont,
        design.chromeSizePt,
        'right',
        'normal',
        false,
        secondaryRgb,
        pageW - margin - 34,
        34,
        13,
        1.2
      );
      doc.setDrawColor(dividerRgb[0], dividerRgb[1], dividerRgb[2]);
      doc.setLineWidth(0.25);
      doc.line(margin, 16, pageW - margin, 16);
    }

    if (design.showPageFooter) {
      const footerLeft = design.showUniqueId
        ? `Atenea · Versión ${version.versionCode} · ID: ${version.uniqueCode}`
        : `Atenea · Versión ${version.versionCode}`;
      drawInlineBaselineText(
        doc,
        footerLeft,
        design.chromeFont,
        Math.max(6.5, design.chromeSizePt - 0.5),
        'left',
        'normal',
        false,
        secondaryRgb,
        margin,
        Math.max(50, innerW - 30),
        pageH - 11,
        1.2
      );
      drawInlineBaselineText(
        doc,
        `Página ${pageNum}`,
        design.chromeFont,
        design.chromeSizePt,
        'right',
        'normal',
        false,
        secondaryRgb,
        pageW - margin - 30,
        30,
        pageH - 11,
        1.2
      );
    }
  };

  const drawStopPage = (pageNum: number, message: string) => {
    doc.addPage();
    drawPageChrome(pageNum);

    const boxW = innerW - 12;
    const boxH = 74;
    const boxX = margin + 6;
    const boxY = pageH / 2 - boxH / 2;

    doc.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.setLineWidth(0.5);
    doc.rect(boxX, boxY, boxW, boxH);

    drawInlineBaselineText(
      doc,
      'DETÉNGASE',
      design.headingFont,
      32,
      'center',
      'bold',
      false,
      primaryRgb,
      boxX,
      boxW,
      boxY + 29,
      1.1
    );

    doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.setLineWidth(0.5);
    doc.line(pageW / 2 - 20, boxY + 38, pageW / 2 + 20, boxY + 38);

    drawInlineBaselineText(
      doc,
      message,
      design.bodyFont,
      13,
      'center',
      'normal',
      false,
      secondaryRgb,
      boxX + 11,
      boxW - 22,
      boxY + 50,
      1.3
    );

    drawInlineBaselineText(
      doc,
      'Fin de la sección',
      design.chromeFont,
      design.chromeSizePt,
      'center',
      'normal',
      false,
      secondaryRgb,
      margin,
      innerW,
      pageH - 22,
      1.2
    );
  };

  if (needsInitialAddPage) {
    doc.addPage();
  }
  drawPageChrome(localPage);

  const stmtLineH = Math.max(4.4, design.statementSizePt * PT_TO_MM * 1.35);
  const optRowH = Math.max(5.5, design.optionsSizePt * PT_TO_MM * 1.75);
  const optCols = design.optionsColumns;

  version.questions.forEach((q, qIdx) => {
    const mathPt = design.mathSizePt;
    const hasSectionTitle = design.showSectionHeaders && Boolean(q.sectionTitle?.trim());
    const stmtText = q.statement.trim();
    const stmtMeasureH = stmtText
      ? drawCoverTextBlock(
          doc,
          stmtText,
          design.bodyFont,
          design.statementSizePt,
          'left',
          'normal',
          false,
          primaryRgb,
          margin + 8,
          innerW - 14,
          0,
          1.35,
          true
        )
      : 0;
    const mathBox =
      q.resolvedExpression.length > 0
        ? measureMathList(doc, q.resolvedExpression, mathPt, mathStyle)
        : null;
    const isOpen = q.evaluationStatus === 'open';
    const optionsRows =
      exam.exportSettings.showOptionsOnExam && !isOpen
        ? optCols === 1
          ? q.options.length
          : Math.ceil(q.options.length / 2)
        : 0;
    const figureH = getFigureBlockHeightMm(q.figure);
    const graphH = getGraphBlockHeightMm(q.graph);
    const hasSideBySideGraph = Boolean(q.graph && mathBox && q.resolvedExpression.length > 0);
    const hasBodyVisual = Boolean(
      (mathBox && q.resolvedExpression.length > 0) || q.figure || q.graph
    );
    const exprH = mathBox ? mathBox.ascent + mathBox.descent + 11.5 : 0;
    const bodyVisualH = hasSideBySideGraph
      ? figureH + Math.max(exprH, graphH)
      : exprH + figureH + graphH;
    const preOptionsGap =
      !isOpen && exam.exportSettings.showOptionsOnExam && hasBodyVisual ? design.optionsGapMm : 0;
    const effectiveWorkLines = design.showWorkSpaceLines ? q.workSpaceLines : 0;
    const estimatedHeight =
      (hasSectionTitle ? 14 : 0) +
      10 +
      Math.max(stmtLineH, stmtMeasureH) +
      bodyVisualH +
      preOptionsGap +
      (isOpen ? 7 : optionsRows * optRowH) +
      effectiveWorkLines * 6.5 +
      design.questionGapMm;

    if (y + estimatedHeight > maxY && y > topStartY + 6) {
      doc.addPage();
      localPage += 1;
      y = topStartY;
      drawPageChrome(localPage);
    }

    if (hasSectionTitle) {
      const secH = drawInlineBaselineText(
        doc,
        q.sectionTitle!.trim().toUpperCase(),
        design.headingFont,
        design.sectionTitleSizePt,
        'left',
        'bold',
        false,
        accentRgb,
        margin,
        innerW,
        y,
        1.2
      );
      y += Math.max(2.5, secH * 0.55);
      doc.setDrawColor(dividerRgb[0], dividerRgb[1], dividerRgb[2]);
      doc.setLineWidth(0.35);
      doc.line(margin, y, pageW - margin, y);
      y += 8;
    }

    drawInlineBaselineText(
      doc,
      `${q.number}.`,
      design.headingFont,
      design.statementSizePt,
      'left',
      'bold',
      false,
      primaryRgb,
      margin,
      10,
      y,
      1.2
    );

    if (design.showQuestionPoints) {
      const ptLabel = q.points === 1 ? '1 punto' : `${q.points} puntos`;
      drawInlineBaselineText(
        doc,
        ptLabel,
        design.chromeFont,
        Math.max(7.5, design.statementSizePt - 2.5),
        'right',
        'normal',
        false,
        secondaryRgb,
        pageW - margin - 26,
        26,
        y,
        1.2
      );
    }

    if (stmtText) {
      const usedStmtH = drawInlineBaselineText(
        doc,
        stmtText,
        design.bodyFont,
        design.statementSizePt,
        'left',
        'normal',
        false,
        primaryRgb,
        margin + 8,
        innerW - (design.showQuestionPoints ? 26 : 10),
        y,
        1.35
      );
      y += Math.max(stmtLineH, usedStmtH) + 3;
    } else {
      y += 2;
    }

    if (hasSideBySideGraph && q.graph && mathBox) {
      if (q.figure) {
        const usedFigH = drawQuestionFigurePdf(doc, q.figure, margin + 8, innerW - 8, y);
        y += usedFigH;
      }
      const layout = computeGraphWithOperationLayoutMm(
        q.graph,
        margin + 8,
        innerW - 8,
        mathBox.width
      );
      const graphBox = drawQuestionGraphAtPdf(doc, q.graph, layout.graphX, y + 1, layout.graphW);
      const scaledPt =
        mathBox.width > layout.exprMaxW
          ? mathPt * (layout.exprMaxW / mathBox.width)
          : mathPt;
      const fitted = measureMathList(doc, q.resolvedExpression, scaledPt, mathStyle);
      const exprTotalH = fitted.ascent + fitted.descent;
      const plotCenterY = y + 1 + graphBox.heightMm / 2;
      const baselineY = plotCenterY - exprTotalH / 2 + fitted.ascent;
      drawMathList(doc, q.resolvedExpression, layout.exprX, baselineY, scaledPt, mathStyle);
      y += Math.max(graphBox.totalHeightMm + 3, exprTotalH + 7);
    } else {
      if (mathBox && q.resolvedExpression.length > 0) {
        const scaledPt =
          mathBox.width > innerW - 16 ? mathPt * ((innerW - 16) / mathBox.width) : mathPt;
        const fitted = measureMathList(doc, q.resolvedExpression, scaledPt, mathStyle);
        const baselineY = y + fitted.ascent + 3.5;
        drawMathList(doc, q.resolvedExpression, margin + 10, baselineY, scaledPt, mathStyle);
        y = baselineY + fitted.descent + 7;
      } else {
        y += 3;
      }

      if (q.figure) {
        const usedFigH = drawQuestionFigurePdf(doc, q.figure, margin + 8, innerW - 8, y);
        y += usedFigH;
      }

      if (q.graph) {
        const usedGraphH = drawQuestionGraphPdf(doc, q.graph, margin + 8, innerW - 8, y);
        y += usedGraphH;
      }
    }

    if (isOpen) {
      drawInlineBaselineText(
        doc,
        'Respuesta abierta',
        design.bodyFont,
        Math.max(8, design.optionsSizePt - 1),
        'left',
        'normal',
        true,
        secondaryRgb,
        margin + 10,
        innerW - 12,
        y,
        1.25
      );
      y += 6;
    } else if (exam.exportSettings.showOptionsOnExam) {
      if (hasBodyVisual) {
        y += design.optionsGapMm;
      }
      const optColW = optCols === 1 ? innerW - 10 : (innerW - 10) / 2;
      q.options.forEach((opt, idx) => {
        const col = optCols === 1 ? 0 : idx % 2;
        const row = optCols === 1 ? idx : Math.floor(idx / 2);
        const ox = margin + 10 + col * optColW;
        const oy = y + row * optRowH;
        drawInlineBaselineText(
          doc,
          `${opt.letter})`,
          design.headingFont,
          Math.max(7.5, design.optionsSizePt - 1),
          'left',
          'bold',
          false,
          accentRgb,
          ox,
          7,
          oy,
          1.2
        );
        const optText = sanitizePdfText(opt.label);
        drawInlineBaselineText(
          doc,
          optText,
          design.bodyFont,
          design.optionsSizePt,
          'left',
          'normal',
          false,
          primaryRgb,
          ox + 6.5,
          Math.max(20, optColW - 10),
          oy,
          1.25
        );
      });
      y += optionsRows * optRowH + 3;
    }

    if (effectiveWorkLines > 0) {
      doc.setDrawColor(dividerRgb[0], dividerRgb[1], dividerRgb[2]);
      doc.setLineWidth(0.22);
      for (let ln = 0; ln < effectiveWorkLines; ln += 1) {
        y += 6.5;
        doc.line(margin + 8, y, pageW - margin, y);
      }
      y += 5;
    }

    if (design.showQuestionDivider) {
      doc.setDrawColor(dividerRgb[0], dividerRgb[1], dividerRgb[2]);
      doc.setLineWidth(0.25);
      doc.line(margin, y, pageW - margin, y);
    }
    y += design.questionGapMm;

    if (q.stopAfter) {
      localPage += 1;
      drawStopPage(localPage, q.stopMessage?.trim() || DEFAULT_STOP_MESSAGE);
      if (qIdx < version.questions.length - 1) {
        doc.addPage();
        localPage += 1;
        y = topStartY;
        drawPageChrome(localPage);
      }
    }
  });
}

function buildSingleExamDoc(
  exam: Exam,
  version: GeneratedExamVersion,
  logoDims: Record<string, LoadedLogoDims>
): jsPDF {
  const format = exam.exportSettings.paperSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const design = normalizePdfDesign(exam.pdfDesign);
  const structure = getPdfPageStructure(design);

  let hasFirstPage = false;

  if (design.includeCover) {
    drawCoverPage(doc, exam, version, pageW, pageH, logoDims);
    hasFirstPage = true;
  }

  if (design.includeBubbleSheet && structure.bubbleSheetPageNumber !== null) {
    if (hasFirstPage) doc.addPage();
    drawBubbleSheetPage(doc, exam, version, pageW, pageH, false, structure.bubbleSheetPageNumber);
    hasFirstPage = true;
  }

  drawQuestionsPages(
    doc,
    exam,
    version,
    pageW,
    pageH,
    structure.questionsStartPageNumber,
    hasFirstPage
  );
  return doc;
}

/**
 * Measures the exact number of wrapped lines for the answer-sheet instructions
 * using the same jsPDF font & width rules as `drawBubbleSheetPage`, ensuring
 * millimeter-exact bubble coordinates for offline OMR reading.
 */
export function measureBubbleSheetInstructionLines(
  answerSheetInstructions: string,
  paperSize: 'letter' | 'a4'
): number {
  const trimmed = answerSheetInstructions.trim();
  if (!trimmed) return 0;
  const format = paperSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const innerW = pageW - BUBBLE_SHEET_CONTENT_MARGIN_MM * 2;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  const lines = doc.splitTextToSize(trimmed, innerW);
  return lines.length;
}

/**
 * Generates raw PDF bytes for a single student exam version (Cover + Bubble Sheet + Questions).
 * Used directly by both the real-PDF preview and the final PDF export for 100% parity.
 */
export async function buildSingleExamPdfBytes(
  exam: Exam,
  version: GeneratedExamVersion
): Promise<Uint8Array> {
  await ensureCoverFontsReady();
  const logoDims = await measureLogoDimensions(exam.cover.logos ?? []);
  const doc = buildSingleExamDoc(exam, version, logoDims);
  return new Uint8Array(doc.output('arraybuffer'));
}

/**
 * Generates raw PDF bytes for strictly Page 1 (Cover) using the exact same `drawCoverPage`
 * pipeline as exported exams, so CoverEditor's live preview matches the final PDF exactly.
 */
export async function buildCoverPreviewPdfBytes(
  cover: Exam['cover'],
  previewCode: string,
  questionCount: number,
  totalPoints: number,
  paperSize: 'letter' | 'a4' = 'letter',
  pdfDesign?: Partial<PdfDesignConfig>
): Promise<Uint8Array> {
  await ensureCoverFontsReady();
  const logoDims = await measureLogoDimensions(cover.logos ?? []);
  const format = paperSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const virtualExam: Exam = {
    id: 'cover_preview',
    createdAt: '',
    updatedAt: '',
    cover,
    questions: [],
    exportSettings: {
      versionCount: 1,
      examsPerFolder: 1,
      optionCount: 4,
      paperSize,
      seed: 'PREVW',
      showOptionsOnExam: true,
    },
    pdfDesign: normalizePdfDesign(pdfDesign),
  };
  const virtualVersion: GeneratedExamVersion = {
    versionIndex: 0,
    versionCode: 'V-01',
    uniqueCode: previewCode || 'A7K3M',
    seed: 'PREVW',
    questions: [],
  };
  drawCoverPage(doc, virtualExam, virtualVersion, pageW, pageH, logoDims, {
    questionCount,
    totalPoints,
  });
  return new Uint8Array(doc.output('arraybuffer'));
}

/**
 * Exports STRICTLY ONE student exam inside a single PDF:
 * Page 1 = Cover Page
 * Page 2 = Bubble Answer Sheet (Alveolos)
 * Pages 3+ = Randomized Questions for this single version
 * NEVER includes other versions or the teacher answer key.
 */
export async function exportSingleStudentExamPdf(
  exam: Exam,
  version: GeneratedExamVersion
): Promise<string> {
  await ensureCoverFontsReady();
  const logoDims = await measureLogoDimensions(exam.cover.logos ?? []);
  const doc = buildSingleExamDoc(exam, version, logoDims);
  const filename = `${safeFileSlug(exam.cover.title)}-${version.versionCode}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Builds the raw bytes of the standalone filled answer key bubble sheet (1 page)
 * for one exact exam version. Uses the identical fiducial & bubble geometry as Page 2
 * so Atenea's offline OMR reader can use it as the ground-truth reference key.
 */
export function buildFilledAnswerKeySheetPdfBytes(
  exam: Exam,
  version: GeneratedExamVersion
): Uint8Array {
  const format = exam.exportSettings.paperSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  drawBubbleSheetPage(doc, exam, version, pageW, pageH, true);
  return new Uint8Array(doc.output('arraybuffer'));
}

/**
 * Downloads the standalone filled answer key bubble sheet PDF for a single exam version.
 */
export function exportFilledAnswerKeySheetPdf(
  exam: Exam,
  version: GeneratedExamVersion
): string {
  const format = exam.exportSettings.paperSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  drawBubbleSheetPage(doc, exam, version, pageW, pageH, true);
  const filename = `${safeFileSlug(exam.cover.title)}-${version.versionCode}-HOJA-CLAVE.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Exports a ZIP folder containing SEPARATE single-exam PDF files (one unique exam per PDF).
 * Never bundles multiple exams into one PDF, and never includes the teacher answer key.
 */
export async function exportStudentExamsFolderZip(
  exam: Exam,
  versions: GeneratedExamVersion[],
  folderNumber?: number
): Promise<string> {
  await ensureCoverFontsReady();
  const logoDims = await measureLogoDimensions(exam.cover.logos ?? []);
  const slug = safeFileSlug(exam.cover.title);
  const folderName = folderNumber
    ? `${slug}-carpeta-${String(folderNumber).padStart(2, '0')}`
    : `${slug}-examenes-${versions.length}v`;

  const zip = new JSZip();
  const folder = zip.folder(folderName);

  for (const version of versions) {
    const doc = buildSingleExamDoc(exam, version, logoDims);
    const pdfArrayBuffer = doc.output('arraybuffer');
    const fileName = `${slug}-${version.versionCode}.pdf`;
    (folder ?? zip).file(fileName, pdfArrayBuffer);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const zipFilename = `${folderName}.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return zipFilename;
}

/**
 * Exports the SEPARATE Teacher Answer Key PDF matching the exact same seed & versions.
 */
export function exportTeacherKeyPdf(exam: Exam, versions: GeneratedExamVersion[]): string {
  const format = exam.exportSettings.paperSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 16;
  const innerW = pageW - margin * 2;

  const drawKeyFooter = (pageNum: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(161, 161, 170);
    doc.text('Uso exclusivo del docente · Atenea', margin, pageH - 10);
    doc.text(`Página ${pageNum}`, pageW - margin, pageH - 10, { align: 'right' });
  };

  let pageNum = 1;
  drawKeyFooter(pageNum);

  doc.setFillColor(29, 53, 87);
  doc.rect(margin, 14, innerW, 18, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('CLAVE DE RESPUESTAS — USO EXCLUSIVO DEL DOCENTE', margin + 6, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `${exam.cover.title.trim() || 'Examen'}  ·  Semilla: ${exam.exportSettings.seed}  ·  ${versions.length} ${versions.length === 1 ? 'versión' : 'versiones'}`,
    margin + 6,
    28
  );

  let y = 42;
  const chunkSize = 10;
  const totalQ = exam.questions.length;

  for (let start = 0; start < versions.length; start += chunkSize) {
    const slice = versions.slice(start, start + chunkSize);
    const neededH = 14 + totalQ * 6.5 + 8;
    if (y + neededH > pageH - 22 && y > 50) {
      doc.addPage();
      pageNum += 1;
      y = 22;
      drawKeyFooter(pageNum);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      `Matriz de corrección rápida (${slice[0].versionCode} a ${slice[slice.length - 1].versionCode})`,
      margin,
      y
    );
    y += 5;

    const qColW = 14;
    const vColW = Math.min(18, (innerW - qColW) / slice.length);

    doc.setFillColor(244, 244, 245);
    doc.rect(margin, y, qColW + vColW * slice.length, 10.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text('Reactivo', margin + 2, y + 6.2);
    slice.forEach((v, idx) => {
      const colCenter = margin + qColW + idx * vColW + vColW / 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(24, 24, 27);
      doc.text(v.versionCode, colCenter, y + 4.3, { align: 'center' });
      doc.setFont('courier', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(113, 113, 122);
      doc.text(v.uniqueCode, colCenter, y + 8.4, { align: 'center' });
    });
    y += 10.5;

    for (let qi = 0; qi < totalQ; qi += 1) {
      if (y > pageH - 20) {
        doc.addPage();
        pageNum += 1;
        y = 22;
        drawKeyFooter(pageNum);
      }
      if (qi % 2 === 1) {
        doc.setFillColor(250, 250, 250);
        doc.rect(margin, y, qColW + vColW * slice.length, 6.2, 'F');
      }
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(24, 24, 27);
      doc.text(String(qi + 1).padStart(2, '0'), margin + 4, y + 4.4);
      slice.forEach((v, idx) => {
        const q = v.questions[qi];
        const cellX = margin + qColW + idx * vColW + vColW / 2;
        if (q?.evaluationStatus === 'open') {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(113, 113, 122);
          doc.text('Ab.', cellX, y + 4.4, { align: 'center' });
        } else {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(29, 53, 87);
          doc.text(q?.correctLetter ?? '—', cellX, y + 4.4, { align: 'center' });
        }
      });
      y += 6.2;
    }
    y += 10;
  }

  versions.forEach((v) => {
    doc.addPage();
    pageNum += 1;
    drawKeyFooter(pageNum);
    let vy = 22;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(24, 24, 27);
    doc.text(`Detalle — Versión ${v.versionCode}`, margin, vy);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(113, 113, 122);
    doc.text(`ID: ${v.uniqueCode}  ·  Semilla: ${v.seed}`, pageW - margin, vy, { align: 'right' });
    vy += 4;
    doc.setDrawColor(24, 24, 27);
    doc.setLineWidth(0.35);
    doc.line(margin, vy, pageW - margin, vy);
    vy += 8;

    v.questions.forEach((q) => {
      if (vy > pageH - 28) {
        doc.addPage();
        pageNum += 1;
        vy = 22;
        drawKeyFooter(pageNum);
      }

      if (q.evaluationStatus === 'open') {
        doc.setDrawColor(113, 113, 122);
        doc.setLineWidth(0.35);
        doc.circle(margin + 14, vy - 1, 3.2, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(82, 82, 91);
        doc.text('AB', margin + 14, vy + 0.1, { align: 'center' });
      } else {
        doc.setFillColor(29, 53, 87);
        doc.circle(margin + 14, vy - 1, 3.2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        doc.text(q.correctLetter ?? '—', margin + 14, vy + 0.1, { align: 'center' });
      }

      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(24, 24, 27);
      doc.text(`${String(q.number).padStart(2, '0')}.`, margin, vy + 0.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);
      if (q.evaluationStatus === 'open') {
        doc.text('Pregunta abierta (revisión manual)', margin + 22, vy + 0.2, {
          maxWidth: innerW - 26,
        });
      } else {
        const ansText = sanitizePdfText(q.correctLabel);
        doc.text(`Respuesta: ${ansText}`, margin + 22, vy + 0.2, { maxWidth: innerW - 26 });
      }

      const metaLine: string[] = [];
      const plainExpr = sanitizePdfText(astToPlainText(q.resolvedExpression));
      if (plainExpr) metaLine.push(plainExpr);
      if (q.evaluationStatus === 'manual') metaLine.push('(opción manual)');
      if (q.evaluationStatus === 'uncomputed') metaLine.push('(sin evaluación automática)');
      if (q.teacherNote.trim()) metaLine.push(`Nota: ${sanitizePdfText(q.teacherNote.trim())}`);

      if (metaLine.length > 0) {
        vy += 5;
        doc.setFont('times', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(82, 82, 91);
        const lines = doc.splitTextToSize(metaLine.join('  ·  '), innerW - 22);
        doc.text(lines, margin + 22, vy);
        vy += lines.length * 4;
      }

      vy += 5;
      doc.setDrawColor(240, 240, 242);
      doc.setLineWidth(0.2);
      doc.line(margin, vy - 1.5, pageW - margin, vy - 1.5);
      vy += 3;
    });
  });

  const filename = `${safeFileSlug(exam.cover.title)}-CLAVE-DOCENTE-${versions.length}v.pdf`;
  doc.save(filename);
  return filename;
}
