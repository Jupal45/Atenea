import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUBBLE_SHEET_CONTENT_MARGIN_MM,
  computeBubbleCentersMm,
  computeBubbleSheetGridHeaderYMm,
} from './bubbleLayout';
import {
  applyHomography,
  classifyRowBubbles,
  computeHomography,
  findFiducialCenters,
  scoreBubbleFill,
  type Point2D,
} from './offlineOmr';
import {
  detectOpenQuestionsFromPdfText,
  extractExamCodeFromPdfText,
  extractRawPdfCodeAndVersion,
  extractVersionCodeFromPdfText,
} from './pdfTextParse';
import { sanitizePdfText } from './pdfExport';
import { applyDetectedMarkOverride, computeReviewSummary } from './review';
import type { ReviewItem } from '../types/exam';

test('sanitizePdfText converts non-WinAnsi math glyphs while keeping Spanish accents', () => {
  assert.equal(sanitizePdfText('∫ x² dx − ∂f/∂x ≤ π ≠ 0'), 'int x² dx - df/dx <= pi != 0');
  assert.equal(sanitizePdfText('Fracción: 3 ÷ 4 × 2 = 1.5'), 'Fracción: 3 ÷ 4 × 2 = 1.5');
  assert.equal(sanitizePdfText('√9 → 3 ≈ 3.0'), 'sqrt9 -> 3 ~= 3.0');
  assert.equal(sanitizePdfText('∑ aᵢ · ∏ bᵢ ∈ ℝ'), 'sum a_i * prod b_i in R');
});

test('computeBubbleCentersMm produces consistent millimeter coordinates for every question', () => {
  const headerTopY = computeBubbleSheetGridHeaderYMm(1);
  const { layout, centers } = computeBubbleCentersMm(215.9, 279.4, 20, 4, headerTopY);

  assert.equal(centers.length, 80);
  assert.ok(layout.cols >= 2);
  const q1 = centers.filter((c) => c.questionNumber === 1);
  assert.equal(q1.length, 4);
  assert.ok(q1[0].xMm > BUBBLE_SHEET_CONTENT_MARGIN_MM);
  assert.ok(q1[0].xMm < q1[1].xMm && q1[1].xMm < q1[2].xMm && q1[2].xMm < q1[3].xMm);
  assert.equal(q1[0].yMm, q1[3].yMm);
  assert.ok(q1[0].yMm > headerTopY);
});

test('computeHomography maps 4 corner points exactly under perspective distortion', () => {
  const src: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 12.25, y: 12.25 },
    { x: 203.65, y: 12.25 },
    { x: 12.25, y: 267.15 },
    { x: 203.65, y: 267.15 },
  ];
  const dst: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 64, y: 42 },
    { x: 548, y: 58 },
    { x: 38, y: 742 },
    { x: 570, y: 726 },
  ];
  const H = computeHomography(src, dst);
  assert.ok(H, 'Homography should be invertible for a valid trapezoid');

  for (let i = 0; i < 4; i += 1) {
    const mapped = applyHomography(H, src[i].x, src[i].y);
    assert.ok(Math.abs(mapped.x - dst[i].x) < 1e-4);
    assert.ok(Math.abs(mapped.y - dst[i].y) < 1e-4);
  }
});

test('findFiducialCenters detects 4 dark corner squares in a synthetic grayscale page', () => {
  const w = 400;
  const h = 520;
  const gray = new Uint8Array(w * h).fill(248);

  const fillSquare = (x0: number, y0: number, size: number) => {
    for (let y = y0; y < y0 + size; y += 1) {
      for (let x = x0; x < x0 + size; x += 1) {
        gray[y * w + x] = 24;
      }
    }
  };

  fillSquare(20, 20, 12);
  fillSquare(368, 20, 12);
  fillSquare(20, 488, 12);
  fillSquare(368, 488, 12);

  const quad = findFiducialCenters(gray, w, h);
  assert.ok(quad, 'Should find all 4 corner fiducials');
  assert.ok(Math.abs(quad.tl.x - 25.5) < 2 && Math.abs(quad.tl.y - 25.5) < 2);
  assert.ok(Math.abs(quad.tr.x - 373.5) < 2 && Math.abs(quad.tr.y - 25.5) < 2);
  assert.ok(Math.abs(quad.bl.x - 25.5) < 2 && Math.abs(quad.bl.y - 493.5) < 2);
  assert.ok(Math.abs(quad.br.x - 373.5) < 2 && Math.abs(quad.br.y - 493.5) < 2);
});

test('scoreBubbleFill and classifyRowBubbles distinguish filled, blank, and multiple marks', () => {
  const w = 160;
  const h = 60;
  const gray = new Uint8Array(w * h).fill(250);

  const drawFilledCircle = (cx: number, cy: number, r: number, val: number) => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) {
          gray[y * w + x] = val;
        }
      }
    }
  };

  // Row with option C filled
  drawFilledCircle(100, 30, 8, 35);
  const scores = [20, 60, 100, 140].map((cx) => scoreBubbleFill(gray, w, h, cx, 30, 8, 8));
  assert.ok(scores[2] > 0.7);
  assert.ok(scores[0] < 0.05);
  assert.equal(classifyRowBubbles(scores, ['A', 'B', 'C', 'D']).mark, 'C');

  // Blank row
  assert.equal(classifyRowBubbles([0.02, 0.04, 0.03, 0.01], ['A', 'B', 'C', 'D']).mark, 'blank');

  // Double-marked row
  assert.equal(classifyRowBubbles([0.81, 0.74, 0.03, 0.02], ['A', 'B', 'C', 'D']).mark, 'multiple');

  // Faint erased mark alongside dark real answer stays single mark
  assert.equal(classifyRowBubbles([0.24, 0.88, 0.03, 0.01], ['A', 'B', 'C', 'D']).mark, 'B');
});

test('extractExamCodeFromPdfText, extractVersionCodeFromPdfText, and detectOpenQuestionsFromPdfText parse Atenea PDFs', () => {
  const pages = [
    'Parcial de Álgebra\nID: A7K3M · Atenea\nVERSIÓN V-04',
    'Hoja de respuestas\nID: A7K3M · Versión V-04 · Página 2',
    '1. Resuelve la ecuación.\n2. Demuestra la identidad.\nRespuesta abierta\n3. Simplifica.',
  ];
  assert.equal(extractExamCodeFromPdfText(pages), 'A7K3M');
  assert.equal(extractVersionCodeFromPdfText(pages), 'V-04');
  assert.deepEqual([...detectOpenQuestionsFromPdfText(pages)], [2]);

  const rawBytes = new TextEncoder().encode('%PDF-1.3\nBT (ID: Y9Y56 · Atenea) Tj (V-01) Tj ET');
  assert.deepEqual(extractRawPdfCodeAndVersion(rawBytes), {
    pdfCode: 'Y9Y56',
    versionCode: 'V-01',
  });

  // Regression: cover page contains "Matrícula / ID: Grupo" before footer "ID: VQ5YH · Atenea"
  const trickyPages = [
    'Parcial\nMatrícula / ID: Grupo / Sección:\nID: VQ5YH · Atenea',
    'Hoja de respuestas\nID: VQ5YH · Versión V-01',
  ];
  assert.equal(extractExamCodeFromPdfText(trickyPages), 'VQ5YH');
});

test('applyDetectedMarkOverride recalculates correctness and summary score immediately', () => {
  const items: ReviewItem[] = [
    {
      number: 1,
      points: 2,
      isOpenEnded: false,
      statementSummary: 'Suma',
      detectedMark: 'A',
      correctOption: 'B',
      correctAnswerText: '5',
      source: 'exact',
      autoCorrect: false,
      manualDecision: 'pending',
    },
  ];
  const updated = applyDetectedMarkOverride(items, 1, 'B');
  assert.equal(updated[0].detectedMark, 'B');
  assert.equal(updated[0].autoCorrect, true);
  assert.equal(computeReviewSummary(updated).earnedPoints, 2);
});
