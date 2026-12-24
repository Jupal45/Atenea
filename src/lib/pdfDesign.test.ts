import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDiscreetSealGeometry,
  createDefaultBubbleSheetDesign,
  createDefaultPdfDesign,
  deriveSealColorFromCode,
  getPdfPageStructure,
  hexToRgb,
  mathFontToPdfFamily,
  normalizeBubbleSheetDesign,
  normalizeHexColor,
  normalizePdfDesign,
  PDF_COLOR_PRESETS,
  resolveSealColorHex,
  SEAL_CODE_PALETTE,
} from './pdfDesign';

test('createDefaultPdfDesign preserves Atenea default print styling', () => {
  const d = createDefaultPdfDesign();
  assert.equal(d.includeCover, true);
  assert.equal(d.includeBubbleSheet, true);
  assert.equal(d.showRightEdgeSeal, false);
  assert.equal(d.sealColorMode, 'auto');
  assert.equal(d.sealCustomColor, '#1D3557');
  assert.equal(d.primaryTextColor, '#18181B');
  assert.equal(d.accentColor, '#1D3557');
  assert.equal(d.headingFont, 'sans');
  assert.equal(d.bodyFont, 'serif');
  assert.equal(d.mathFont, 'serif');
  assert.equal(d.statementSizePt, 11);
  assert.equal(d.mathSizePt, 12);
  assert.equal(d.marginMm, 20);
  assert.equal(d.optionsColumns, 2);
});

test('normalizeHexColor and hexToRgb handle shorthand, invalid inputs, and valid hex colors', () => {
  assert.equal(normalizeHexColor('#abc', '#18181B'), '#AABBCC');
  assert.equal(normalizeHexColor(' #1d3557 ', '#18181B'), '#1D3557');
  assert.equal(normalizeHexColor('not-a-hex', '#18181B'), '#18181B');
  assert.deepEqual(hexToRgb('#1D3557'), [29, 53, 87]);
  assert.deepEqual(hexToRgb('#fff'), [255, 255, 255]);
  assert.deepEqual(hexToRgb('bad', [10, 20, 30]), [10, 20, 30]);
});

test('normalizePdfDesign clamps font sizes, margins, and validates fonts safely including rockwell', () => {
  const normalized = normalizePdfDesign({
    bodyFont: 'rockwell',
    headingFont: 'unknown-font' as never,
    chromeFont: 'serifa',
    mathFont: 'mono',
    statementSizePt: 40,
    mathSizePt: 4,
    marginMm: 99,
    optionsColumns: 1,
    showQuestionPoints: false,
    showRightEdgeSeal: true,
    sealColorMode: 'exam',
    sealCustomColor: '#7f1d1d',
    primaryTextColor: '#7f1d1d',
  });

  assert.equal(normalized.bodyFont, 'rockwell');
  assert.equal(normalized.headingFont, 'sans');
  assert.equal(normalized.chromeFont, 'serifa');
  assert.equal(normalized.mathFont, 'mono');
  assert.equal(normalized.statementSizePt, 15);
  assert.equal(normalized.mathSizePt, 9);
  assert.equal(normalized.marginMm, 30);
  assert.equal(normalized.optionsColumns, 1);
  assert.equal(normalized.showQuestionPoints, false);
  assert.equal(normalized.showRightEdgeSeal, true);
  assert.equal(normalized.sealColorMode, 'exam');
  assert.equal(normalized.sealCustomColor, '#7F1D1D');
  assert.equal(normalized.primaryTextColor, '#7F1D1D');
});

test('deriveSealColorFromCode and resolveSealColorHex vary deterministically by exam code or user choice', () => {
  const c1 = deriveSealColorFromCode('A7K3M');
  const c1Repeat = deriveSealColorFromCode('a7k3m');
  assert.equal(c1, c1Repeat);
  assert.ok(SEAL_CODE_PALETTE.includes(c1));

  const seen = new Set(
    ['A7K3M', 'B9P2Q', 'C4W8N', 'D5R6T', 'E2X9Z', 'F3C5M', 'G8H4J', 'K2M7P'].map((code) =>
      deriveSealColorFromCode(code)
    )
  );
  assert.ok(seen.size >= 4);

  assert.equal(
    resolveSealColorHex(
      { sealColorMode: 'auto', accentColor: '#14532D', sealCustomColor: '#9F1239' },
      'A7K3M'
    ),
    c1
  );
  assert.equal(
    resolveSealColorHex(
      { sealColorMode: 'exam', accentColor: '#14532D', sealCustomColor: '#9F1239' },
      'A7K3M'
    ),
    '#14532D'
  );
  assert.equal(
    resolveSealColorHex(
      { sealColorMode: 'custom', accentColor: '#14532D', sealCustomColor: '#9f1239' },
      'A7K3M'
    ),
    '#9F1239'
  );
});

test('getPdfPageStructure computes cover, bubble sheet, and question start page numbers dynamically', () => {
  assert.deepEqual(getPdfPageStructure({ includeCover: true, includeBubbleSheet: true }), {
    coverPageNumber: 1,
    bubbleSheetPageNumber: 2,
    questionsStartPageNumber: 3,
  });
  assert.deepEqual(getPdfPageStructure({ includeCover: false, includeBubbleSheet: true }), {
    coverPageNumber: null,
    bubbleSheetPageNumber: 1,
    questionsStartPageNumber: 2,
  });
  assert.deepEqual(getPdfPageStructure({ includeCover: true, includeBubbleSheet: false }), {
    coverPageNumber: 1,
    bubbleSheetPageNumber: null,
    questionsStartPageNumber: 2,
  });
  assert.deepEqual(getPdfPageStructure({ includeCover: false, includeBubbleSheet: false }), {
    coverPageNumber: null,
    bubbleSheetPageNumber: null,
    questionsStartPageNumber: 1,
  });
});

test('PDF_COLOR_PRESETS and mathFontToPdfFamily map valid values', () => {
  assert.ok(PDF_COLOR_PRESETS.length >= 4);
  for (const preset of PDF_COLOR_PRESETS) {
    assert.ok(/^#[0-9A-F]{6}$/.test(preset.colors.primaryTextColor));
    assert.ok(/^#[0-9A-F]{6}$/.test(preset.colors.accentColor));
  }
  assert.equal(mathFontToPdfFamily('serif'), 'times');
  assert.equal(mathFontToPdfFamily('sans'), 'helvetica');
  assert.equal(mathFontToPdfFamily('mono'), 'courier');
});

test('computeDiscreetSealGeometry produces a discreet upper-middle right-edge arc strictly smaller than a half circle', () => {
  const pageW = 215.9;
  const pageH = 279.4;
  const geom = computeDiscreetSealGeometry(pageW, pageH);

  assert.ok(geom.arcDeg > 90 && geom.arcDeg < 180, `Expected arcDeg < 180, got ${geom.arcDeg}`);
  assert.ok(geom.inwardDepthMm > 0 && geom.inwardDepthMm < geom.r, 'Seal must protrude less than full radius');
  assert.ok(
    geom.cy >= pageH * 0.25 && geom.cy <= pageH * 0.5,
    `Seal must sit higher in upper-middle right margin, got cy=${geom.cy}`
  );
  assert.equal(geom.p0.x, pageW);
  assert.equal(geom.p2.x, pageW);
  assert.ok(geom.p1.x < pageW && geom.p1.x > pageW - geom.r);
});

test('createDefaultBubbleSheetDesign and normalizeBubbleSheetDesign validate and clamp all options', () => {
  const d = createDefaultBubbleSheetDesign();
  assert.equal(d.title, 'Hoja de respuestas');
  assert.equal(d.idBoxLabel, 'CÓDIGO ID');
  assert.equal(d.bubbleShape, 'circle');
  assert.equal(d.columnsMode, 'auto');
  assert.equal(d.showIdBox, true);
  assert.equal(d.showIdBoxBorder, false);
  assert.equal(d.showStudentDate, false);
  assert.equal(d.showStudentSignature, true);

  const normalized = normalizeBubbleSheetDesign({
    title: 'Respuestas Final',
    idBoxLabel: 'ID EXAMEN',
    titleFont: 'serifa',
    instructionsFont: 'invalid-font' as never,
    titleSizePt: 40,
    subtitleSizePt: 3,
    instructionsSizePt: 20,
    bubbleScale: 2,
    bubbleStrokeWidthMm: 0.05,
    rowHeightMaxMm: 99,
    bubbleShape: 'rounded',
    columnsMode: 3,
    headerAlignment: 'center',
    filledBubbleColor: '#1d3557',
    headerBgColor: 'bad',
  });

  assert.equal(normalized.title, 'Respuestas Final');
  assert.equal(normalized.idBoxLabel, 'ID EXAMEN');
  assert.equal(normalized.titleFont, 'serifa');
  assert.equal(normalized.instructionsFont, 'serif');
  assert.equal(normalized.titleSizePt, 24);
  assert.equal(normalized.subtitleSizePt, 7);
  assert.equal(normalized.instructionsSizePt, 13);
  assert.equal(normalized.bubbleScale, 1);
  assert.equal(normalized.bubbleStrokeWidthMm, 0.15);
  assert.equal(normalized.rowHeightMaxMm, 12);
  assert.equal(normalized.bubbleShape, 'rounded');
  assert.equal(normalized.columnsMode, 3);
  assert.equal(normalized.headerAlignment, 'center');
  assert.equal(normalized.filledBubbleColor, '#1D3557');
  assert.equal(normalized.headerBgColor, '#F4F4F5');

  const pdfD = normalizePdfDesign({ bubbleSheet: normalized });
  assert.equal(pdfD.bubbleSheet?.bubbleShape, 'rounded');
  assert.equal(pdfD.bubbleSheet?.columnsMode, 3);
});
