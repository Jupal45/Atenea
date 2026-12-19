import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLogoBoxMm, createDefaultCoverTypography } from './coverStyle';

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
