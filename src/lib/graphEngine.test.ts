import assert from 'node:assert/strict';
import test from 'node:test';
import {
  approximateDefiniteIntegral,
  approximateDerivative,
  buildGraphScene,
  createBlankGraph,
  createGraphFromPreset,
  evaluateGraphExpression,
  findCurveIntersections,
  getGraphBlockHeightMm,
  GRAPH_PRESETS,
  GRAPH_VIEWBOX_H,
  GRAPH_VIEWBOX_W,
  isValidGraphExpression,
  normalizeQuestionGraph,
} from './graphEngine';

test('evaluateGraphExpression supports basic ops, implicit mul, prefixes, and constants', () => {
  assert.equal(evaluateGraphExpression('2x + 1', 3), 7);
  assert.equal(evaluateGraphExpression('y = x^2 - 4', 2), 0);
  assert.equal(evaluateGraphExpression('f(x) = 3(x + 1)', 4), 15);
  assert.equal(evaluateGraphExpression('-x^2', 3), -9);
  assert.equal(evaluateGraphExpression('(-x)^2', 3), 9);
  assert.ok(Math.abs((evaluateGraphExpression('sin(pi / 2)', 0) ?? 0) - 1) < 1e-9);
  assert.ok(Math.abs((evaluateGraphExpression('sen(0)', 0) ?? 99) - 0) < 1e-9);
  assert.ok(Math.abs((evaluateGraphExpression('cos(pi)', 0) ?? 0) + 1) < 1e-9);
  assert.ok(Math.abs((evaluateGraphExpression('ln(e^2)', 0) ?? 0) - 2) < 1e-9);
  assert.ok(Math.abs((evaluateGraphExpression('log(100)', 0) ?? 0) - 2) < 1e-9);
  assert.ok(Math.abs((evaluateGraphExpression('exp(0)', 0) ?? 0) - 1) < 1e-9);
  assert.ok(Math.abs((evaluateGraphExpression('sqrt(9)', 0) ?? 0) - 3) < 1e-9);
  assert.ok(Math.abs((evaluateGraphExpression('√16', 0) ?? 0) - 4) < 1e-9);
  assert.equal(evaluateGraphExpression('|x - 5|', 2), 3);
  assert.equal(evaluateGraphExpression('1/x', 0), null);
  assert.equal(evaluateGraphExpression('sqrt(x)', -4), null);
  assert.equal(evaluateGraphExpression('ln(x)', 0), null);
});

test('isValidGraphExpression rejects malformed or unsafe strings', () => {
  assert.equal(isValidGraphExpression('x^2 + 2x - 1'), true);
  assert.equal(isValidGraphExpression('sin(x)'), true);
  assert.equal(isValidGraphExpression('1/x'), true);
  assert.equal(isValidGraphExpression(''), false);
  assert.equal(isValidGraphExpression('2 + * 3'), false);
  assert.equal(isValidGraphExpression('window.alert(1)'), false);
  assert.equal(isValidGraphExpression('x + (2'), false);
  assert.equal(isValidGraphExpression('foo(x)'), false);
});

test('calculus helpers compute accurate derivatives, integrals, and intersections', () => {
  // f(x) = x^2 - 2 -> f'(1) = 2
  const d = approximateDerivative('x^2 - 2', 1);
  assert.ok(d !== null && Math.abs(d - 2) < 1e-4);

  // ∫[0,3] x^2 dx = 9
  const area = approximateDefiniteIntegral('x^2', 0, 3);
  assert.ok(area !== null && Math.abs(area - 9) < 1e-4);

  // ∫[0,pi] sin(x) dx = 2
  const sinArea = approximateDefiniteIntegral('sin(x)', 0, Math.PI);
  assert.ok(sinArea !== null && Math.abs(sinArea - 2) < 1e-3);

  // Intersection of y = x + 1 and y = -x + 3 is (1, 2)
  const hits = findCurveIntersections('x + 1', '-x + 3', -4, 5);
  assert.equal(hits.length, 1);
  assert.ok(Math.abs(hits[0].x - 1) < 1e-3);
  assert.ok(Math.abs(hits[0].y - 2) < 1e-3);
});

test('hyperbola 1/x splits across vertical asymptote without spike lines', () => {
  const g = createGraphFromPreset('hyperbola');
  const scene = buildGraphScene(g);
  const polylines = scene.primitives.filter((p) => p.kind === 'polyline');
  assert.ok(polylines.length >= 2, 'Expected at least 2 disjoint branches for 1/x');
});

test('all 12 built-in graph presets produce valid finite scenes in viewBox bounds', () => {
  assert.equal(GRAPH_PRESETS.length, 12);
  for (const preset of GRAPH_PRESETS) {
    const scene = buildGraphScene(preset.graph);
    assert.equal(scene.width, GRAPH_VIEWBOX_W);
    assert.equal(scene.height, GRAPH_VIEWBOX_H);
    assert.ok(scene.primitives.length > 5, `Preset ${preset.id} should render primitives`);
    for (const prim of scene.primitives) {
      if (prim.kind === 'polyline' || prim.kind === 'polygon') {
        for (const pt of prim.points) {
          assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y), `Non-finite point in ${preset.id}`);
        }
      } else if (prim.kind === 'line') {
        assert.ok(
          Number.isFinite(prim.x1) &&
            Number.isFinite(prim.y1) &&
            Number.isFinite(prim.x2) &&
            Number.isFinite(prim.y2),
          `Non-finite line in ${preset.id}`
        );
      } else if (prim.kind === 'circle') {
        assert.ok(Number.isFinite(prim.cx) && Number.isFinite(prim.cy) && Number.isFinite(prim.r));
      }
    }
  }
});

test('area-under-curve, tangent-line, system-linear, and limit-hole presets emit expected overlays', () => {
  const areaScene = buildGraphScene(createGraphFromPreset('area-under-curve'));
  assert.ok(areaScene.primitives.some((p) => p.kind === 'polygon' && p.fill === '#E2E8F0'));

  const tangentScene = buildGraphScene(createGraphFromPreset('tangent-line'));
  assert.ok(tangentScene.primitives.some((p) => p.kind === 'polyline' && p.dashed && p.stroke === '#1D3557'));
  assert.ok(tangentScene.primitives.some((p) => p.kind === 'circle' && p.fill === '#1D3557'));

  const sysScene = buildGraphScene(createGraphFromPreset('system-linear'));
  assert.ok(sysScene.primitives.some((p) => p.kind === 'circle' && p.fill === '#1D3557'));

  const holeScene = buildGraphScene(createGraphFromPreset('limit-hole'));
  assert.ok(holeScene.primitives.some((p) => p.kind === 'circle' && p.fill === '#FFFFFF'));
  assert.ok(holeScene.primitives.some((p) => p.kind === 'circle' && p.fill === '#18181B'));
});

test('normalizeQuestionGraph sanitizes invalid data and getGraphBlockHeightMm scales by size', () => {
  assert.equal(normalizeQuestionGraph(null), undefined);
  assert.equal(normalizeQuestionGraph({}), undefined);

  const normalized = normalizeQuestionGraph({
    curves: [{ id: 'c1', expression: 'x^2', style: 'dashed', color: 'navy' }],
    xMin: 10,
    xMax: -5,
    yMin: 2,
    yMax: 2,
    xStep: 0,
    yStep: -1,
    size: 'lg',
    align: 'left',
  });
  assert.ok(normalized);
  assert.ok(normalized.xMax > normalized.xMin);
  assert.ok(normalized.yMax > normalized.yMin);
  assert.ok(normalized.xStep >= 0.1);
  assert.ok(normalized.yStep >= 0.1);
  assert.equal(normalized.size, 'lg');
  assert.equal(normalized.align, 'left');

  const base = createBlankGraph();
  assert.equal(getGraphBlockHeightMm(undefined), 0);
  const sm = { ...base, size: 'sm' as const };
  const md = { ...base, size: 'md' as const };
  const lg = { ...base, size: 'lg' as const };
  assert.ok(getGraphBlockHeightMm(sm) < getGraphBlockHeightMm(md));
  assert.ok(getGraphBlockHeightMm(md) < getGraphBlockHeightMm(lg));
  assert.ok(getGraphBlockHeightMm({ ...md, caption: 'Gráfica 1' }) > getGraphBlockHeightMm(md));
});

test('vertical line equations x = c validate, intersect slanted lines, and render in scene', () => {
  assert.equal(isValidGraphExpression('x = 3'), true);
  assert.equal(isValidGraphExpression('x = -2.5'), true);
  assert.equal(isValidGraphExpression('x = x + 1'), false);

  const hits = findCurveIntersections('x = 3', '2*x - 1', -5, 5);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].x, 3);
  assert.equal(hits[0].y, 5);

  const scene = buildGraphScene({
    curves: [
      { id: 'c1', expression: 'x = 3', style: 'solid', color: 'black' },
      { id: 'c2', expression: '2*x - 1', style: 'dashed', color: 'navy' },
    ],
    xMin: -2,
    xMax: 6,
    yMin: -2,
    yMax: 8,
    xStep: 1,
    yStep: 2,
    autoIntersections: true,
    size: 'md',
    align: 'center',
  });
  assert.ok(scene.primitives.some((p) => p.kind === 'polyline' && p.points.length === 2));
  assert.ok(scene.primitives.some((p) => p.kind === 'circle' && p.fill === '#1D3557'));
});

