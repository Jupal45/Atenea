import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLogoBoxMm,
  createDefaultCoverTypography,
  normalizeCoverExtraTexts,
} from './coverStyle';

test('computeLogoBoxMm clamps ultra-wide horizontal logos proportionally without wasting height', () => {
  // 6:1 horizontal banner requested at 40mm height on a 171.9mm sheet
  const wide = computeLogoBoxMm(40, 6, 171.9);
  assert.equal(wide.clamped, true);
  assert.ok(Math.abs(wide.widthMm - 171.9) < 0.01);
  // Height shrinks strictly proportionally to 171.9 / 6 = 28.65mm (NOT 40mm!)
  assert.ok(Math.abs(wide.heightMm - 171.9 / 6) < 0.01);
  assert.ok(wide.heightMm < 30);
});

test('computeLogoBoxMm keeps requested height for square and vertical logos', () => {
  const square = computeLogoBoxMm(24, 1, 171.9);
  assert.equal(square.clamped, false);
  assert.equal(square.widthMm, 24);
  assert.equal(square.heightMm, 24);

  const tall = computeLogoBoxMm(32, 0.5, 171.9);
  assert.equal(tall.clamped, false);
  assert.equal(tall.widthMm, 16);
  assert.equal(tall.heightMm, 32);
});

test('createDefaultCoverTypography defines bold defaults cleanly', () => {
  const typo = createDefaultCoverTypography();
  assert.equal(typo.institution.bold, true);
  assert.equal(typo.title.bold, true);
  assert.equal(typo.subtitle.bold, false);
  assert.equal(typo.instructions.bold, false);
});

test('normalizeCoverExtraTexts sanitizes legacy, invalid, and out-of-range extra texts', () => {
  assert.deepEqual(normalizeCoverExtraTexts(undefined), []);
  assert.deepEqual(normalizeCoverExtraTexts(null), []);
  assert.deepEqual(normalizeCoverExtraTexts('invalid'), []);

  const cleaned = normalizeCoverExtraTexts([
    {
      id: 'x1',
      text: 'Ciclo escolar 2026-2',
      position: 'header',
      style: { font: 'americantypewriter', sizePt: 150, align: 'center', bold: true },
    },
    {
      text: 'Aviso al pie',
      position: 'unknown-zone',
      style: { font: 'bad-font', sizePt: 2, align: 'justify' },
    },
    null,
  ]);

  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].id, 'x1');
  assert.equal(cleaned[0].position, 'header');
  assert.equal(cleaned[0].style.font, 'americantypewriter');
  assert.equal(cleaned[0].style.sizePt, 100);
  assert.equal(cleaned[0].style.align, 'center');
  assert.equal(cleaned[0].style.bold, true);

  assert.equal(cleaned[1].id, 'extra_2');
  assert.equal(cleaned[1].position, 'after-institution');
  assert.equal(cleaned[1].style.font, 'serif');
  assert.equal(cleaned[1].style.sizePt, 6);
  assert.equal(cleaned[1].style.align, 'left');
  assert.equal(cleaned[1].style.bold, false);
});

test('Serifa typeface is registered cleanly with tighter letter spacing', async () => {
  const {
    getCoverFontOption,
    fontFamilyCssFor,
    pdfFontFor,
    letterSpacingEmFor,
    isCornerLogoAlign,
  } = await import('./coverStyle');
  const opt = getCoverFontOption('serifa');
  assert.equal(opt.id, 'serifa');
  assert.equal(opt.label, 'Serifa');
  assert.equal(opt.group, 'Clásica (Serif)');
  assert.ok(fontFamilyCssFor('serifa').includes('Serifa'));
  assert.equal(pdfFontFor('serifa'), 'times');
  assert.ok(letterSpacingEmFor('serifa') < 0 && letterSpacingEmFor('serifa') > -0.025);
  assert.equal(letterSpacingEmFor('serif'), 0);

  assert.equal(isCornerLogoAlign('top-left'), true);
  assert.equal(isCornerLogoAlign('top-right'), true);
  assert.equal(isCornerLogoAlign('bottom-left'), true);
  assert.equal(isCornerLogoAlign('bottom-right'), true);
  assert.equal(isCornerLogoAlign('left'), false);
  assert.equal(isCornerLogoAlign('center'), false);
  assert.equal(isCornerLogoAlign('right'), false);

  const extra = normalizeCoverExtraTexts([
    { id: 's1', text: 'Prueba', position: 'header', style: { font: 'serifa', sizePt: 14, align: 'left', bold: true } },
  ]);
  assert.equal(extra[0].style.font, 'serifa');
});

