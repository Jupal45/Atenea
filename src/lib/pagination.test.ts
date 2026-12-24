import assert from 'node:assert/strict';
import test from 'node:test';
import type { GeneratedQuestion, QuestionGraph } from '../types/exam';
import { computeGraphWithOperationLayoutMm } from './graphEngine';
import { estimateQuestionHeightMm, paginateQuestionsIntoPages } from './pagination';

function makeDummyQ(num: number, overrides: Partial<GeneratedQuestion> = {}): GeneratedQuestion {
  return {
    questionId: `q_${num}`,
    number: num,
    statement: `Resuelve el problema número ${num}.`,
    resolvedExpression: [],
    slotValues: {},
    points: 1,
    workSpaceLines: 3,
    options: [
      { letter: 'A', label: '1', isCorrect: true },
      { letter: 'B', label: '2', isCorrect: false },
      { letter: 'C', label: '3', isCorrect: false },
      { letter: 'D', label: '4', isCorrect: false },
    ],
    correctLetter: 'A',
    correctLabel: '1',
    evaluationStatus: 'manual',
    teacherNote: '',
    ...overrides,
  };
}

test('paginateQuestionsIntoPages splits long exams into multiple Letter PDF pages', () => {
  const qs = Array.from({ length: 16 }, (_, i) => makeDummyQ(i + 1));
  const pages = paginateQuestionsIntoPages(qs, 'letter', true);
  assert.ok(pages.length >= 3, `Expected >= 3 pages for 16 questions, got ${pages.length}`);
  const flattened = pages.flatMap((p) => (p.kind === 'questions' ? p.questions : []));
  assert.equal(flattened.length, 16);
  // Sequential page numbers starting at 3
  pages.forEach((p, idx) => {
    assert.equal(p.pageNum, 3 + idx);
  });
});

test('paginateQuestionsIntoPages inserts standalone DETÉNGASE page after stopAfter question', () => {
  const qs = [
    makeDummyQ(1, { sectionTitle: 'Sección 1', stopAfter: true, stopMessage: 'Espere.' }),
    makeDummyQ(2, { sectionTitle: 'Sección 2' }),
  ];
  const pages = paginateQuestionsIntoPages(qs, 'letter', true);
  assert.equal(pages.length, 3);
  assert.equal(pages[0].kind, 'questions');
  assert.equal(pages[1].kind, 'stop');
  if (pages[1].kind === 'stop') {
    assert.equal(pages[1].message, 'Espere.');
  }
  assert.equal(pages[2].kind, 'questions');
});

test('graph with operation uses side-by-side layout and max height during pagination', () => {
  const graph: QuestionGraph = {
    curves: [{ id: 'c1', expression: '2*x^2', style: 'solid', color: 'black' }],
    xMin: -2,
    xMax: 6,
    yMin: -10,
    yMax: 80,
    xStep: 2,
    yStep: 20,
    size: 'md',
    align: 'center',
  };

  // Large graph + wide expression still keep graph and operation strictly non-overlapping within bounds
  for (const size of ['sm', 'md', 'lg'] as const) {
    for (const align of ['left', 'center'] as const) {
      const g = { ...graph, size, align };
      const layout = computeGraphWithOperationLayoutMm(g, 28, 167.9, 120);
      assert.ok(layout.graphX >= 28 - 1e-6);
      assert.ok(layout.exprX >= layout.graphX + layout.graphW + layout.gapMm - 1e-6);
      assert.ok(layout.exprX + layout.exprMaxW <= 28 + 167.9 + 1e-6);
      assert.ok(layout.exprMaxW >= 20);
    }
  }

  // Height with both graph and integral matches graph height rather than stacking exprH + graphH
  const qGraphOnly = makeDummyQ(1, { graph });
  const qGraphAndExpr = makeDummyQ(2, {
    graph,
    resolvedExpression: [
      {
        id: 'int1',
        type: 'integral',
        definite: true,
        variable: 'x',
        lower: [{ id: 'l1', type: 'number', value: '0' }],
        upper: [{ id: 'u1', type: 'number', value: '5' }],
        integrand: [{ id: 'b1', type: 'var', symbol: 'x' }],
      },
    ],
  });
  const hGraphOnly = estimateQuestionHeightMm(qGraphOnly, true, 175.9);
  const hBoth = estimateQuestionHeightMm(qGraphAndExpr, true, 175.9);
  assert.equal(hBoth, hGraphOnly);
});

test('wrapped multi-line text options reserve extra height compared to single-line options', () => {
  const shortQ = makeDummyQ(1, {
    options: [
      { letter: 'A', label: 'Verdadero', isCorrect: true },
      { letter: 'B', label: 'Falso', isCorrect: false },
      { letter: 'C', label: 'Parcial', isCorrect: false },
      { letter: 'D', label: 'Ninguna', isCorrect: false },
    ],
  });
  const longQ = makeDummyQ(2, {
    options: [
      {
        letter: 'A',
        label: 'La separación de poderes entre legislativo, ejecutivo y judicial para evitar abusos',
        isCorrect: true,
      },
      {
        letter: 'B',
        label: 'La concentración del poder administrativo en una sola cámara hereditaria central',
        isCorrect: false,
      },
      {
        letter: 'C',
        label: 'La abolición de las constituciones escritas en favor de edictos reales anuales',
        isCorrect: false,
      },
      {
        letter: 'D',
        label: 'La supresión de los tribunales locales bajo mandato directo militar permanente',
        isCorrect: false,
      },
    ],
  });
  const hShort = estimateQuestionHeightMm(shortQ, true, 175.9);
  const hLong = estimateQuestionHeightMm(longQ, true, 175.9);
  assert.ok(hLong > hShort + 10, `Expected long wrapped options height (${hLong}) > short (${hShort}) + 10`);
});

