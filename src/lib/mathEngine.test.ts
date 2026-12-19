import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankExam, createBlankQuestion } from './storage';
import {
  createDerivativeNode,
  createFractionNode,
  createIntegralNode,
  createSlotNode,
  createSumNode,
  substituteSlots,
} from './mathAst';
import {
  buildCandidatePool,
  evaluateExpression,
  factorial,
  generateExamVersions,
  isExpressionEvaluatable,
  solveSlots,
} from './mathEngine';
import { createSeededRng } from './prng';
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
