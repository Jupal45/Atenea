import { Box, Shuffle, Trash2 } from 'lucide-react';
import type {
  FigureAlign,
  FigureMetricId,
  FigureParamConfig,
  FigureSize,
  FigureUnit,
  QuestionFigure,
} from '../types/exam';
import { getFigureDef } from '../lib/geometryCatalog';
import {
  buildRandomParamConfigsForFigure,
  detectDimensionUnit,
  FIGURE_UNITS,
  getDefaultRandomRange,
  getFigureFormulaDef,
  getFigureFormulas,
} from '../lib/geometryEval';
import { GeometryFigureSvg } from './GeometryFigureSvg';

interface QuestionFigureCardProps {
  figure: QuestionFigure;
  onChange: (next: QuestionFigure) => void;
  onOpenGallery: () => void;
  onRemove: () => void;
}

export function QuestionFigureCard({
  figure,
  onChange,
  onOpenGallery,
  onRemove,
}: QuestionFigureCardProps) {
  const def = getFigureDef(figure.id);
  if (!def) return null;

  const formulas = getFigureFormulas(figure.id);
  const activeFormula = getFigureFormulaDef(figure.id, figure.evaluateMetric);
  const activeUnit = detectDimensionUnit(figure);
  const unknownSet = new Set(activeFormula?.unknownParamKeys ?? []);
  const requiredSet = new Set(activeFormula?.requiredParams ?? []);

  const hasAnyRandom = def.params.some(
    (p) => figure.paramConfigs?.[p.key]?.mode === 'random'
  );

  const sizePreviewClass =
    figure.size === 'sm'
      ? 'max-w-[155px]'
      : figure.size === 'lg'
        ? 'max-w-[270px]'
        : 'max-w-[210px]';

  // Preview figure shows clean range indicator (e.g. "2–9") for random params
  const previewFigure: QuestionFigure = {
    ...figure,
    labels: Object.fromEntries(
      def.params.map((p) => {
        const cfg = figure.paramConfigs?.[p.key];
        if (unknownSet.has(p.key)) {
          const cur = figure.labels[p.key]?.trim();
          return [p.key, cur || '?'];
        }
        if (cfg?.mode === 'random') {
          const defR = getDefaultRandomRange(figure.id, p.key);
          const lo = cfg.min ?? defR.min;
          const hi = cfg.max ?? defR.max;
          const unitSuffix = p.key === 'theta' ? '°' : activeUnit ? ` ${activeUnit}` : '';
          return [p.key, `${lo}–${hi}${unitSuffix}`];
        }
        return [p.key, figure.labels[p.key] ?? p.defaultSymbol];
      })
    ),
  };

  const updateParamConfig = (paramKey: string, patch: Partial<FigureParamConfig>) => {
    const existing = figure.paramConfigs?.[paramKey];
    const defR = getDefaultRandomRange(figure.id, paramKey);
    const nextCfg: FigureParamConfig = {
      mode: patch.mode ?? existing?.mode ?? 'fixed',
      min: patch.min ?? existing?.min ?? defR.min,
      max: patch.max ?? existing?.max ?? defR.max,
      parity: patch.parity ?? existing?.parity ?? defR.parity ?? 'any',
      ...(existing?.allowedValues ? { allowedValues: existing.allowedValues } : {}),
    };
    onChange({
      ...figure,
      paramConfigs: {
        ...(figure.paramConfigs ?? {}),
        [paramKey]: nextCfg,
      },
    });
  };

  const handleFormulaChange = (metricId: FigureMetricId) => {
    const nextFormula = getFigureFormulaDef(figure.id, metricId);
    const nextUnknown = new Set(nextFormula?.unknownParamKeys ?? []);
    const nextLabels = { ...figure.labels };
    const nextConfigs = { ...(figure.paramConfigs ?? {}) };
    for (const key of nextUnknown) {
      nextConfigs[key] = { mode: 'fixed' };
      if (!nextLabels[key] || /^\d/.test(nextLabels[key].trim())) {
        nextLabels[key] = '?';
      }
    }
    onChange({
      ...figure,
      evaluateMetric: metricId,
      labels: nextLabels,
      paramConfigs: Object.keys(nextConfigs).length > 0 ? nextConfigs : undefined,
    });
  };

  return (
    <div className="app-panel p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#18181B] dark:text-white">{def.name}</span>
            <span className="text-[10px] font-mono uppercase text-[#1D3557] dark:text-zinc-300">
              {def.dimension}
            </span>
          </div>
          <p className="text-[11px] font-serif italic text-[#52525B] dark:text-zinc-400">
            {activeFormula ? `${activeFormula.label}: ${activeFormula.formulaText}` : def.formulaHint}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(buildRandomParamConfigsForFigure(figure))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#1D3557] dark:text-zinc-200 hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
            title="Asignar rangos aleatorios a todas las medidas necesarias"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Aleatorizar medidas</span>
          </button>
          <button
            type="button"
            onClick={onOpenGallery}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
          >
            <Box className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
            <span>Cambiar figura</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label="Quitar figura geométrica"
            title="Quitar figura"
            className="p-1.5 text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Formula evaluation & unit controls */}
      {formulas.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <label className={activeFormula?.usesPi ? 'sm:col-span-6 block' : 'sm:col-span-8 block'}>
            <span className="block text-[10px] font-medium text-[#52525B] dark:text-zinc-300 mb-1">
              Fórmula a evaluar (opciones múltiples)
            </span>
            <select
              value={activeFormula?.id ?? formulas[0].id}
              onChange={(e) => handleFormulaChange(e.target.value as FigureMetricId)}
              className="w-full h-8 app-input px-2 text-xs"
            >
              {formulas.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} — {f.formulaText}
                </option>
              ))}
            </select>
          </label>

          <label className={activeFormula?.usesPi ? 'sm:col-span-3 block' : 'sm:col-span-4 block'}>
            <span className="block text-[10px] font-medium text-[#52525B] dark:text-zinc-300 mb-1">Unidad</span>
            <select
              value={activeUnit}
              onChange={(e) => onChange({ ...figure, unit: e.target.value as FigureUnit })}
              className="w-full h-8 app-input px-2 text-xs"
            >
              {FIGURE_UNITS.map((u) => (
                <option key={u.value || 'none'} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>

          {activeFormula?.usesPi && (
            <div className="sm:col-span-3">
              <span className="block text-[10px] font-medium text-[#52525B] dark:text-zinc-300 mb-1">Formato π</span>
              <div className="inline-flex w-full h-8 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => onChange({ ...figure, piMode: 'decimal' })}
                  className={`flex-1 text-[11px] font-medium transition-colors ${
                    figure.piMode !== 'exactPi'
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  Decimal
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...figure, piMode: 'exactPi' })}
                  className={`flex-1 text-[11px] font-medium transition-colors ${
                    figure.piMode === 'exactPi'
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  Con π
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Live SVG preview mirroring PDF output */}
        <div className="md:col-span-5 bg-white dark:bg-[#0C0C0F] rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col">
          <div
            className={`w-full flex ${
              figure.align === 'center' ? 'justify-center' : 'justify-start'
            }`}
          >
            <div className={`w-full ${sizePreviewClass}`}>
              <GeometryFigureSvg figure={previewFigure} className="w-full h-auto aspect-[4/3]" />
            </div>
          </div>
          {figure.caption?.trim() && (
            <p
              className={`mt-1 text-[11px] font-serif italic text-[#52525B] dark:text-zinc-400 ${
                figure.align === 'center' ? 'text-center' : 'text-left'
              }`}
            >
              {figure.caption.trim()}
            </p>
          )}
          {hasAnyRandom && (
            <p className="mt-2 pt-2 border-t border-[#F0F0F2] dark:border-zinc-800 text-[10px] text-[#71717A] dark:text-zinc-400 text-center">
              Cada versión sortea valores distintos dentro del rango (sin usar 1).
            </p>
          )}
        </div>

        {/* Editable properties */}
        <div className="md:col-span-7 space-y-3">
          <div>
            <div className="text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
              Medidas o etiquetas (fijas o aleatorias por versión)
            </div>
            <div className="space-y-2">
              {def.params.map((param) => {
                const cfg = figure.paramConfigs?.[param.key];
                const isRandom = cfg?.mode === 'random';
                const isUnknown = unknownSet.has(param.key);
                const isRequired = requiredSet.has(param.key);
                const defR = getDefaultRandomRange(figure.id, param.key);

                return (
                  <div
                    key={param.key}
                    className="app-card p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#18181B] dark:text-white">
                        {param.label}
                        {isUnknown && (
                          <span className="ml-1.5 text-[10px] font-normal text-[#1D3557] dark:text-zinc-300">
                            (incógnita)
                          </span>
                        )}
                        {!isUnknown && !isRequired && (
                          <span className="ml-1.5 text-[10px] font-normal text-[#52525B] dark:text-zinc-400">
                            (opcional)
                          </span>
                        )}
                      </span>

                      {!isUnknown && (
                        <div className="inline-flex rounded-lg bg-zinc-50 dark:bg-[#18181D] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateParamConfig(param.key, { mode: 'fixed' })}
                            className={`px-2 py-0.5 text-[10px] font-medium transition-colors ${
                              !isRandom
                                ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                                : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                            }`}
                          >
                            Fijo
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateParamConfig(param.key, {
                                mode: 'random',
                                min: cfg?.min ?? defR.min,
                                max: cfg?.max ?? defR.max,
                                parity: cfg?.parity ?? defR.parity ?? 'any',
                              })
                            }
                            className={`px-2 py-0.5 text-[10px] font-medium transition-colors ${
                              isRandom
                                ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                                : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                            }`}
                          >
                            Aleatorio
                          </button>
                        </div>
                      )}
                    </div>

                    {isRandom && !isUnknown ? (
                      <div className="grid grid-cols-3 gap-2">
                        <label className="block">
                          <span className="block text-[9px] text-[#52525B] dark:text-zinc-400 mb-0.5">Mín.</span>
                          <input
                            type="number"
                            min={2}
                            max={param.key === 'theta' ? 330 : 999}
                            value={cfg?.min ?? defR.min}
                            onChange={(e) => {
                              const nextMin = Math.max(
                                param.key === 'theta' ? 15 : 2,
                                Math.round(Number(e.target.value) || defR.min)
                              );
                              const curMax = cfg?.max ?? defR.max;
                              updateParamConfig(param.key, {
                                mode: 'random',
                                min: nextMin,
                                max: Math.max(nextMin, curMax),
                              });
                            }}
                            aria-label={`Mínimo para ${param.label}`}
                            className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="block text-[9px] text-[#52525B] dark:text-zinc-400 mb-0.5">Máx.</span>
                          <input
                            type="number"
                            min={2}
                            max={param.key === 'theta' ? 345 : 999}
                            value={cfg?.max ?? defR.max}
                            onChange={(e) => {
                              const nextMax = Math.max(
                                param.key === 'theta' ? 15 : 2,
                                Math.round(Number(e.target.value) || defR.max)
                              );
                              const curMin = cfg?.min ?? defR.min;
                              updateParamConfig(param.key, {
                                mode: 'random',
                                min: Math.min(curMin, nextMax),
                                max: nextMax,
                              });
                            }}
                            aria-label={`Máximo para ${param.label}`}
                            className="w-full h-7 app-input px-2 text-xs font-mono tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="block text-[9px] text-[#52525B] dark:text-zinc-400 mb-0.5">Paridad</span>
                          <select
                            value={cfg?.parity ?? 'any'}
                            onChange={(e) =>
                              updateParamConfig(param.key, {
                                mode: 'random',
                                parity: e.target.value as 'any' | 'even' | 'odd',
                              })
                            }
                            aria-label={`Paridad para ${param.label}`}
                            className="w-full h-7 app-input px-1.5 text-[11px]"
                          >
                            <option value="any">Todos</option>
                            <option value="even">Pares</option>
                            <option value="odd">Impares</option>
                          </select>
                        </label>
                      </div>
                    ) : (
                      <input
                        type="text"
                        aria-label={param.label}
                        value={figure.labels[param.key] ?? ''}
                        onChange={(e) =>
                          onChange({
                            ...figure,
                            labels: { ...figure.labels, [param.key]: e.target.value },
                          })
                        }
                        placeholder={isUnknown ? '?' : param.placeholder}
                        className="w-full h-8 app-input px-2.5 text-xs font-serif"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Caption */}
          <label className="block">
            <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1">
              Pie de figura (opcional)
            </span>
            <input
              type="text"
              value={figure.caption ?? ''}
              onChange={(e) => onChange({ ...figure, caption: e.target.value })}
              placeholder="Ej. Figura 1. Calcula el volumen del sólido."
              className="w-full h-8 app-input px-2.5 text-xs"
            />
          </label>

          {/* Size & alignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <span className="block text-[10px] text-[#52525B] dark:text-zinc-400 mb-1">Tamaño en PDF</span>
              <div className="inline-flex w-full rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {(
                  [
                    ['sm', 'Pequeño'],
                    ['md', 'Mediano'],
                    ['lg', 'Grande'],
                  ] as Array<[FigureSize, string]>
                ).map(([sz, label]) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChange({ ...figure, size: sz })}
                    className={`flex-1 py-1.5 text-[11px] font-medium transition-colors ${
                      figure.size === sz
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
              <span className="block text-[10px] text-[#52525B] dark:text-zinc-400 mb-1">Alineación</span>
              <div className="inline-flex w-full rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {(
                  [
                    ['left', 'Izquierda'],
                    ['center', 'Centro'],
                  ] as Array<[FigureAlign, string]>
                ).map(([al, label]) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => onChange({ ...figure, align: al })}
                    className={`flex-1 py-1.5 text-[11px] font-medium transition-colors ${
                      figure.align === al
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

          {/* Toggles */}
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#52525B] dark:text-zinc-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={figure.showLabels !== false}
                onChange={(e) => onChange({ ...figure, showLabels: e.target.checked })}
                className="accent-[#1D3557] dark:accent-zinc-300"
              />
              <span>Mostrar etiquetas</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
