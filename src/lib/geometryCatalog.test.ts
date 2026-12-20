import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFigureScene,
  createDefaultQuestionFigure,
  FIGURE_VIEWBOX_H,
  FIGURE_VIEWBOX_W,
  GEOMETRY_CATALOG,
  getFigureBlockHeightMm,
  normalizeQuestionFigure,
} from './geometryCatalog';

test('catalog contains both 2D and 3D figures with unique ids', () => {
  const ids = new Set<string>();
  let count2d = 0;
  let count3d = 0;
  for (const def of GEOMETRY_CATALOG) {
    assert.equal(ids.has(def.id), false, `Duplicate figure id: ${def.id}`);
    ids.add(def.id);
    if (def.dimension === '2d') count2d += 1;
    if (def.dimension === '3d') count3d += 1;
    assert.ok(def.name.trim().length > 0);
    assert.ok(def.formulaHint.trim().length > 0);
    assert.ok(def.params.length >= 1);
  }
  assert.ok(count2d >= 10, `Expected >= 10 2D figures, got ${count2d}`);
  assert.ok(count3d >= 8, `Expected >= 8 3D figures, got ${count3d}`);
});

test('every catalog figure generates a valid finite vector scene inside bounds', () => {
  for (const def of GEOMETRY_CATALOG) {
    const fig = createDefaultQuestionFigure(def.id);
    const scene = buildFigureScene(fig);
    assert.equal(scene.width, FIGURE_VIEWBOX_W);
    assert.equal(scene.height, FIGURE_VIEWBOX_H);
    assert.ok(scene.primitives.length >= 2, `Figure ${def.id} has too few primitives`);

    for (const prim of scene.primitives) {
      if (prim.kind === 'polygon') {
        for (const pt of prim.points) {
          assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y), `${def.id} non-finite polygon point`);
          assert.ok(pt.x >= -5 && pt.x <= FIGURE_VIEWBOX_W + 5, `${def.id} polygon x out of bounds: ${pt.x}`);
          assert.ok(pt.y >= -5 && pt.y <= FIGURE_VIEWBOX_H + 5, `${def.id} polygon y out of bounds: ${pt.y}`);
        }
      } else if (prim.kind === 'line') {
        assert.ok(Number.isFinite(prim.x1) && Number.isFinite(prim.y1));
        assert.ok(Number.isFinite(prim.x2) && Number.isFinite(prim.y2));
      } else if (prim.kind === 'circle') {
        assert.ok(Number.isFinite(prim.cx) && Number.isFinite(prim.cy) && prim.r > 0);
      } else if (prim.kind === 'path') {
        assert.ok(Number.isFinite(prim.start.x) && Number.isFinite(prim.start.y));
        for (const seg of prim.cubics) {
          assert.equal(seg.length, 6);
          for (const v of seg) {
            assert.ok(Number.isFinite(v), `${def.id} non-finite cubic coordinate`);
          }
        }
      } else if (prim.kind === 'text') {
        assert.ok(Number.isFinite(prim.x) && Number.isFinite(prim.y));
        assert.ok(prim.text.length > 0);
      }
    }
  }
});

test('custom labels, hidden labels, and unshaded option behave properly', () => {
  const fig = createDefaultQuestionFigure('cylinder');
  fig.labels.r = '5 cm';
  fig.labels.h = '12 cm';
  const sceneWithLabels = buildFigureScene(fig);
  const texts = sceneWithLabels.primitives.filter((p) => p.kind === 'text').map((p) => p.text);
  assert.deepEqual(texts.sort(), ['12 cm', '5 cm']);

  const hidden = buildFigureScene({ ...fig, showLabels: false });
  assert.equal(hidden.primitives.filter((p) => p.kind === 'text').length, 0);

  const clearedOne = buildFigureScene({ ...fig, labels: { r: '', h: '12 cm' } });
  const clearedTexts = clearedOne.primitives.filter((p) => p.kind === 'text').map((p) => p.text);
  assert.deepEqual(clearedTexts, ['12 cm']);

  // All filled shape primitives must use pure white (#FFFFFF)
  const filledShapes = sceneWithLabels.primitives.filter(
    (p): p is Extract<typeof p, { kind: 'polygon' | 'path' }> =>
      (p.kind === 'polygon' || p.kind === 'path') && Boolean(p.fill)
  );
  assert.ok(filledShapes.length > 0);
  for (const shape of filledShapes) {
    assert.equal(shape.fill, '#FFFFFF');
  }
});

test('normalizeQuestionFigure handles invalid inputs safely and getFigureBlockHeightMm scales by size', () => {
  assert.equal(normalizeQuestionFigure(null), undefined);
  assert.equal(normalizeQuestionFigure({ id: 'unknown-shape' }), undefined);

  const normalized = normalizeQuestionFigure({
    id: 'cone',
    labels: { r: '3 m', h: 123 },
    size: 'lg',
    align: 'left',
    caption: 'Cono circular recto',
  });
  assert.ok(normalized);
  assert.equal(normalized.id, 'cone');
  assert.equal(normalized.labels.r, '3 m');
  assert.equal(normalized.labels.h, 'h');
  assert.equal(normalized.labels.g, 'g');
  assert.equal(normalized.size, 'lg');
  assert.equal(normalized.align, 'left');
  assert.equal(normalized.showLabels, true);
  assert.equal(normalized.shaded, false);

  const sm = createDefaultQuestionFigure('cube');
  sm.size = 'sm';
  const md = { ...sm, size: 'md' as const };
  const lg = { ...sm, size: 'lg' as const };
  assert.equal(getFigureBlockHeightMm(undefined), 0);
  assert.ok(getFigureBlockHeightMm(sm) < getFigureBlockHeightMm(md));
  assert.ok(getFigureBlockHeightMm(md) < getFigureBlockHeightMm(lg));
  assert.ok(getFigureBlockHeightMm({ ...md, caption: 'Figura 1' }) > getFigureBlockHeightMm(md));
});
