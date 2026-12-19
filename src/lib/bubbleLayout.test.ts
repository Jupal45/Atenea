import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBubbleSheetLayout } from './bubbleLayout';

test('adaptive bubble-sheet layout always fits all questions on ONE Letter/A4 page', () => {
  const innerW = 179.9; // Letter width - 2 * 18mm margin
  const availH = 165; // Usable vertical space on Page 2

  for (const optionCount of [4, 5] as const) {
    for (const total of [1, 10, 25, 40, 60, 80, 100, 120]) {
      const layout = computeBubbleSheetLayout(total, optionCount, innerW, availH);
      assert.ok(layout.cols >= 2 && layout.cols <= 5, `cols out of range for ${total}`);
      assert.ok(
        layout.cols * layout.rowsPerCol >= total,
        `not enough slots for ${total} questions`
      );
      assert.ok(
        layout.rowsPerCol * layout.rowH <= availH + 0.5,
        `vertical overflow for ${total} questions (${layout.rowsPerCol} * ${layout.rowH} > ${availH})`
      );
      assert.ok(layout.bubbleR >= 1.0, `bubble too small for ${total}: ${layout.bubbleR}`);
      const lastBubbleRight =
        layout.numOffset + (optionCount - 1) * layout.spacing + layout.bubbleR;
      assert.ok(
        lastBubbleRight <= layout.colW + 0.5,
        `horizontal overflow inside column for ${total}/${optionCount}: ${lastBubbleRight} > ${layout.colW}`
      );
    }
  }
});

test('more questions shrink bubbles monotonically while keeping comfortable reading size for small exams', () => {
  const innerW = 179.9;
  const availH = 165;
  const small = computeBubbleSheetLayout(10, 4, innerW, availH);
  const medium = computeBubbleSheetLayout(40, 4, innerW, availH);
  const large = computeBubbleSheetLayout(100, 4, innerW, availH);
  assert.ok(small.bubbleR >= medium.bubbleR);
  assert.ok(medium.bubbleR >= large.bubbleR);
  assert.ok(small.bubbleR >= 2.5);
});
