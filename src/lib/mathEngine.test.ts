import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankExam, createBlankQuestion } from './storage';
import {
  astToPlainText,
  collectSlots,
  createDerivativeNode,
  createFractionNode,
  createIntegralNode,
  createSlotNode,
  createSumNode,
  createSystemNode,
  renameSlotLabel,
  replaceSlotWithNode,
  substituteSlots,
  updateIntegralNode,
} from './mathAst';
import {
  buildCandidatePool,
  evaluateExpression,
  factorial,
  generateExamVersions,
  generateSingleQuestion,
  isExpressionEvaluatable,
  solveSlots,
} from './mathEngine';
import { estimateQuestionHeightMm } from './pagination';
import { createSeededRng } from './prng';
import { jsPDF } from 'jspdf';
import { measureMathList, drawMathList } from './pdfMath';
import type { MathNode } from '../types/exam';

test('proper fraction constraint A < B holds across 50 random draws', () => {
  const numSlot = createSlotNode('A', { min: 1, max: 12, allowZero: false });
  const denSlot = createSlotNode('B', { min: 2, max: 12, allowZero: false });
  numSlot.type === 'slot' &&
    numSlot.config.relations.push({ op: '<', targetType: 'slot', targetSlotId: denSlot.id });
  const expr: MathNode[] = [{ id: 'f1', type: 'fraction', num: [numSlot], den: [denSlot] }];
  const rng = createSeededRng('FRAC_TEST');

  for (let i = 0; i < 50; i += 1) {
    const { values, warning } = solveSlots(expr, rng);
    assert.equal(warning, undefined);
    assert.ok(values[numSlot.id] < values[denSlot.id], `Expected A < B, got ${values[numSlot.id]} vs ${values[denSlot.id]}`);
    assert.notEqual(values[denSlot.id], 0);
  }
});

test('numeric threshold constraint A > 1 and B < 1 hold accurately', () => {
  const a = createSlotNode('A', {
    min: -2,
    max: 6,
    allowNegative: true,
    allowZero: true,
    relations: [{ op: '>', targetType: 'number', targetValue: 1 }],
  });
  const b = createSlotNode('B', {
    min: -3,
    max: 5,
    allowNegative: true,
    allowZero: true,
    relations: [{ op: '<', targetType: 'number', targetValue: 1 }],
  });
  const rng = createSeededRng('NUM_REL');
  for (let i = 0; i < 40; i += 1) {
    const { values } = solveSlots([a, b], rng);
    assert.ok(values[a.id] > 1);
    assert.ok(values[b.id] < 1);
  }
});

test('exact rational fraction addition reduces correctly', () => {
  // 1/2 + 1/4 = 3/4
  const expr: MathNode[] = [
    {
      id: 'f1',
      type: 'fraction',
      num: [{ id: 'n1', type: 'number', value: '1' }],
      den: [{ id: 'd1', type: 'number', value: '2' }],
    },
    { id: 'op1', type: 'op', symbol: '+' },
    {
      id: 'f2',
      type: 'fraction',
      num: [{ id: 'n2', type: 'number', value: '1' }],
      den: [{ id: 'd2', type: 'number', value: '4' }],
    },
  ];
  const res = evaluateExpression(expr);
  assert.ok(res && res.kind === 'rational');
  assert.equal(res.value.n, 3);
  assert.equal(res.value.d, 4);
});

test('linear equation with fixed unknown x solves exactly without mutating x', () => {
  // 3x + 5 = 17 => x = 4
  const expr: MathNode[] = [
    { id: 'c1', type: 'number', value: '3' },
    { id: 'x1', type: 'var', symbol: 'x' },
    { id: 'op1', type: 'op', symbol: '+' },
    { id: 'c2', type: 'number', value: '5' },
    { id: 'eq', type: 'op', symbol: '=' },
    { id: 'c3', type: 'number', value: '17' },
  ];
  const substituted = substituteSlots(expr, {});
  const xNode = substituted.find((n) => n.type === 'var');
  assert.ok(xNode && xNode.type === 'var' && xNode.symbol === 'x');
  const res = evaluateExpression(substituted);
  assert.ok(res && res.kind === 'rational');
  assert.equal(res.value.n, 4);
  assert.equal(res.value.d, 1);
});

test('definite integral evaluates accurately via Simpson rule', () => {
  // ∫[0..2] 3x^2 dx = 8
  const integral = createIntegralNode(true, []);
  assert.equal(integral.type, 'integral');
  if (integral.type === 'integral') {
    integral.lower = [{ id: 'l', type: 'number', value: '0' }];
    integral.upper = [{ id: 'u', type: 'number', value: '2' }];
    integral.integrand = [
      { id: 'k', type: 'number', value: '3' },
      {
        id: 'p',
        type: 'power',
        base: [{ id: 'vx', type: 'var', symbol: 'x' }],
        exp: [{ id: 'e2', type: 'number', value: '2' }],
      },
    ];
  }
  const res = evaluateExpression([integral]);
  assert.ok(res && res.kind === 'rational');
  assert.equal(res.value.n, 8);
  assert.equal(res.value.d, 1);
});

test('symbolic derivative and indefinite integral compute exact polynomial answers', () => {
  const der = createDerivativeNode('first');
  assert.equal(der.type, 'derivative');
  if (der.type === 'derivative') {
    der.expr = [
      { id: 'k', type: 'number', value: '3' },
      {
        id: 'p',
        type: 'power',
        base: [{ id: 'vx', type: 'var', symbol: 'x' }],
        exp: [{ id: 'e2', type: 'number', value: '2' }],
      },
      { id: 'op', type: 'op', symbol: '+' },
      { id: 'c', type: 'number', value: '2' },
      { id: 'vx2', type: 'var', symbol: 'x' },
    ];
  }
  const derRes = evaluateExpression([der]);
  assert.ok(derRes && derRes.kind === 'symbolic');
  assert.equal(derRes.text, '6x + 2');

  const indef = createIntegralNode(false, []);
  assert.equal(indef.type, 'integral');
  if (indef.type === 'integral') {
    indef.integrand = [
      { id: 'k', type: 'number', value: '2' },
      { id: 'vx', type: 'var', symbol: 'x' },
    ];
  }
  const intRes = evaluateExpression([indef]);
  assert.ok(intRes && intRes.kind === 'symbolic');
  assert.equal(intRes.text, 'x^2 + C');
});

test('summation and factorial compute exact integer results', () => {
  assert.equal(factorial(5), 120);
  const sum = createSumNode('sum');
  assert.equal(sum.type, 'sum');
  if (sum.type === 'sum') {
    sum.lower = [{ id: 'l', type: 'number', value: '1' }];
    sum.upper = [{ id: 'u', type: 'number', value: '5' }];
    sum.term = [{ id: 'i', type: 'var', symbol: 'i' }];
  }
  const res = evaluateExpression([sum]);
  assert.ok(res && res.kind === 'rational');
  assert.equal(res.value.n, 15);
  assert.equal(res.value.d, 1);
});

test('exam generation is deterministic for the same seed and keeps fixed text constant', () => {
  const exam = createBlankExam();
  exam.exportSettings.seed = 'SEED99';
  exam.exportSettings.versionCount = 4;

  const q1 = createBlankQuestion();
  q1.statement = 'Simplifica la siguiente fracción:';
  q1.expression = [createFractionNode([])];
  q1.answerMode = 'auto';

  const q2 = createBlankQuestion();
  q2.statement = 'Acertijo fijo: si tienes 3 manzanas y quitas 2, ¿cuántas tienes?';
  q2.expression = [];
  q2.answerMode = 'manual';
  q2.manualOptions = [
    { letter: 'A', text: '1' },
    { letter: 'B', text: '2' },
    { letter: 'C', text: '3' },
    { letter: 'D', text: '0' },
    { letter: 'E', text: '5' },
  ];
  q2.manualCorrect = 'B';

  exam.questions = [q1, q2];

  const runA = generateExamVersions(exam);
  const runB = generateExamVersions(exam);

  assert.deepEqual(runA, runB);
  assert.equal(runA.length, 4);
  for (const ver of runA) {
    // Fixed riddle stays untouched across all versions
    assert.equal(ver.questions[1].statement, q2.statement);
    assert.equal(ver.questions[1].correctLetter, 'B');
    // Options are unique and contain exactly 1 correct option
    const q1Opts = ver.questions[0].options;
    assert.equal(q1Opts.length, 4);
    assert.equal(q1Opts.filter((o) => o.isCorrect).length, 1);
    const labels = new Set(q1Opts.map((o) => o.label));
    assert.equal(labels.size, 4);
  }
});

test('no random value can ever equal 1 even when interval includes 1', () => {
  const pool = buildCandidatePool({
    min: -2,
    max: 5,
    allowNegative: true,
    allowZero: true,
    parity: 'any',
    relations: [],
  });
  assert.ok(!pool.includes(1), 'Pool must never include 1');

  const slot = createSlotNode('A', { min: 1, max: 4, allowZero: false });
  const rng = createSeededRng('NO_ONE');
  for (let i = 0; i < 60; i += 1) {
    const { values } = solveSlots([slot], rng);
    assert.notEqual(values[slot.id], 1);
    assert.ok(values[slot.id] >= 2 && values[slot.id] <= 4);
  }

  const onlyOne = createSlotNode('B', { min: 1, max: 1, allowZero: false });
  const emptyRes = solveSlots([onlyOne], rng);
  assert.ok(emptyRes.warning);
  assert.notEqual(emptyRes.values[onlyOne.id], 1);
});

test('custom random interval 6..19 stays strictly within bounds', () => {
  const slot = createSlotNode('A', { min: 6, max: 19, allowZero: false });
  const rng = createSeededRng('RANGE_6_19');
  const seen = new Set<number>();
  for (let i = 0; i < 80; i += 1) {
    const { values, warning } = solveSlots([slot], rng);
    assert.equal(warning, undefined);
    const v = values[slot.id];
    assert.ok(v >= 6 && v <= 19, `Expected 6..19, got ${v}`);
    seen.add(v);
  }
  assert.ok(seen.size >= 8);
});

test('section titles and DETÉNGASE stop-page metadata propagate across generated versions', () => {
  const exam = createBlankExam();
  exam.exportSettings.seed = 'SEC01';
  exam.exportSettings.versionCount = 3;

  const q1 = createBlankQuestion();
  q1.sectionTitle = 'Sección I — Fracciones';
  q1.expression = [createFractionNode([])];
  q1.stopAfter = true;
  q1.stopMessage = 'Espere la señal del docente.';

  const q2 = createBlankQuestion();
  q2.sectionTitle = 'Sección II — Ecuaciones';
  q2.statement = 'Resuelve:';
  q2.answerMode = 'manual';

  exam.questions = [q1, q2];
  const versions = generateExamVersions(exam);
  assert.equal(versions.length, 3);
  for (const v of versions) {
    assert.equal(v.questions[0].sectionTitle, 'Sección I — Fracciones');
    assert.equal(v.questions[0].stopAfter, true);
    assert.equal(v.questions[0].stopMessage, 'Espere la señal del docente.');
    assert.equal(v.questions[1].sectionTitle, 'Sección II — Ecuaciones');
    assert.equal(v.questions[1].stopAfter, undefined);
  }
});

test('isExpressionEvaluatable distinguishes evaluable vs non-evaluable structures', () => {
  // Empty expression (riddle/text) is NOT evaluatable
  assert.equal(isExpressionEvaluatable([]), false);

  // Two-variable equation x + y = 10 is NOT evaluatable to a single answer
  const twoVarEq: MathNode[] = [
    { id: 'v1', type: 'var', symbol: 'x' },
    { id: 'op1', type: 'op', symbol: '+' },
    { id: 'v2', type: 'var', symbol: 'y' },
    { id: 'eq1', type: 'op', symbol: '=' },
    { id: 'n1', type: 'number', value: '10' },
  ];
  assert.equal(isExpressionEvaluatable(twoVarEq), false);

  // Concrete fraction addition IS evaluatable
  const fracSum: MathNode[] = [
    {
      id: 'f1',
      type: 'fraction',
      num: [createSlotNode('A', { min: 2, max: 9 })],
      den: [createSlotNode('B', { min: 2, max: 9 })],
    },
    { id: 'op2', type: 'op', symbol: '+' },
    { id: 'n2', type: 'number', value: '3' },
  ];
  assert.equal(isExpressionEvaluatable(fracSum), true);
});

test('open-ended questions omit options and set evaluationStatus to open', () => {
  const exam = createBlankExam();
  exam.exportSettings.seed = 'OPEN01';
  exam.exportSettings.versionCount = 2;

  const qOpen = createBlankQuestion();
  qOpen.statement = 'Explica con tus palabras la relación entre x e y.';
  qOpen.expression = [
    { id: 'v1', type: 'var', symbol: 'x' },
    { id: 'op1', type: 'op', symbol: '+' },
    { id: 'v2', type: 'var', symbol: 'y' },
    { id: 'eq1', type: 'op', symbol: '=' },
    { id: 'n1', type: 'number', value: '10' },
  ];
  qOpen.answerMode = 'open';
  qOpen.teacherNote = 'Revisar despeje y justificación.';
  qOpen.workSpaceLines = 4;

  exam.questions = [qOpen];
  const versions = generateExamVersions(exam);
  assert.equal(versions.length, 2);
  for (const v of versions) {
    const q = v.questions[0];
    assert.equal(q.evaluationStatus, 'open');
    assert.equal(q.options.length, 0);
    assert.equal(q.correctLetter, null);
    assert.equal(q.correctLabel, 'Revisar despeje y justificación.');
    assert.equal(q.workSpaceLines, 4);
  }
});

test('linear equations support division operator and decimals', () => {
  // (2x + 4) ÷ 2 = 5 => x = 3
  const divEq: MathNode[] = [
    {
      id: 'p1',
      type: 'parens',
      style: '()',
      content: [
        { id: 'n2', type: 'number', value: '2' },
        { id: 'vx', type: 'var', symbol: 'x' },
        { id: 'opP', type: 'op', symbol: '+' },
        { id: 'n4', type: 'number', value: '4' },
      ],
    },
    { id: 'opD', type: 'op', symbol: '÷' },
    { id: 'n2b', type: 'number', value: '2' },
    { id: 'eq', type: 'op', symbol: '=' },
    { id: 'n5', type: 'number', value: '5' },
  ];
  const divRes = evaluateExpression(divEq);
  assert.ok(divRes && divRes.kind === 'rational');
  assert.equal(divRes.value.n, 3);
  assert.equal(divRes.value.d, 1);

  // 0.5x + 1 = 3 => x = 4
  const decEq: MathNode[] = [
    { id: 'n05', type: 'number', value: '0.5' },
    { id: 'vx2', type: 'var', symbol: 'x' },
    { id: 'opP2', type: 'op', symbol: '+' },
    { id: 'n1', type: 'number', value: '1' },
    { id: 'eq2', type: 'op', symbol: '=' },
    { id: 'n3', type: 'number', value: '3' },
  ];
  const decRes = evaluateExpression(decEq);
  assert.ok(decRes && decRes.kind === 'rational');
  assert.equal(decRes.value.n, 4);
  assert.equal(decRes.value.d, 1);
});

test('2x2 linear systems solve exact integer and fractional answers, and reject singular systems', () => {
  // 2x + y = 7 ; x - y = 2  => x = 3, y = 1
  const sys2Int: MathNode = {
    id: 'sys1',
    type: 'system',
    eq1: [
      { id: 'a1', type: 'number', value: '2' },
      { id: 'x1', type: 'var', symbol: 'x' },
      { id: 'p1', type: 'op', symbol: '+' },
      { id: 'y1', type: 'var', symbol: 'y' },
      { id: 'e1', type: 'op', symbol: '=' },
      { id: 'r1', type: 'number', value: '7' },
    ],
    eq2: [
      { id: 'x2', type: 'var', symbol: 'x' },
      { id: 'm2', type: 'op', symbol: '−' },
      { id: 'y2', type: 'var', symbol: 'y' },
      { id: 'e2', type: 'op', symbol: '=' },
      { id: 'r2', type: 'number', value: '2' },
    ],
  };
  const resInt = evaluateExpression([sys2Int]);
  assert.ok(resInt && resInt.kind === 'symbolic');
  assert.equal(resInt.text, 'x = 3, y = 1');

  // Variables on both sides and fractional solution: 2x = 3 - y ; 2x - 2y = 0 => x = 1, y = 1
  // Use non-trivial fraction: 2x + 3y = 5 ; 4x - y = 3 => y = 1, x = 1; instead: 2x + 2y = 3 ; 2x - 2y = 1 => x = 1, y = 1/2
  const sys2Frac: MathNode = {
    id: 'sys2',
    type: 'system',
    eq1: [
      { id: 'fa1', type: 'number', value: '2' },
      { id: 'fx1', type: 'var', symbol: 'x' },
      { id: 'fe1', type: 'op', symbol: '=' },
      { id: 'fr1', type: 'number', value: '3' },
      { id: 'fm1', type: 'op', symbol: '−' },
      { id: 'fb1', type: 'number', value: '2' },
      { id: 'fy1', type: 'var', symbol: 'y' },
    ],
    eq2: [
      { id: 'fa2', type: 'number', value: '2' },
      { id: 'fx2', type: 'var', symbol: 'x' },
      { id: 'fm2', type: 'op', symbol: '-' },
      { id: 'fb2', type: 'number', value: '2' },
      { id: 'fy2', type: 'var', symbol: 'y' },
      { id: 'fe2', type: 'op', symbol: '=' },
      { id: 'fr2', type: 'number', value: '1' },
    ],
  };
  const resFrac = evaluateExpression([sys2Frac]);
  assert.ok(resFrac && resFrac.kind === 'symbolic');
  assert.equal(resFrac.text, 'x = 1, y = 1/2');

  // Singular system: x + y = 2 ; 2x + 2y = 4 => null
  const singular: MathNode = {
    id: 'sysSing',
    type: 'system',
    eq1: [
      { id: 'sx1', type: 'var', symbol: 'x' },
      { id: 'sp1', type: 'op', symbol: '+' },
      { id: 'sy1', type: 'var', symbol: 'y' },
      { id: 'se1', type: 'op', symbol: '=' },
      { id: 'sr1', type: 'number', value: '2' },
    ],
    eq2: [
      { id: 'sa2', type: 'number', value: '2' },
      { id: 'sx2', type: 'var', symbol: 'x' },
      { id: 'sp2', type: 'op', symbol: '+' },
      { id: 'sb2', type: 'number', value: '2' },
      { id: 'sy2', type: 'var', symbol: 'y' },
      { id: 'se2', type: 'op', symbol: '=' },
      { id: 'sr2', type: 'number', value: '4' },
    ],
  };
  assert.equal(evaluateExpression([singular]), null);
});

test('3x3 linear system solves exact rational solution', () => {
  // x + y + z = 6 ; 2y + 5z = -4 ; 2x + 5y - z = 27 => x = 5, y = 3, z = -2
  const sys3: MathNode = {
    id: 'sys3',
    type: 'system',
    eq1: [
      { id: 'a1', type: 'var', symbol: 'x' },
      { id: 'p1', type: 'op', symbol: '+' },
      { id: 'b1', type: 'var', symbol: 'y' },
      { id: 'p2', type: 'op', symbol: '+' },
      { id: 'c1', type: 'var', symbol: 'z' },
      { id: 'e1', type: 'op', symbol: '=' },
      { id: 'r1', type: 'number', value: '6' },
    ],
    eq2: [
      { id: 'a2', type: 'number', value: '2' },
      { id: 'b2', type: 'var', symbol: 'y' },
      { id: 'p3', type: 'op', symbol: '+' },
      { id: 'c2', type: 'number', value: '5' },
      { id: 'z2', type: 'var', symbol: 'z' },
      { id: 'e2', type: 'op', symbol: '=' },
      { id: 'r2', type: 'number', value: '-4' },
    ],
    eq3: [
      { id: 'a3', type: 'number', value: '2' },
      { id: 'x3', type: 'var', symbol: 'x' },
      { id: 'p4', type: 'op', symbol: '+' },
      { id: 'b3', type: 'number', value: '5' },
      { id: 'y3', type: 'var', symbol: 'y' },
      { id: 'm3', type: 'op', symbol: '−' },
      { id: 'z3', type: 'var', symbol: 'z' },
      { id: 'e3', type: 'op', symbol: '=' },
      { id: 'r3', type: 'number', value: '27' },
    ],
  };
  const res = evaluateExpression([sys3]);
  assert.ok(res && res.kind === 'symbolic');
  assert.equal(res.text, 'x = 5, y = 3, z = -2');
});

test('parametric 2x2 and 3x3 systems generate valid options, plain text, and pagination height', () => {
  const sys2 = createSystemNode(2, [], true);
  const sys3 = createSystemNode(3, [], true);

  assert.equal(collectSlots([sys2]).length, 6);
  assert.equal(collectSlots([sys3]).length, 12);
  assert.equal(isExpressionEvaluatable([sys2]), true);
  assert.equal(isExpressionEvaluatable([sys3]), true);
  assert.ok(astToPlainText([sys2]).startsWith('{'));
  assert.ok(astToPlainText([sys3]).includes(';'));

  const q2 = createBlankQuestion();
  q2.statement = 'Resuelve el sistema 2×2:';
  q2.expression = [sys2];
  q2.answerMode = 'auto';

  const q3 = createBlankQuestion();
  q3.statement = 'Resuelve el sistema 3×3:';
  q3.expression = [sys3];
  q3.answerMode = 'auto';

  const rng = createSeededRng('SYS_GEN_TEST');
  for (let i = 0; i < 15; i += 1) {
    const g2 = generateSingleQuestion(q2, 1, 4, rng);
    assert.equal(g2.evaluationStatus, 'exact');
    assert.equal(g2.options.length, 4);
    assert.equal(g2.options.filter((o) => o.isCorrect).length, 1);
    assert.equal(new Set(g2.options.map((o) => o.label)).size, 4);
    assert.ok(g2.correctLabel.includes('x =') && g2.correctLabel.includes('y ='));
    assert.ok(Object.values(g2.slotValues).every((v) => v !== 1));

    const g3 = generateSingleQuestion(q3, 2, 4, rng);
    assert.equal(g3.evaluationStatus, 'exact');
    assert.equal(g3.options.length, 4);
    assert.equal(g3.options.filter((o) => o.isCorrect).length, 1);
    assert.equal(new Set(g3.options.map((o) => o.label)).size, 4);
    assert.ok(g3.correctLabel.includes('z ='));

    assert.ok(estimateQuestionHeightMm(g3, true, 175) > estimateQuestionHeightMm(g2, true, 175));
  }
});

test('replaceSlotWithNode migrates dependent relations and supports replacing random slots with fixed values including 1', () => {
  const intNode = createIntegralNode(true, []);
  assert.equal(intNode.type, 'integral');
  if (intNode.type !== 'integral') return;
  const loSlot = intNode.lower[0];
  const hiSlot = intNode.upper[0];
  assert.equal(loSlot.type, 'slot');
  assert.equal(hiSlot.type, 'slot');

  // Replace lower random slot with fixed 0 -> upper slot's `> loSlot` becomes `> 0`
  const withFixedZero = replaceSlotWithNode([intNode], loSlot.id, {
    id: 'fixed_lo',
    type: 'number',
    value: '0',
  });
  const remainingSlots = collectSlots(withFixedZero);
  assert.equal(remainingSlots.length, 1);
  assert.equal(remainingSlots[0].id, hiSlot.id);
  assert.equal(remainingSlots[0].config.relations[0].targetType, 'number');
  assert.equal(remainingSlots[0].config.relations[0].targetValue, 0);

  // Replace remaining slot with fixed 1 (allowed because it is a fixed constant, not random)
  const withFixedOne = replaceSlotWithNode(withFixedZero, hiSlot.id, {
    id: 'fixed_hi',
    type: 'number',
    value: '1',
  });
  assert.equal(collectSlots(withFixedOne).length, 0);
  const replacedInt = withFixedOne[0];
  assert.equal(replacedInt.type, 'integral');
  if (replacedInt.type === 'integral') {
    assert.deepEqual(replacedInt.upper[0], { id: 'fixed_hi', type: 'number', value: '1' });
  }
});

test('allowedValues restricts random draws to custom list while still excluding 1', () => {
  const slot = createSlotNode('K', { allowedValues: [1, 3, 5, 9] });
  assert.equal(slot.type, 'slot');
  if (slot.type !== 'slot') return;
  const pool = buildCandidatePool(slot.config);
  assert.deepEqual(pool, [3, 5, 9]);

  const rng = createSeededRng('CUSTOM_LIST_TEST');
  for (let i = 0; i < 40; i += 1) {
    const { values } = solveSlots([slot], rng);
    assert.ok([3, 5, 9].includes(values[slot.id]));
    assert.notEqual(values[slot.id], 1);
  }
});

test('updateIntegralNode and renameSlotLabel mutate AST immutably', () => {
  const intNode = createIntegralNode(true, []);
  const loSlot = collectSlots([intNode])[0];
  const renamed = renameSlotLabel([intNode], loSlot.id, 'M');
  assert.equal(collectSlots(renamed)[0].label, 'M');
  assert.equal(collectSlots([intNode])[0].label, 'A');

  const updated = updateIntegralNode(renamed, intNode.id, { definite: false, variable: 't' });
  assert.equal(updated[0].type, 'integral');
  if (updated[0].type === 'integral') {
    assert.equal(updated[0].definite, false);
    assert.equal(updated[0].variable, 't');
  }
});

test('pdfMath integral layout scales height for tall integrands and renders without NaN', () => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const simpleInt: MathNode = {
    id: 'si',
    type: 'integral',
    definite: true,
    lower: [{ id: 'sl', type: 'number', value: '0' }],
    upper: [{ id: 'su', type: 'number', value: '5' }],
    integrand: [{ id: 'sx', type: 'var', symbol: 'x' }],
    variable: 'x',
  };
  const tallInt: MathNode = {
    id: 'ti',
    type: 'integral',
    definite: true,
    lower: [
      {
        id: 'tl',
        type: 'fraction',
        num: [{ id: 'tln', type: 'number', value: '1' }],
        den: [{ id: 'tld', type: 'number', value: '2' }],
      },
    ],
    upper: [{ id: 'tu', type: 'var', symbol: 'π' }],
    integrand: [
      {
        id: 'tf',
        type: 'fraction',
        num: [
          {
            id: 'tfp',
            type: 'power',
            base: [{ id: 'tfx', type: 'var', symbol: 'x' }],
            exp: [{ id: 'tfe', type: 'number', value: '3' }],
          },
        ],
        den: [{ id: 'tfd', type: 'number', value: '4' }],
      },
    ],
    variable: 'x',
  };

  const bSimple = measureMathList(doc, [simpleInt], 12);
  const bTall = measureMathList(doc, [tallInt], 12);

  assert.ok(Number.isFinite(bSimple.width) && bSimple.width > 0);
  assert.ok(Number.isFinite(bTall.width) && bTall.width > bSimple.width);
  assert.ok(bTall.ascent > bSimple.ascent);
  assert.ok(bTall.descent > bSimple.descent);

  const wDrawn = drawMathList(doc, [tallInt], 20, 40, 12);
  assert.ok(Math.abs(wDrawn - bTall.width) < 0.01);
});

test('extreme, negative, tiny, and parametric fraction powers generate valid options without null.d crash', () => {
  const makeFracPowerQ = (num: MathNode[], den: MathNode[], exp: MathNode[]) => {
    const q = createBlankQuestion();
    q.statement = 'Calcula la potencia de fracción:';
    q.answerMode = 'auto';
    q.expression = [
      {
        id: 'pow',
        type: 'power',
        base: [{ id: 'frac', type: 'fraction', num, den }],
        exp,
      },
    ];
    return q;
  };

  // Regression cases that previously triggered approximateRational(>1e12) + makeRational(...)! => null.d:
  const cases = [
    // (12/2)^16 = 6^16 > 1e12
    makeFracPowerQ(
      [{ id: 'n1', type: 'number', value: '12' }],
      [{ id: 'd1', type: 'number', value: '2' }],
      [{ id: 'e1', type: 'number', value: '16' }]
    ),
    // (17/1)^10 > 1e12
    makeFracPowerQ(
      [{ id: 'n2', type: 'number', value: '17' }],
      [{ id: 'd2', type: 'number', value: '1' }],
      [{ id: 'e2', type: 'number', value: '10' }]
    ),
    // (1/2)^(-40) = 2^40 > 1e12
    makeFracPowerQ(
      [{ id: 'n3', type: 'number', value: '1' }],
      [{ id: 'd3', type: 'number', value: '2' }],
      [{ id: 'e3', type: 'number', value: '-40' }]
    ),
    // (100/1)^6 = exactly 1e12 boundary with 5 options
    makeFracPowerQ(
      [{ id: 'n4', type: 'number', value: '100' }],
      [{ id: 'd4', type: 'number', value: '1' }],
      [{ id: 'e4', type: 'number', value: '6' }]
    ),
    // (10/9)^12 -> 1e12 / 9^12 boundary
    makeFracPowerQ(
      [{ id: 'n5', type: 'number', value: '10' }],
      [{ id: 'd5', type: 'number', value: '9' }],
      [{ id: 'e5', type: 'number', value: '12' }]
    ),
    // Tiny fraction power (1/5)^10 ≈ 1.024e-7 (must not collapse to 0)
    makeFracPowerQ(
      [{ id: 'n6', type: 'number', value: '1' }],
      [{ id: 'd6', type: 'number', value: '5' }],
      [{ id: 'e6', type: 'number', value: '10' }]
    ),
    // Exact negative exponent (2/3)^(-4) = 81/16
    makeFracPowerQ(
      [{ id: 'n7', type: 'number', value: '2' }],
      [{ id: 'd7', type: 'number', value: '3' }],
      [{ id: 'e7', type: 'number', value: '-4' }]
    ),
  ];

  const rng = createSeededRng('FRAC_POWERS');
  for (const q of cases) {
    for (const optCount of [4, 5] as const) {
      const gen = generateSingleQuestion(q, 1, optCount, rng);
      assert.equal(gen.evaluationStatus, 'exact');
      assert.equal(gen.options.length, optCount);
      assert.equal(gen.options.filter((o) => o.isCorrect).length, 1);
      assert.equal(new Set(gen.options.map((o) => o.label)).size, optCount);
    }
  }

  // Exact check on (2/3)^(-4) = 81/16
  const exactNeg = evaluateExpression(cases[6].expression);
  assert.ok(exactNeg && exactNeg.kind === 'rational');
  assert.equal(exactNeg.value.n, 81);
  assert.equal(exactNeg.value.d, 16);

  // Tiny check: (1/5)^10 stays rational 1/9765625 (exact!) and (1/5)^15 stays non-zero
  const exactTiny = evaluateExpression(cases[5].expression);
  assert.ok(exactTiny && exactTiny.kind === 'rational');
  assert.equal(exactTiny.value.n, 1);
  assert.equal(exactTiny.value.d, 9765625);

  const veryTinyQ = makeFracPowerQ(
    [{ id: 'nt', type: 'number', value: '2' }],
    [{ id: 'dt', type: 'number', value: '5' }],
    [{ id: 'et', type: 'number', value: '21' }]
  );
  const veryTinyGen = generateSingleQuestion(veryTinyQ, 1, 5, rng);
  assert.equal(veryTinyGen.evaluationStatus, 'exact');
  assert.notEqual(veryTinyGen.correctLabel, '0');
  assert.equal(new Set(veryTinyGen.options.map((o) => o.label)).size, 5);

  // Parametric (A/B)^C across wide random ranges (2..18)^(2..18)
  const paramQ = makeFracPowerQ(
    [createSlotNode('A', { min: 2, max: 18, allowZero: false })],
    [createSlotNode('B', { min: 2, max: 18, allowZero: false })],
    [createSlotNode('C', { min: 2, max: 18, allowZero: false })]
  );
  for (let i = 0; i < 40; i += 1) {
    const gen = generateSingleQuestion(paramQ, 1, 5, rng);
    assert.equal(gen.evaluationStatus, 'exact');
    assert.equal(gen.options.length, 5);
    assert.equal(gen.options.filter((o) => o.isCorrect).length, 1);
    assert.equal(new Set(gen.options.map((o) => o.label)).size, 5);
  }
});


