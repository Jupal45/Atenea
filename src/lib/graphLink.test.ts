import assert from 'node:assert/strict';
import test from 'node:test';
import type { MathNode, Question } from '../types/exam';
import {
  astToGraphExpression,
  buildSlotLabelMap,
  computeAutoFitBounds,
  deriveGraphSyncFromExpression,
  describeExpressionGraphLink,
  isGraphLinkedToSlots,
  isValidLinkedGraphExpression,
  resolveQuestionGraph,
  substituteSlotsInGraphExpression,
  substituteSlotsInGraphLabel,
} from './graphLink';
import { createIntegralNode, createPowerNode, createSlotNode } from './mathAst';
import { generateSingleQuestion } from './mathEngine';
import { normalizeQuestionGraph } from './graphEngine';
import { createSeededRng } from './prng';

test('astToGraphExpression converts structural math AST while keeping slot labels', () => {
  const slotA = createSlotNode('A');
  const slotB = createSlotNode('B');
  const expr: MathNode[] = [
    slotA,
    {
      id: 'p1',
      type: 'power',
      base: [{ id: 'vx', type: 'var', symbol: 'x' }],
      exp: [{ id: 'n2', type: 'number', value: '2' }],
    },
    { id: 'op1', type: 'op', symbol: '+' },
    slotB,
  ];
  assert.equal(astToGraphExpression(expr, 'x'), 'A*x^2 + B');
});

test('substituteSlotsInGraphExpression wraps negative numbers and preserves math functions', () => {
  assert.equal(
    substituteSlotsInGraphExpression('A*x^2 + B*sin(x) + abs(x)', { A: -3, B: 2 }),
    '(-3)*x^2 + 2*sin(x) + abs(x)'
  );
  // Does not touch L1 or lowercase variables
  assert.equal(
    substituteSlotsInGraphExpression('A + x + e', { A: 5, E: 9 }),
    '5 + x + e'
  );
  // Handles repeated and adjacent tokens without regex lookbehind
  assert.equal(
    substituteSlotsInGraphExpression('A*A + A*B', { A: -2, B: 3 }),
    '(-2)*(-2) + (-2)*3'
  );
  assert.equal(
    substituteSlotsInGraphLabel('L₁: y = L*x + A', { L: 4, A: 2 }),
    'L₁: y = 4x + 2'
  );
  assert.equal(isGraphLinkedToSlots({
    curves: [{ id: 'c1', expression: 'x^2', label: 'L₁', style: 'solid', color: 'black' }],
    xMin: -5, xMax: 5, yMin: -5, yMax: 5, xStep: 1, yStep: 1, size: 'md', align: 'center',
  }, ['L']), false);
});

test('substituteSlotsInGraphLabel replaces placeholders and cleans formatting', () => {
  assert.equal(
    substituteSlotsInGraphLabel('f(x) = {A}x^2 + {B}', { A: 3, B: -4 }),
    'f(x) = 3x² − 4'
  );
  assert.equal(
    substituteSlotsInGraphLabel('L₁: y = A*x + B', { A: 2, B: 5 }),
    'L₁: y = 2x + 5'
  );
});

test('deriveGraphSyncFromExpression links definite integral limits A and B directly', () => {
  const intNode = createIntegralNode(true, []);
  assert.equal(intNode.type, 'integral');
  intNode.integrand = [
    createPowerNode(
      [{ id: 'vx', type: 'var', symbol: 'x' }],
      [{ id: 'n2', type: 'number', value: '2' }]
    ),
  ];

  const desc = describeExpressionGraphLink([intNode]);
  assert.ok(desc);
  assert.equal(desc.kind, 'integral');
  assert.match(desc.label, /A/);
  assert.match(desc.label, /B/);

  const synced = deriveGraphSyncFromExpression([intNode]);
  assert.ok(synced);
  assert.equal(synced.graph.curves[0].expression, 'x^2');
  assert.equal(synced.graph.shadedArea?.aSlot, 'A');
  assert.equal(synced.graph.shadedArea?.bSlot, 'B');
  assert.equal(synced.graph.autoFitBounds, true);
  assert.equal(synced.graph.syncWithExpression, true);
  assert.equal(isGraphLinkedToSlots(synced.graph, ['A', 'B']), true);
});

test('generateSingleQuestion resolves linked integral graph bounds uniquely per version', () => {
  const intNode = createIntegralNode(true, []);
  assert.equal(intNode.type, 'integral');
  intNode.integrand = [
    createSlotNode('C', { min: 2, max: 4, allowZero: false, allowNegative: false, parity: 'any', relations: [] }),
    { id: 'vx', type: 'var', symbol: 'x' },
  ];

  const synced = deriveGraphSyncFromExpression([intNode])!;
  const question: Question = {
    id: 'q_int_test',
    statement: 'Calcula la integral definida:',
    expression: [intNode],
    graph: synced.graph,
    points: 2,
    workSpaceLines: 2,
    answerMode: 'auto',
    manualOptions: [],
    manualCorrect: 'A',
    teacherNote: '',
  };

  const q1 = generateSingleQuestion(question, 1, 4, createSeededRng('SEED_V1'));
  const q2 = generateSingleQuestion(question, 1, 4, createSeededRng('SEED_V2'));

  assert.ok(q1.graph?.shadedArea);
  assert.ok(q2.graph?.shadedArea);

  const map1 = buildSlotLabelMap(question.expression, q1.slotValues);
  const map2 = buildSlotLabelMap(question.expression, q2.slotValues);

  assert.equal(q1.graph.shadedArea.a, map1.A);
  assert.equal(q1.graph.shadedArea.b, map1.B);
  assert.equal(q1.graph.curves[0].expression, `${map1.C}*x`);
  assert.ok(q1.graph.xMin <= map1.A && q1.graph.xMax >= map1.B);
  assert.ok(q1.graph.curves[0].label?.includes(String(map1.C)));

  assert.equal(q2.graph.shadedArea.a, map2.A);
  assert.equal(q2.graph.shadedArea.b, map2.B);
  assert.equal(q2.graph.curves[0].expression, `${map2.C}*x`);
});

test('deriveGraphSyncFromExpression connects 2x2 linear systems and marks intersections', () => {
  const sys: MathNode = {
    id: 'sys1',
    type: 'system',
    eq1: [
      createSlotNode('A', { min: 2, max: 4, allowZero: false, allowNegative: false, parity: 'any', relations: [] }),
      { id: 'x1', type: 'var', symbol: 'x' },
      { id: 'p1', type: 'op', symbol: '+' },
      { id: 'y1', type: 'var', symbol: 'y' },
      { id: 'e1', type: 'op', symbol: '=' },
      createSlotNode('B', { min: 4, max: 8, allowZero: false, allowNegative: false, parity: 'any', relations: [] }),
    ],
    eq2: [
      { id: 'y2', type: 'var', symbol: 'y' },
      { id: 'e2', type: 'op', symbol: '=' },
      { id: 'x2', type: 'var', symbol: 'x' },
      { id: 'p2', type: 'op', symbol: '+' },
      { id: 'n1', type: 'number', value: '1' },
    ],
  };

  const synced = deriveGraphSyncFromExpression([sys]);
  assert.ok(synced);
  assert.equal(synced.graph.curves.length, 2);
  assert.equal(synced.graph.autoIntersections, true);

  const resolved = resolveQuestionGraph(synced.graph, { A: 2, B: 7 }, [sys]);
  assert.ok(resolved);
  assert.ok(resolved.curves[0].expression.includes('2'));
  assert.ok(resolved.curves[0].expression.includes('7'));
});

test('isValidLinkedGraphExpression validates expressions containing slot labels', () => {
  assert.equal(isValidLinkedGraphExpression('A*x^2 + B', ['A', 'B']), true);
  assert.equal(isValidLinkedGraphExpression('A*x^2 + B', []), false);
  assert.equal(isValidLinkedGraphExpression('A* + *B', ['A', 'B']), false);
});

test('computeAutoFitBounds frames shaded integral bounds cleanly with positive y range', () => {
  const bounds = computeAutoFitBounds({
    curves: [{ id: 'c1', expression: 'x^2', style: 'solid', color: 'black' }],
    xMin: -5,
    xMax: 5,
    yMin: -5,
    yMax: 5,
    xStep: 1,
    yStep: 1,
    shadedArea: { curveIndex: 0, a: 2, b: 6 },
    size: 'md',
    align: 'center',
  });
  assert.ok(bounds.xMin < 2);
  assert.ok(bounds.xMax > 6);
  assert.ok(bounds.yMax >= 36);
  assert.ok(bounds.yMin <= 0);
});

test('normalizeQuestionGraph preserves variable binding and autoFit/sync fields', () => {
  const normalized = normalizeQuestionGraph({
    curves: [{ id: 'c1', expression: 'A*x', style: 'solid', color: 'black' }],
    xMin: -5,
    xMax: 5,
    yMin: -5,
    yMax: 5,
    xStep: 1,
    yStep: 1,
    shadedArea: { curveIndex: 0, a: 0, b: 4, aSlot: 'A', bSlot: 'B' },
    tangentLine: { curveIndex: 0, x0: 1, x0Slot: 'A' },
    points: [{ id: 'p1', x: 1, xSlot: 'A', ySlot: 'B', hollow: true }],
    autoFitBounds: true,
    syncWithExpression: true,
    size: 'md',
    align: 'center',
  });
  assert.ok(normalized);
  assert.equal(normalized.shadedArea?.aSlot, 'A');
  assert.equal(normalized.shadedArea?.bSlot, 'B');
  assert.equal(normalized.tangentLine?.x0Slot, 'A');
  assert.equal(normalized.points?.[0].xSlot, 'A');
  assert.equal(normalized.points?.[0].ySlot, 'B');
  assert.equal(normalized.autoFitBounds, true);
  assert.equal(normalized.syncWithExpression, true);
});
