import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../types/exam';
import {
  createDefaultQuestionFigure,
  GEOMETRY_CATALOG,
  normalizeQuestionFigure,
} from './geometryCatalog';
import {
  buildFigureOptions,
  buildRandomParamConfigsForFigure,
  evaluateFigureFormula,
  getFigureFormulas,
  isFigureEvaluatable,
  parseDimensionNumber,
  resolveFigureParams,
} from './geometryEval';
import { generateSingleQuestion, isQuestionEvaluatable } from './mathEngine';
import { createSeededRng } from './prng';

test('parseDimensionNumber extracts positive numbers with optional units and rejects symbols', () => {
  assert.equal(parseDimensionNumber('5'), 5);
  assert.equal(parseDimensionNumber('12 cm'), 12);
  assert.equal(parseDimensionNumber('4.5 m'), 4.5);
  assert.equal(parseDimensionNumber('3,25 mm'), 3.25);
  assert.equal(parseDimensionNumber('60°'), 60);
  assert.equal(parseDimensionNumber('r'), null);
  assert.equal(parseDimensionNumber('?'), null);
  assert.equal(parseDimensionNumber(''), null);
  assert.equal(parseDimensionNumber('0 cm'), null);
  assert.equal(parseDimensionNumber('-4 cm'), null);
});

test('all 20 catalog figures evaluate every supported formula with distinct options', () => {
  const rng = createSeededRng('GEOM_EVAL_ALL');
  for (const def of GEOMETRY_CATALOG) {
    const base = createDefaultQuestionFigure(def.id);
    const randomized = buildRandomParamConfigsForFigure({ ...base, unit: 'cm' });
    const formulas = getFigureFormulas(def.id);
    assert.ok(formulas.length >= 1, `${def.id} must have at least one formula`);

    for (const f of formulas) {
      const figForFormula = buildRandomParamConfigsForFigure({
        ...randomized,
        evaluateMetric: f.id,
        unit: 'cm',
      });
      assert.equal(isFigureEvaluatable(figForFormula), true, `${def.id}.${f.id} should be evaluatable`);
      const resolved = resolveFigureParams(figForFormula, rng);
      const opts = buildFigureOptions(resolved.figure, 4, rng, resolved.values);
      assert.ok(opts, `${def.id}.${f.id} failed to build options`);
      assert.equal(opts.metricId, f.id);
      assert.equal(opts.distractors.length, 4);
      const allLabels = new Set([opts.correctLabel, ...opts.distractors]);
      assert.equal(allLabels.size, 5, `${def.id}.${f.id} produced duplicate options: ${Array.from(allLabels).join(', ')}`);
      const expectedUnit = f.unitPower === 1 ? 'cm' : f.unitPower === 2 ? 'cm²' : 'cm³';
      assert.ok(opts.correctLabel.endsWith(expectedUnit), `${def.id}.${f.id} missing unit ${expectedUnit} in "${opts.correctLabel}"`);
    }
  }
});

test('cylinder exactPi and decimal formulas match textbook math exactly', () => {
  const cyl = createDefaultQuestionFigure('cylinder');
  cyl.labels = { r: '5 cm', h: '12 cm' };
  cyl.unit = 'cm';
  cyl.evaluateMetric = 'volume';
  cyl.piMode = 'exactPi';

  const rng = createSeededRng('CYL_EXACT');
  const exactOpts = buildFigureOptions(cyl, 3, rng);
  assert.ok(exactOpts);
  assert.equal(exactOpts.correctLabel, '300π cm³');
  assert.ok(Math.abs(exactOpts.value - 300 * Math.PI) < 1e-9);

  const decOpts = buildFigureOptions({ ...cyl, piMode: 'decimal' }, 3, rng);
  assert.ok(decOpts);
  assert.equal(decOpts.correctLabel, '942.48 cm³');
});

test('right-triangle hypotenuse keeps unknown c hidden as ? and computes exact Pythagorean value', () => {
  const tri = createDefaultQuestionFigure('right-triangle');
  tri.labels = { b: '3 cm', h: '4 cm', c: '5 cm' };
  tri.unit = 'cm';
  tri.evaluateMetric = 'hypotenuse';

  const rng = createSeededRng('PYTHAG');
  const resolved = resolveFigureParams(tri, rng);
  assert.equal(resolved.figure.labels.c, '?');
  const ev = evaluateFigureFormula(resolved.figure, 'hypotenuse', resolved.values);
  assert.ok(ev);
  assert.equal(ev.value, 5);
});

test('random figure params never draw 1, honor bounds/parity, and enforce trapezoid B > b and rhombus D > d', () => {
  const trap = {
    ...createDefaultQuestionFigure('trapezoid'),
    unit: 'm' as const,
    paramConfigs: {
      B: { mode: 'random' as const, min: 1, max: 14, parity: 'even' as const },
      b: { mode: 'random' as const, min: 1, max: 10, parity: 'even' as const },
      h: { mode: 'random' as const, min: 1, max: 8, parity: 'odd' as const },
    },
  };

  for (let i = 0; i < 60; i += 1) {
    const rng = createSeededRng(`TRAP_SEED_${i}`);
    const res = resolveFigureParams(trap, rng);
    const { B, b, h } = res.values;
    assert.ok(B !== 1 && b !== 1 && h !== 1, 'Random figure value must never be 1');
    assert.ok(B > b, `Expected B > b, got B=${B}, b=${b}`);
    assert.equal(B % 2, 0);
    assert.equal(b % 2, 0);
    assert.equal(h % 2, 1);
    assert.ok(res.figure.labels.B.endsWith(' m'));
  }
});

test('generateSingleQuestion evaluates figure-only questions deterministically per version', () => {
  const fig = buildRandomParamConfigsForFigure({
    ...createDefaultQuestionFigure('cube'),
    unit: 'cm',
    evaluateMetric: 'volume',
  });
  const q: Question = {
    id: 'q_fig_1',
    statement: 'Calcula el volumen del cubo.',
    expression: [],
    figure: fig,
    points: 2,
    workSpaceLines: 2,
    answerMode: 'auto',
    manualOptions: [],
    manualCorrect: 'A',
    teacherNote: '',
  };

  assert.equal(isQuestionEvaluatable(q), true);

  const g1 = generateSingleQuestion(q, 1, 4, createSeededRng('SAME_SEED'));
  const g1Repeat = generateSingleQuestion(q, 1, 4, createSeededRng('SAME_SEED'));
  assert.equal(g1.evaluationStatus, 'exact');
  assert.equal(g1.options.length, 4);
  assert.equal(g1.correctLabel, g1Repeat.correctLabel);
  assert.equal(g1.figure?.labels.a, g1Repeat.figure?.labels.a);
  assert.equal(g1.evaluatedFigureFormula?.metricLabel, 'Volumen');
  assert.equal(g1.evaluatedFigureFormula?.formulaText, 'V = a³');
  assert.ok(g1.correctLabel.endsWith('cm³'));
  assert.ok(g1.options.filter((o) => o.isCorrect).length === 1);
});

test('normalizeQuestionFigure preserves random paramConfigs, unit, evaluateMetric, and piMode while filtering 1', () => {
  const normalized = normalizeQuestionFigure({
    id: 'cylinder',
    labels: { r: 'r', h: 'h' },
    unit: 'm',
    evaluateMetric: 'surfaceArea',
    piMode: 'exactPi',
    paramConfigs: {
      r: { mode: 'random', min: 2, max: 8, parity: 'even', allowedValues: [1, 2, 4, 6] },
      h: { mode: 'fixed' },
    },
  });
  assert.ok(normalized);
  assert.equal(normalized.unit, 'm');
  assert.equal(normalized.evaluateMetric, 'surfaceArea');
  assert.equal(normalized.piMode, 'exactPi');
  assert.deepEqual(normalized.paramConfigs?.r?.allowedValues, [2, 4, 6]);
  assert.equal(normalized.paramConfigs?.r?.parity, 'even');
  assert.equal(normalized.paramConfigs?.h?.mode, 'fixed');
});
