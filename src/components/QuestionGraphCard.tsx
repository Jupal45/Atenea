import { useMemo, useState } from 'react';
import { Grid2X2, Link2, Plus, RefreshCw, Trash2, TrendingUp } from 'lucide-react';
import type {
  FigureAlign,
  FigureSize,
  GraphCurve,
  GraphPoint,
  MathNode,
  QuestionGraph,
} from '../types/exam';
import {
  approximateDefiniteIntegral,
  approximateDerivative,
  evaluateGraphExpression,
  extractVerticalLineExpr,
  findCurveIntersections,
  isValidGraphExpression,
} from '../lib/graphEngine';
import {
  canConvertGraphToSystem,
  deriveGraphSyncFromExpression,
  describeExpressionGraphLink,
  getAvailableSlotLabels,
  graphToSystemExpression,
  isGraphLinkedToSlots,
  isValidLinkedGraphExpression,
  resolveQuestionGraph,
  substituteSlotsInGraphExpression,
} from '../lib/graphLink';
import { QuestionGraphSvg } from './QuestionGraphSvg';

interface QuestionGraphCardProps {
  graph: QuestionGraph;
  expression?: MathNode[];
  sampleSlotLabelMap?: Record<string, number>;
  onRegenerateSample?: () => void;
  onChange: (next: QuestionGraph) => void;
  onApplyExpression?: (nextExpr: MathNode[], nextGraph?: QuestionGraph) => void;
  onOpenGallery: () => void;
  onRemove: () => void;
}

function fmtNum(val: number): string {
  if (Math.abs(val) < 1e-9) return '0';
  if (Math.abs(val - Math.round(val)) < 1e-4) return String(Math.round(val));
  return val.toFixed(2).replace(/\.?0+$/, '');
}

function makeSubId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function QuestionGraphCard({
  graph,
  expression = [],
  sampleSlotLabelMap = {},
  onRegenerateSample,
  onChange,
  onApplyExpression,
  onOpenGallery,
  onRemove,
}: QuestionGraphCardProps) {
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const update = (patch: Partial<QuestionGraph>) => onChange({ ...graph, ...patch });

  const availableLabels = useMemo(() => getAvailableSlotLabels(expression), [expression]);
  const linkDesc = useMemo(() => describeExpressionGraphLink(expression), [expression]);
  const isLinked = useMemo(
    () => isGraphLinkedToSlots(graph, availableLabels),
    [graph, availableLabels]
  );
  const canCreateSystem = useMemo(
    () => Boolean(onApplyExpression && canConvertGraphToSystem(graph, availableLabels)),
    [onApplyExpression, graph, availableLabels]
  );
  const hasSystemInExpr = useMemo(
    () => expression.some((n) => n.type === 'system'),
    [expression]
  );

  // Resolve graph with the active sample draw so the teacher sees exact version parity live
  const previewGraph = useMemo(
    () => resolveQuestionGraph(graph, sampleSlotLabelMap, expression) ?? graph,
    [graph, sampleSlotLabelMap, expression]
  );

  const handleSyncWithExpression = () => {
    const synced = deriveGraphSyncFromExpression(expression, graph);
    if (synced) {
      setSyncFeedback(null);
      onChange(synced.graph);
    } else {
      setSyncFeedback(
        linkDesc?.reason ?? 'No se pudo conectar la operación actual con la gráfica.'
      );
    }
  };

  const handleCreateSystemFromGraph = () => {
    if (!onApplyExpression) return;
    const nextExpr = graphToSystemExpression(graph, expression);
    if (!nextExpr) {
      setSyncFeedback(
        'Usa dos ecuaciones lineales válidas en x e y (sin potencias ni funciones trigonométricas) para convertirlas en sistema 2×2.'
      );
      return;
    }
    setSyncFeedback(null);
    const synced = deriveGraphSyncFromExpression(nextExpr, {
      ...graph,
      autoIntersections: true,
      autoFitBounds: true,
      syncWithExpression: true,
    });
    onApplyExpression(nextExpr, synced?.graph ?? { ...graph, syncWithExpression: true, autoIntersections: true, autoFitBounds: true });
  };

  const updateCurve = (idx: number, patch: Partial<GraphCurve>) => {
    const nextCurves = graph.curves.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    // Editing a curve manually disables automatic overwrite so custom edits persist
    update({ curves: nextCurves, syncWithExpression: false });
  };

  const addCurve = () => {
    if (graph.curves.length >= 4) return;
    const idx = graph.curves.length;
    const nextCurves: GraphCurve[] = [
      ...graph.curves,
      {
        id: makeSubId('c'),
        expression: idx === 1 ? '-x + 2' : idx === 2 ? '0.5*x^2' : 'sin(x)',
        label: `g${idx}(x)`,
        style: idx === 1 ? 'dashed' : 'solid',
        color: idx === 1 ? 'navy' : idx === 2 ? 'muted' : 'black',
      },
    ];
    update({ curves: nextCurves, syncWithExpression: false });
  };

  const removeCurve = (idx: number) => {
    if (graph.curves.length <= 1) return;
    const nextCurves = graph.curves.filter((_, i) => i !== idx);
    const maxIdx = Math.max(0, nextCurves.length - 1);
    const patch: Partial<QuestionGraph> = { curves: nextCurves, syncWithExpression: false };
    if (graph.shadedArea && graph.shadedArea.curveIndex > maxIdx) {
      patch.shadedArea = { ...graph.shadedArea, curveIndex: maxIdx };
    }
    if (graph.tangentLine && graph.tangentLine.curveIndex > maxIdx) {
      patch.tangentLine = { ...graph.tangentLine, curveIndex: maxIdx };
    }
    if (nextCurves.length < 2 && graph.autoIntersections) {
      patch.autoIntersections = false;
    }
    update(patch);
  };

  const addPoint = () => {
    const existing = graph.points ?? [];
    if (existing.length >= 12) return;
    const nextPts: GraphPoint[] = [
      ...existing,
      { id: makeSubId('p'), x: 0, label: '', hollow: false },
    ];
    update({ points: nextPts });
  };

  const updatePoint = (idx: number, patch: Partial<GraphPoint>) => {
    const existing = graph.points ?? [];
    update({ points: existing.map((pt, i) => (i === idx ? { ...pt, ...patch } : pt)) });
  };

  const removePoint = (idx: number) => {
    const existing = graph.points ?? [];
    const nextPts = existing.filter((_, i) => i !== idx);
    update({ points: nextPts.length > 0 ? nextPts : undefined });
  };

  const integralPreview = useMemo(() => {
    if (!previewGraph.shadedArea) return null;
    const curve = previewGraph.curves[previewGraph.shadedArea.curveIndex];
    if (!curve || !isValidGraphExpression(curve.expression)) return null;
    return approximateDefiniteIntegral(
      curve.expression,
      previewGraph.shadedArea.a,
      previewGraph.shadedArea.b
    );
  }, [previewGraph.curves, previewGraph.shadedArea]);

  const tangentPreview = useMemo(() => {
    if (!previewGraph.tangentLine) return null;
    const curve = previewGraph.curves[previewGraph.tangentLine.curveIndex];
    if (!curve || !isValidGraphExpression(curve.expression)) return null;
    const x0 = previewGraph.tangentLine.x0;
    const y0 = evaluateGraphExpression(curve.expression, x0);
    const m = approximateDerivative(curve.expression, x0);
    if (y0 === null || m === null) return null;
    const b = y0 - m * x0;
    const bSign = b >= 0 ? '+' : '−';
    const eqText =
      Math.abs(b) < 1e-4
        ? `y = ${fmtNum(m)}x`
        : `y = ${fmtNum(m)}x ${bSign} ${fmtNum(Math.abs(b))}`;
    return { x0, y0, m, eqText };
  }, [previewGraph.curves, previewGraph.tangentLine]);

  const intersectionsPreview = useMemo(() => {
    if (!previewGraph.autoIntersections || previewGraph.curves.length < 2) return [];
    const c0 = previewGraph.curves[0];
    const c1 = previewGraph.curves[1];
    if (!isValidGraphExpression(c0.expression) || !isValidGraphExpression(c1.expression)) {
      return [];
    }
    return findCurveIntersections(
      c0.expression,
      c1.expression,
      previewGraph.xMin,
      previewGraph.xMax
    );
  }, [previewGraph.autoIntersections, previewGraph.curves, previewGraph.xMin, previewGraph.xMax]);

  const parseNumInput = (raw: string, fallback: number): number => {
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  };

  const sampleEntries = availableLabels
    .filter((lbl) => lbl in sampleSlotLabelMap)
    .map((lbl) => `${lbl} = ${fmtNum(sampleSlotLabelMap[lbl])}`);

  const activeShaded = graph.shadedArea;
  const effectiveShaded = previewGraph.shadedArea;
  const activeTangent = graph.tangentLine;
  const autoBounds = Boolean(graph.autoFitBounds);

  return (
    <div className="app-panel p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#1D3557] dark:text-zinc-300" />
          <span className="text-xs font-semibold text-[#18181B] dark:text-white">
            Gráfica cartesiana
          </span>
          {isLinked && (
            <span className="text-[10px] font-medium text-[#1D3557] dark:text-zinc-300 inline-flex items-center gap-1">
              <Link2 className="w-3 h-3" />
              <span>Vinculada a la operación</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenGallery}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors"
          >
            <Grid2X2 className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
            <span>Cambiar plantilla</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#71717A] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 hover:border-[#FECACA] dark:hover:border-red-500/40 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
            <span>Quitar</span>
          </button>
        </div>
      </div>

      {/* Expression & Variable Linking Panel */}
      {(linkDesc || canCreateSystem) && (
        <div className="app-card p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#18181B] dark:text-white flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
                <span>Conexión con la operación y sistemas</span>
              </div>
              {availableLabels.length > 0 ? (
                <p className="mt-0.5 text-[11px] text-[#52525B] dark:text-zinc-300 tabular-nums">
                  Variables detectadas:{' '}
                  <span className="font-mono font-medium text-[#1D3557] dark:text-zinc-200">
                    {availableLabels.join(', ')}
                  </span>
                  {sampleEntries.length > 0 && (
                    <span className="text-[#71717A] dark:text-zinc-400">
                      {' '}
                      · Ejemplo actual: {sampleEntries.join(', ')}
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-zinc-400">
                  {linkDesc
                    ? 'Sincroniza las rectas del sistema de ecuaciones o enlaza variables si las agregas.'
                    : 'Convierte estas 2 rectas en un sistema 2×2 evaluable automáticamente.'}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canCreateSystem && (
                <button
                  type="button"
                  onClick={handleCreateSystemFromGraph}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    !linkDesc
                      ? 'bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white hover:bg-[#142640] dark:hover:bg-[#323238]'
                      : 'app-panel text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  <span>
                    {hasSystemInExpr
                      ? 'Actualizar sistema 2×2 desde gráfica'
                      : 'Crear sistema 2×2 desde esta gráfica'}
                  </span>
                </button>
              )}
              {linkDesc && (
                <button
                  type="button"
                  disabled={linkDesc.supported === false}
                  onClick={handleSyncWithExpression}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white text-[11px] font-medium hover:bg-[#142640] dark:hover:bg-[#323238] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Link2 className="w-3 h-3" />
                  <span>{linkDesc.label}</span>
                </button>
              )}
            </div>
          </div>

          {(linkDesc?.reason || syncFeedback) && (
            <p className="text-[11px] text-[#B45309] dark:text-amber-300">
              {syncFeedback || linkDesc?.reason}
            </p>
          )}

          {linkDesc && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-[#52525B] dark:text-zinc-300">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={Boolean(graph.syncWithExpression)}
                    disabled={linkDesc.supported === false}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const synced = deriveGraphSyncFromExpression(expression, graph);
                        if (synced) {
                          setSyncFeedback(null);
                          onChange(synced.graph);
                        } else {
                          setSyncFeedback(linkDesc.reason ?? 'No se pudo sincronizar la operación.');
                        }
                      } else {
                        update({ syncWithExpression: false });
                      }
                    }}
                    className="accent-[#1D3557] dark:accent-zinc-300"
                  />
                  <span>Sincronizar con la operación</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={autoBounds}
                    onChange={(e) => update({ autoFitBounds: e.target.checked })}
                    className="accent-[#1D3557] dark:accent-zinc-300"
                  />
                  <span>Auto-ajustar ejes por versión</span>
                </label>
              </div>
              {sampleEntries.length > 0 && onRegenerateSample && (
                <button
                  type="button"
                  onClick={onRegenerateSample}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D3557] dark:text-zinc-200 hover:underline underline-offset-2 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Probar otros valores</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Live Preview + Display Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-6 md:self-stretch bg-white dark:bg-[#0C0C0F] rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col items-center justify-center">
          <QuestionGraphSvg
            graph={previewGraph}
            className="w-full max-w-[300px] h-auto aspect-[4/3]"
          />
          {previewGraph.caption?.trim() && (
            <p className="mt-1.5 text-[11px] font-serif italic text-[#52525B] dark:text-zinc-400 text-center">
              {previewGraph.caption.trim()}
            </p>
          )}
          {isLinked && sampleEntries.length > 0 && (
            <p className="mt-2 text-[10px] font-mono text-[#71717A] dark:text-zinc-400 text-center tabular-nums">
              Vista previa con {sampleEntries.join(' · ')}
            </p>
          )}
        </div>

        <div className="md:col-span-6 space-y-3">
          {/* Axis bounds */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-medium text-[#52525B] dark:text-zinc-300">
                Rango y escala de los ejes
              </span>
              {autoBounds && (
                <span className="text-[10px] text-[#1D3557] dark:text-zinc-300 font-mono tabular-nums">
                  Auto: [{fmtNum(previewGraph.xMin)}, {fmtNum(previewGraph.xMax)}] × [{fmtNum(previewGraph.yMin)}, {fmtNum(previewGraph.yMax)}]
                </span>
              )}
            </div>
            <div className={`grid grid-cols-3 gap-2 ${autoBounds ? 'opacity-55' : ''}`}>
              <label className="text-[10px] text-[#71717A] dark:text-zinc-400 space-y-0.5">
                <span className="block">x mín</span>
                <input
                  type="number"
                  step="1"
                  disabled={autoBounds}
                  value={autoBounds ? previewGraph.xMin : graph.xMin}
                  onChange={(e) => {
                    const next = parseNumInput(e.target.value, graph.xMin);
                    if (next < graph.xMax) update({ xMin: next });
                  }}
                  className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums disabled:opacity-60"
                />
              </label>
              <label className="text-[10px] text-[#71717A] dark:text-zinc-400 space-y-0.5">
                <span className="block">x máx</span>
                <input
                  type="number"
                  step="1"
                  disabled={autoBounds}
                  value={autoBounds ? previewGraph.xMax : graph.xMax}
                  onChange={(e) => {
                    const next = parseNumInput(e.target.value, graph.xMax);
                    if (next > graph.xMin) update({ xMax: next });
                  }}
                  className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums disabled:opacity-60"
                />
              </label>
              <label className="text-[10px] text-[#71717A] dark:text-zinc-400 space-y-0.5">
                <span className="block">Paso x</span>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  disabled={autoBounds}
                  value={autoBounds ? previewGraph.xStep : graph.xStep}
                  onChange={(e) => {
                    const next = Math.max(0.1, parseNumInput(e.target.value, graph.xStep));
                    update({ xStep: next });
                  }}
                  className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums disabled:opacity-60"
                />
              </label>
              <label className="text-[10px] text-[#71717A] dark:text-zinc-400 space-y-0.5">
                <span className="block">y mín</span>
                <input
                  type="number"
                  step="1"
                  disabled={autoBounds}
                  value={autoBounds ? previewGraph.yMin : graph.yMin}
                  onChange={(e) => {
                    const next = parseNumInput(e.target.value, graph.yMin);
                    if (next < graph.yMax) update({ yMin: next });
                  }}
                  className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums disabled:opacity-60"
                />
              </label>
              <label className="text-[10px] text-[#71717A] dark:text-zinc-400 space-y-0.5">
                <span className="block">y máx</span>
                <input
                  type="number"
                  step="1"
                  disabled={autoBounds}
                  value={autoBounds ? previewGraph.yMax : graph.yMax}
                  onChange={(e) => {
                    const next = parseNumInput(e.target.value, graph.yMax);
                    if (next > graph.yMin) update({ yMax: next });
                  }}
                  className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums disabled:opacity-60"
                />
              </label>
              <label className="text-[10px] text-[#71717A] dark:text-zinc-400 space-y-0.5">
                <span className="block">Paso y</span>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  disabled={autoBounds}
                  value={autoBounds ? previewGraph.yStep : graph.yStep}
                  onChange={(e) => {
                    const next = Math.max(0.1, parseNumInput(e.target.value, graph.yStep));
                    update({ yStep: next });
                  }}
                  className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums disabled:opacity-60"
                />
              </label>
            </div>
          </div>

          {/* Size & Alignment */}
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div>
              <span className="block text-[10px] text-[#71717A] dark:text-zinc-400 mb-1">Tamaño en PDF</span>
              <div className="grid grid-cols-3 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {(
                  [
                    ['sm', 'Chico'],
                    ['md', 'Medio'],
                    ['lg', 'Grande'],
                  ] as Array<[FigureSize, string]>
                ).map(([sz, label]) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => update({ size: sz })}
                    className={`py-1 text-[10px] font-medium transition-colors ${
                      graph.size === sz
                        ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                        : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="block text-[10px] text-[#71717A] dark:text-zinc-400 mb-1">Alineación</span>
              <div className="grid grid-cols-2 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {(
                  [
                    ['left', 'Izquierda'],
                    ['center', 'Centro'],
                  ] as Array<[FigureAlign, string]>
                ).map(([al, label]) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => update({ align: al })}
                    className={`py-1 text-[10px] font-medium transition-colors ${
                      graph.align === al
                        ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                        : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Display toggles */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-[#52525B] dark:text-zinc-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={graph.showGrid !== false}
                onChange={(e) => update({ showGrid: e.target.checked })}
                className="accent-[#1D3557] dark:accent-zinc-300"
              />
              <span>Cuadrícula</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={graph.showNumbers !== false}
                onChange={(e) => update({ showNumbers: e.target.checked })}
                className="accent-[#1D3557] dark:accent-zinc-300"
              />
              <span>Números</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={graph.showLabels !== false}
                onChange={(e) => update({ showLabels: e.target.checked })}
                className="accent-[#1D3557] dark:accent-zinc-300"
              />
              <span>Ejes x / y</span>
            </label>
          </div>

          {/* Caption */}
          <label className="block text-[10px] text-[#71717A] dark:text-zinc-400 space-y-0.5">
            <span>
              Pie de gráfica (opcional{availableLabels.length > 0 ? `, admite {${availableLabels[0]}}` : ''})
            </span>
            <input
              type="text"
              value={graph.caption ?? ''}
              onChange={(e) => update({ caption: e.target.value })}
              placeholder={
                availableLabels.length >= 2
                  ? `Ej. Área de f(x) en [${availableLabels[0]}, ${availableLabels[1]}]`
                  : 'Ej. Figura 1. Gráfica de y = f(x) en el intervalo dado.'
              }
              className="w-full h-7 app-input px-2 text-xs"
            />
          </label>
        </div>
      </div>

      {/* Curves List */}
      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold text-[#18181B] dark:text-white">
              Ecuaciones / funciones ({graph.curves.length}/4)
            </span>
            <span className="ml-2 text-[10px] text-[#71717A] dark:text-zinc-400">
              {availableLabels.length > 0
                ? `Puedes usar x y variables (${availableLabels.join(', ')})`
                : 'Soporta +, -, *, /, ^, |x|, sin, cos, tan, sqrt, ln, log, exp, pi, e'}
            </span>
          </div>
          {graph.curves.length < 4 && (
            <button
              type="button"
              onClick={addCurve}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#1D3557] dark:text-zinc-200 hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Agregar curva</span>
            </button>
          )}
        </div>

        <div className="space-y-2">
          {graph.curves.map((curve, idx) => {
            const trimmed = curve.expression.trim();
            const isValid = !trimmed || isValidLinkedGraphExpression(trimmed, availableLabels);
            const resolvedExpr = trimmed
              ? substituteSlotsInGraphExpression(trimmed, sampleSlotLabelMap)
              : '';
            const usesSlotSubstitution = Boolean(trimmed && resolvedExpr !== trimmed);
            return (
              <div
                key={curve.id}
                className="app-card p-2 flex flex-wrap items-center gap-2"
              >
                <span className="text-[11px] font-mono text-[#71717A] dark:text-zinc-400 w-8 shrink-0">
                  {extractVerticalLineExpr(curve.expression) !== null || /^[xXyY]\s*=/.test(trimmed)
                    ? 'Ec:'
                    : 'y ='}
                </span>
                <input
                  type="text"
                  value={curve.expression}
                  onChange={(e) => updateCurve(idx, { expression: e.target.value })}
                  placeholder={availableLabels.length > 0 ? `Ej. ${availableLabels[0]}*x^2` : 'Ej. x^2 - 4'}
                  aria-label={`Ecuación de la curva ${idx + 1}`}
                  className={`flex-1 min-w-[130px] h-7 px-2 text-xs font-mono app-input ${
                    isValid ? '' : '!border-[#DC2626] !text-[#991B1B] dark:!border-red-500/70 dark:!text-red-400'
                  }`}
                />
                <input
                  type="text"
                  value={curve.label ?? ''}
                  onChange={(e) => updateCurve(idx, { label: e.target.value })}
                  placeholder="Etiqueta (opcional)"
                  aria-label={`Etiqueta de la curva ${idx + 1}`}
                  className="w-32 h-7 px-2 text-xs app-input"
                />
                <select
                  value={curve.style}
                  onChange={(e) =>
                    updateCurve(idx, { style: e.target.value === 'dashed' ? 'dashed' : 'solid' })
                  }
                  aria-label={`Trazo de la curva ${idx + 1}`}
                  className="h-7 px-1.5 text-[11px] app-input"
                >
                  <option value="solid">Sólida</option>
                  <option value="dashed">Punteada</option>
                </select>
                <select
                  value={curve.color ?? 'black'}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateCurve(idx, {
                      color: val === 'navy' || val === 'muted' ? val : 'black',
                    });
                  }}
                  aria-label={`Color de la curva ${idx + 1}`}
                  className="h-7 px-1.5 text-[11px] app-input"
                >
                  <option value="black">Negro</option>
                  <option value="navy">Azul</option>
                  <option value="muted">Gris</option>
                </select>
                {graph.curves.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeCurve(idx)}
                    aria-label={`Eliminar curva ${idx + 1}`}
                    className="p-1 text-[#71717A] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                {usesSlotSubstitution && (
                  <span className="w-full pl-10 text-[10px] font-mono text-[#1D3557] dark:text-zinc-300 tabular-nums">
                    En este ejemplo: y = {resolvedExpr}
                  </span>
                )}
                {!isValid && (
                  <span className="w-full pl-10 text-[10px] text-[#B91C1C] dark:text-red-400">
                    Revisa la sintaxis de esta expresión (usa x{availableLabels.length > 0 ? ` y ${availableLabels.join(', ')}` : ' como variable'}).
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Calculus Overlays & Points */}
      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
        <div className="text-[11px] font-semibold text-[#18181B] dark:text-white">
          Elementos de cálculo y puntos
        </div>

        {/* Shaded integral area */}
        <div className="app-card p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-[#18181B] dark:text-white cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeShaded)}
                onChange={(e) => {
                  if (e.target.checked) {
                    const mid = (graph.xMin + graph.xMax) / 2;
                    update({
                      shadedArea: {
                        curveIndex: 0,
                        a: Math.max(graph.xMin, Math.round(mid - 1)),
                        b: Math.min(graph.xMax, Math.round(mid + 2)),
                        ...(availableLabels[0] ? { aSlot: availableLabels[0] } : {}),
                        ...(availableLabels[1] ? { bSlot: availableLabels[1] } : {}),
                      },
                    });
                  } else {
                    update({ shadedArea: undefined, syncWithExpression: false });
                  }
                }}
                className="accent-[#1D3557] dark:accent-zinc-300"
              />
              <span>Área sombreada (integral definida ∫)</span>
            </label>
            {integralPreview !== null && effectiveShaded && (
              <span className="text-[11px] font-mono text-[#1D3557] dark:text-zinc-300 tabular-nums">
                ∫[{fmtNum(effectiveShaded.a)}, {fmtNum(effectiveShaded.b)}] ≈ {fmtNum(integralPreview)}
              </span>
            )}
          </div>
          {activeShaded && (
            <div className="pl-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[#52525B] dark:text-zinc-300">
              {graph.curves.length > 1 && (
                <label className="inline-flex items-center gap-1.5">
                  <span>Curva</span>
                  <select
                    value={activeShaded.curveIndex}
                    onChange={(e) =>
                      update({
                        shadedArea: { ...activeShaded, curveIndex: Number(e.target.value) },
                      })
                    }
                    className="h-7 px-1.5 app-input text-xs"
                  >
                    {graph.curves.map((c, idx) => (
                      <option key={c.id} value={idx}>
                        #{idx + 1} {c.label || c.expression}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Lower bound a */}
              <div className="inline-flex items-center gap-1.5">
                <span>a =</span>
                {availableLabels.length > 0 && (
                  <select
                    value={activeShaded.aSlot ?? ''}
                    aria-label="Enlazar límite inferior a"
                    onChange={(e) => {
                      const val = e.target.value;
                      update({
                        syncWithExpression: false,
                        shadedArea: {
                          ...activeShaded,
                          aSlot: val || undefined,
                        },
                      });
                    }}
                    className="h-7 px-1.5 app-input text-[11px] text-[#1D3557] dark:text-zinc-200 font-medium"
                  >
                    <option value="">Fijo</option>
                    {availableLabels.map((lbl) => (
                      <option key={lbl} value={lbl}>
                        Var {lbl}
                      </option>
                    ))}
                  </select>
                )}
                {activeShaded.aSlot ? (
                  <span className="ml-0.5 font-mono text-xs text-[#1D3557] dark:text-zinc-300 tabular-nums">
                    {activeShaded.aSlot}
                    {activeShaded.aSlot in sampleSlotLabelMap
                      ? ` (${fmtNum(sampleSlotLabelMap[activeShaded.aSlot])})`
                      : ''}
                  </span>
                ) : (
                  <input
                    type="number"
                    step="0.5"
                    value={activeShaded.a}
                    aria-label="Límite inferior a"
                    onChange={(e) =>
                      update({
                        syncWithExpression: false,
                        shadedArea: {
                          ...activeShaded,
                          a: parseNumInput(e.target.value, activeShaded.a),
                        },
                      })
                    }
                    className="w-16 h-7 app-input px-2 text-xs font-mono tabular-nums"
                  />
                )}
              </div>

              {/* Upper bound b */}
              <div className="inline-flex items-center gap-1.5">
                <span>b =</span>
                {availableLabels.length > 0 && (
                  <select
                    value={activeShaded.bSlot ?? ''}
                    aria-label="Enlazar límite superior b"
                    onChange={(e) => {
                      const val = e.target.value;
                      update({
                        syncWithExpression: false,
                        shadedArea: {
                          ...activeShaded,
                          bSlot: val || undefined,
                        },
                      });
                    }}
                    className="h-7 px-1.5 app-input text-[11px] text-[#1D3557] dark:text-zinc-200 font-medium"
                  >
                    <option value="">Fijo</option>
                    {availableLabels.map((lbl) => (
                      <option key={lbl} value={lbl}>
                        Var {lbl}
                      </option>
                    ))}
                  </select>
                )}
                {activeShaded.bSlot ? (
                  <span className="ml-0.5 font-mono text-xs text-[#1D3557] dark:text-zinc-300 tabular-nums">
                    {activeShaded.bSlot}
                    {activeShaded.bSlot in sampleSlotLabelMap
                      ? ` (${fmtNum(sampleSlotLabelMap[activeShaded.bSlot])})`
                      : ''}
                  </span>
                ) : (
                  <input
                    type="number"
                    step="0.5"
                    value={activeShaded.b}
                    aria-label="Límite superior b"
                    onChange={(e) =>
                      update({
                        syncWithExpression: false,
                        shadedArea: {
                          ...activeShaded,
                          b: parseNumInput(e.target.value, activeShaded.b),
                        },
                      })
                    }
                    className="w-16 h-7 app-input px-2 text-xs font-mono tabular-nums"
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Tangent line */}
        <div className="app-card p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-[#18181B] dark:text-white cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeTangent)}
                onChange={(e) => {
                  if (e.target.checked) {
                    update({
                      tangentLine: {
                        curveIndex: 0,
                        x0: Math.round((graph.xMin + graph.xMax) / 2),
                      },
                    });
                  } else {
                    update({ tangentLine: undefined });
                  }
                }}
                className="accent-[#1D3557] dark:accent-zinc-300"
              />
              <span>Recta tangente (derivada en x₀)</span>
            </label>
            {tangentPreview && (
              <span className="text-[11px] font-mono text-[#1D3557] dark:text-zinc-300 tabular-nums">
                m ≈ {fmtNum(tangentPreview.m)} · {tangentPreview.eqText}
              </span>
            )}
          </div>
          {activeTangent && (
            <div className="pl-6 flex flex-wrap items-center gap-3 text-[11px] text-[#52525B] dark:text-zinc-300">
              {graph.curves.length > 1 && (
                <label className="inline-flex items-center gap-1.5">
                  <span>Curva</span>
                  <select
                    value={activeTangent.curveIndex}
                    onChange={(e) =>
                      update({
                        tangentLine: { ...activeTangent, curveIndex: Number(e.target.value) },
                      })
                    }
                    className="h-7 px-1.5 app-input text-xs"
                  >
                    {graph.curves.map((c, idx) => (
                      <option key={c.id} value={idx}>
                        #{idx + 1} {c.label || c.expression}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="inline-flex items-center gap-1.5">
                <span>x₀ =</span>
                {availableLabels.length > 0 && (
                  <select
                    value={activeTangent.x0Slot ?? ''}
                    aria-label="Enlazar punto de tangencia x₀"
                    onChange={(e) => {
                      const val = e.target.value;
                      update({
                        tangentLine: {
                          ...activeTangent,
                          x0Slot: val || undefined,
                        },
                      });
                    }}
                    className="h-7 px-1.5 app-input text-[11px] text-[#1D3557] dark:text-zinc-200 font-medium"
                  >
                    <option value="">Fijo</option>
                    {availableLabels.map((lbl) => (
                      <option key={lbl} value={lbl}>
                        Var {lbl}
                      </option>
                    ))}
                  </select>
                )}
                {activeTangent.x0Slot ? (
                  <span className="font-mono text-xs text-[#1D3557] dark:text-zinc-300 tabular-nums">
                    {activeTangent.x0Slot}
                    {activeTangent.x0Slot in sampleSlotLabelMap
                      ? ` (${fmtNum(sampleSlotLabelMap[activeTangent.x0Slot])})`
                      : ''}
                  </span>
                ) : (
                  <input
                    type="number"
                    step="0.5"
                    value={activeTangent.x0}
                    aria-label="Punto de tangencia x₀"
                    onChange={(e) =>
                      update({
                        tangentLine: {
                          ...activeTangent,
                          x0: parseNumInput(e.target.value, activeTangent.x0),
                        },
                      })
                    }
                    className="w-16 h-7 app-input px-2 text-xs font-mono tabular-nums"
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Automatic intersections (only when 2+ curves exist) */}
        {graph.curves.length >= 2 && (
          <div className="app-card p-2.5 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-[#18181B] dark:text-white cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(graph.autoIntersections)}
                onChange={(e) => update({ autoIntersections: e.target.checked })}
                className="accent-[#1D3557] dark:accent-zinc-300"
              />
              <span>Marcar intersecciones entre curva #1 y #2</span>
            </label>
            {graph.autoIntersections && (
              <span className="text-[11px] font-mono text-[#1D3557] dark:text-zinc-300 tabular-nums">
                {intersectionsPreview.length > 0
                  ? intersectionsPreview
                      .slice(0, 4)
                      .map((p) => `(${fmtNum(p.x)}, ${fmtNum(p.y)})`)
                      .join(' · ')
                  : 'Sin cruces visibles'}
              </span>
            )}
          </div>
        )}

        {/* Custom points (solid / hollow) */}
        <div className="app-card p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#18181B] dark:text-white">
              Puntos destacados / huecos de discontinuidad
            </span>
            <button
              type="button"
              onClick={addPoint}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[#1D3557] dark:text-zinc-200 bg-zinc-50 dark:bg-[#18181D] border border-zinc-200 dark:border-zinc-700 hover:border-[#1D3557] dark:hover:border-zinc-500"
            >
              <Plus className="w-3 h-3" />
              <span>Agregar punto</span>
            </button>
          </div>
          {graph.points && graph.points.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {graph.points.map((pt, idx) => (
                <div key={pt.id} className="flex flex-wrap items-center gap-2 text-[11px]">
                  <div className="inline-flex items-center gap-1 text-[#71717A] dark:text-zinc-400">
                    <span>x</span>
                    {availableLabels.length > 0 && (
                      <select
                        value={pt.xSlot ?? ''}
                        aria-label={`Variable para x del punto ${idx + 1}`}
                        onChange={(e) =>
                          updatePoint(idx, { xSlot: e.target.value || undefined })
                        }
                        className="h-7 px-1 app-input text-[10px] text-[#1D3557] dark:text-zinc-200"
                      >
                        <option value="">Fijo</option>
                        {availableLabels.map((lbl) => (
                          <option key={lbl} value={lbl}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    )}
                    {pt.xSlot ? (
                      <span className="font-mono text-xs text-[#1D3557] dark:text-zinc-300 px-1">
                        {pt.xSlot in sampleSlotLabelMap
                          ? `${pt.xSlot}(${fmtNum(sampleSlotLabelMap[pt.xSlot])})`
                          : pt.xSlot}
                      </span>
                    ) : (
                      <input
                        type="number"
                        step="0.5"
                        value={pt.x}
                        onChange={(e) => updatePoint(idx, { x: parseNumInput(e.target.value, pt.x) })}
                        className="w-14 h-7 app-input px-1.5 text-xs font-mono tabular-nums"
                      />
                    )}
                  </div>

                  <div className="inline-flex items-center gap-1 text-[#71717A] dark:text-zinc-400">
                    <span>y</span>
                    {availableLabels.length > 0 && (
                      <select
                        value={pt.ySlot ?? ''}
                        aria-label={`Variable para y del punto ${idx + 1}`}
                        onChange={(e) =>
                          updatePoint(idx, { ySlot: e.target.value || undefined })
                        }
                        className="h-7 px-1 app-input text-[10px] text-[#1D3557] dark:text-zinc-200"
                      >
                        <option value="">Auto</option>
                        {availableLabels.map((lbl) => (
                          <option key={lbl} value={lbl}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    )}
                    {pt.ySlot ? (
                      <span className="font-mono text-xs text-[#1D3557] dark:text-zinc-300 px-1">
                        {pt.ySlot in sampleSlotLabelMap
                          ? `${pt.ySlot}(${fmtNum(sampleSlotLabelMap[pt.ySlot])})`
                          : pt.ySlot}
                      </span>
                    ) : (
                      <input
                        type="number"
                        step="0.5"
                        value={pt.y ?? ''}
                        placeholder="auto"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updatePoint(idx, {
                            y: raw === '' ? undefined : parseNumInput(raw, 0),
                          });
                        }}
                        className="w-14 h-7 app-input px-1.5 text-xs font-mono tabular-nums"
                      />
                    )}
                  </div>

                  <input
                    type="text"
                    value={pt.label ?? ''}
                    onChange={(e) => updatePoint(idx, { label: e.target.value })}
                    placeholder="Etiqueta (ej. P)"
                    className="w-24 h-7 app-input px-2 text-xs"
                  />
                  <label className="inline-flex items-center gap-1 text-[#52525B] dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pt.hollow)}
                      onChange={(e) => updatePoint(idx, { hollow: e.target.checked })}
                      className="accent-[#1D3557] dark:accent-zinc-300"
                    />
                    <span>Hueco</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => removePoint(idx)}
                    aria-label={`Eliminar punto ${idx + 1}`}
                    className="p-1 text-[#71717A] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
