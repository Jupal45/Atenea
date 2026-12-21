import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Box, Copy, Link2, OctagonAlert, Plus, Trash2, TrendingUp } from 'lucide-react';
import type { GeometryFigureId, OptionLetter, Question } from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import { DEFAULT_STOP_MESSAGE } from '../lib/coverStyle';
import { createDefaultQuestionFigure, getFigureDef } from '../lib/geometryCatalog';
import {
  buildSlotLabelMap,
  deriveGraphSyncFromExpression,
  describeExpressionGraphLink,
  getAvailableSlotLabels,
  isGraphLinkedToSlots,
} from '../lib/graphLink';
import { createBlankQuestion } from '../lib/storage';
import { astToPlainText, collectSlots } from '../lib/mathAst';
import { generateSingleQuestion, isExpressionEvaluatable, isQuestionEvaluatable } from '../lib/mathEngine';
import { createSeededRng } from '../lib/prng';
import { GeometryFigureSvg } from './GeometryFigureSvg';
import { GeometryGalleryModal } from './GeometryGalleryModal';
import { GraphGalleryModal } from './GraphGalleryModal';
import { MathComposer } from './MathComposer';
import { MathView } from './MathView';
import { QuestionFigureCard } from './QuestionFigureCard';
import { QuestionGraphCard } from './QuestionGraphCard';
import { QuestionGraphSvg } from './QuestionGraphSvg';

interface QuestionEditorProps {
  questions: Question[];
  optionCount: 4 | 5;
  onChange: (next: Question[]) => void;
}

export function QuestionEditor({ questions, optionCount, onChange }: QuestionEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(questions[0]?.id ?? null);
  const [previewTick, setPreviewTick] = useState(1);
  const [figureGalleryOpen, setFigureGalleryOpen] = useState(false);
  const [graphGalleryOpen, setGraphGalleryOpen] = useState(false);

  const activeQuestion =
    questions.find((q) => q.id === selectedId) ?? questions[0] ?? null;

  const activeLetters: OptionLetter[] = OPTION_LETTERS.slice(0, optionCount);

  const canAutoEvaluate = useMemo(() => {
    if (!activeQuestion) return false;
    return isQuestionEvaluatable(activeQuestion);
  }, [activeQuestion]);

  const sampleResult = useMemo(() => {
    if (!activeQuestion) return null;
    const rng = createSeededRng(`SAMPLE::${activeQuestion.id}::${previewTick}`);
    return generateSingleQuestion(activeQuestion, 1, optionCount, rng);
  }, [activeQuestion, optionCount, previewTick]);

  const sampleSlotLabelMap = useMemo(() => {
    if (!activeQuestion || !sampleResult) return {};
    return buildSlotLabelMap(activeQuestion.expression, sampleResult.slotValues);
  }, [activeQuestion, sampleResult]);

  const activeGraphLinkDesc = useMemo(() => {
    if (!activeQuestion) return null;
    return describeExpressionGraphLink(activeQuestion.expression);
  }, [activeQuestion]);

  const activeGraphIsLinked = useMemo(() => {
    if (!activeQuestion?.graph) return false;
    return isGraphLinkedToSlots(
      activeQuestion.graph,
      getAvailableSlotLabels(activeQuestion.expression)
    );
  }, [activeQuestion]);

  const handleAdd = () => {
    const q = createBlankQuestion();
    const next = [...questions, q];
    onChange(next);
    setSelectedId(q.id);
  };

  const handleAddSection = () => {
    const existingSections = questions.filter((q) => q.sectionTitle?.trim()).length;
    const sectionNum = questions.length === 0 ? 1 : existingSections + (questions[0]?.sectionTitle ? 1 : 2);
    const updatedPrev =
      questions.length > 0
        ? questions.map((q, idx) =>
            idx === questions.length - 1 ? { ...q, stopAfter: true } : q
          )
        : [];
    const nextQ = createBlankQuestion();
    nextQ.sectionTitle = `Sección ${sectionNum}`;
    const next = [...updatedPrev, nextQ];
    onChange(next);
    setSelectedId(nextQ.id);
  };

  const handleUpdate = (id: string, patch: Partial<Question>) => {
    onChange(questions.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const handleDelete = (id: string) => {
    const idx = questions.findIndex((q) => q.id === id);
    const next = questions.filter((q) => q.id !== id);
    onChange(next);
    if (selectedId === id) {
      setSelectedId(next[Math.max(0, idx - 1)]?.id ?? null);
    }
  };

  const handleDuplicate = (q: Question) => {
    const clone = JSON.parse(JSON.stringify(q)) as Question;
    clone.id = `q_${Math.random().toString(36).slice(2, 10)}`;
    const idx = questions.findIndex((item) => item.id === q.id);
    const next = [...questions.slice(0, idx + 1), clone, ...questions.slice(idx + 1)];
    onChange(next);
    setSelectedId(clone.id);
  };

  const handleMove = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left rail: question list */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#18181B] tabular-nums">
            Reactivos ({questions.length})
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddSection}
              title="Finalizar sección actual con hoja DETÉNGASE y empezar otra"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#D4D4D8] text-[#18181B] text-xs font-medium hover:border-[#1D3557] transition-colors whitespace-nowrap"
            >
              <OctagonAlert className="w-3.5 h-3.5 text-[#1D3557]" />
              <span>Nueva sección</span>
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1D3557] text-white text-xs font-medium hover:bg-[#142640] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar reactivo</span>
            </button>
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="border border-dashed border-[#D4D4D8] bg-white p-6 text-center">
            <p className="text-sm text-[#52525B]">
              Aún no hay reactivos. Agrega uno para diseñar una estructura matemática o un acertijo de texto fijo.
            </p>
          </div>
        ) : (
          <ul className="border-t border-[#E4E4E7] divide-y divide-[#E4E4E7]">
            {questions.map((q, idx) => {
              const isSelected = activeQuestion?.id === q.id;
              const figRandomCount = q.figure?.paramConfigs
                ? Object.values(q.figure.paramConfigs).filter((c) => c.mode === 'random').length
                : 0;
              const slotCount = collectSlots(q.expression).length + figRandomCount;
              const previewText = q.statement.trim() || astToPlainText(q.expression) || 'Reactivo vacío';
              return (
                <li
                  key={q.id}
                  className={`transition-colors ${
                    isSelected ? 'bg-white' : 'hover:bg-white/70'
                  }`}
                >
                  {q.sectionTitle?.trim() && (
                    <div className="px-3.5 pt-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#1D3557]">
                      {q.sectionTitle.trim()}
                    </div>
                  )}
                  <div className="p-3.5 flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedId(q.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            isSelected ? 'text-[#1D3557]' : 'text-[#71717A]'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-sm truncate ${
                            isSelected ? 'font-semibold text-[#18181B]' : 'text-[#52525B]'
                          }`}
                        >
                          {previewText}
                        </span>
                      </div>
                      <div className="mt-1 pl-6 text-[11px] text-[#71717A] flex items-center gap-2 tabular-nums">
                        <span>{q.points} pt{q.points === 1 ? '' : 's'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {slotCount > 0 ? `${slotCount} variable${slotCount === 1 ? '' : 's'}` : 'Texto fijo'}
                        </span>
                        {q.figure && getFigureDef(q.figure.id) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D3557]">
                              Figura {getFigureDef(q.figure.id)!.dimension.toUpperCase()}
                            </span>
                          </>
                        )}
                        {q.graph && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D3557]">
                              {isGraphLinkedToSlots(q.graph, getAvailableSlotLabels(q.expression))
                                ? 'Gráfica vinculada'
                                : 'Gráfica'}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMove(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Subir reactivo ${idx + 1}`}
                        className="p-1 text-[#71717A] hover:text-[#18181B] disabled:opacity-25"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 1)}
                        disabled={idx === questions.length - 1}
                        aria-label={`Bajar reactivo ${idx + 1}`}
                        className="p-1 text-[#71717A] hover:text-[#18181B] disabled:opacity-25"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {q.stopAfter && (
                    <div className="px-3.5 py-1.5 bg-[#F4F4F5] border-t border-[#E4E4E7] flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-[#18181B]">
                      <OctagonAlert className="w-3 h-3 text-[#1D3557]" />
                      <span>Hoja: DETÉNGASE</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      {/* Main editor */}
      <div className="lg:col-span-8">
        {!activeQuestion ? (
          <div className="bg-white border border-[#E4E4E7] p-12 text-center">
            <h3 className="text-base font-semibold text-[#18181B]">
              Empieza a construir tu examen
            </h3>
            <p className="mt-2 text-sm text-[#52525B] max-w-md mx-auto">
              Cada reactivo puede combinar texto fijo (problemas o acertijos) con una estructura
              matemática aleatoria donde tú controlas rangos y relaciones.
            </p>
            <button
              type="button"
              onClick={handleAdd}
              className="mt-6 inline-flex items-center gap-2 px-4 py-2 bg-[#1D3557] text-white text-sm font-medium hover:bg-[#142640]"
            >
              <Plus className="w-4 h-4" />
              <span>Crear primer reactivo</span>
            </button>
          </div>
        ) : (
          <div className="bg-white border border-[#E4E4E7] p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#F0F0F2]">
              <h3 className="text-base font-semibold text-[#18181B] tabular-nums">
                Reactivo {questions.findIndex((q) => q.id === activeQuestion.id) + 1}
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#52525B]">
                  <span>Puntos</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={activeQuestion.points}
                    onChange={(e) =>
                      handleUpdate(activeQuestion.id, { points: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-16 h-8 border border-[#D4D4D8] px-2 text-xs font-mono tabular-nums"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#52525B]">
                  <span>Renglones</span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={activeQuestion.workSpaceLines}
                    onChange={(e) =>
                      handleUpdate(activeQuestion.id, {
                        workSpaceLines: Math.max(0, Math.min(12, Math.round(Number(e.target.value)))),
                      })
                    }
                    className="w-14 h-8 border border-[#D4D4D8] px-2 text-xs font-mono tabular-nums"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => handleDuplicate(activeQuestion)}
                  aria-label="Duplicar reactivo"
                  className="p-1.5 text-[#71717A] hover:text-[#18181B]"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(activeQuestion.id)}
                  aria-label="Eliminar reactivo"
                  className="p-1.5 text-[#71717A] hover:text-[#B91C1C]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Fixed statement / riddle */}
            <div>
              <label
                htmlFor={`stmt-${activeQuestion.id}`}
                className="block text-xs font-medium text-[#52525B] mb-1.5"
              >
                Enunciado o acertijo (texto fijo, igual en todas las versiones)
              </label>
              <textarea
                id={`stmt-${activeQuestion.id}`}
                rows={2}
                value={activeQuestion.statement}
                onChange={(e) => handleUpdate(activeQuestion.id, { statement: e.target.value })}
                placeholder="Ej. Resuelve la siguiente operación, o escribe un problema/acertijo fijo..."
                className="w-full bg-white border border-[#D4D4D8] p-3 text-sm leading-relaxed"
              />
            </div>

            {/* Structural math composer */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#52525B]">
                  Estructura matemática (opcional)
                </span>
                <span className="text-[11px] text-[#71717A]">
                  Solo los recuadros azules cambian aleatoriamente; x, y y símbolos quedan fijos
                </span>
              </div>
              <MathComposer
                expression={activeQuestion.expression}
                onChange={(next) => {
                  const patch: Partial<Question> = { expression: next };
                  if (activeQuestion.answerMode === 'open' && isExpressionEvaluatable(next)) {
                    patch.answerMode = 'auto';
                  }
                  handleUpdate(activeQuestion.id, patch);
                }}
              />
            </div>

            {/* 2D / 3D geometric figure gallery attachment */}
            <div className="pt-5 border-t border-[#E4E4E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-medium text-[#52525B]">
                    Figura geométrica 2D / 3D (opcional)
                  </span>
                  <p className="text-[11px] text-[#71717A]">
                    Agrega diagramas vectoriales para problemas de áreas, perímetros o volúmenes.
                  </p>
                </div>
                {!activeQuestion.figure && (
                  <button
                    type="button"
                    onClick={() => setFigureGalleryOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
                  >
                    <Box className="w-3.5 h-3.5 text-[#1D3557]" />
                    <span>Galería de figuras</span>
                  </button>
                )}
              </div>

              {activeQuestion.figure && (
                <QuestionFigureCard
                  figure={activeQuestion.figure}
                  onChange={(nextFigure) => {
                    const patch: Partial<Question> = { figure: nextFigure };
                    if (
                      activeQuestion.answerMode === 'open' &&
                      isQuestionEvaluatable({ ...activeQuestion, figure: nextFigure })
                    ) {
                      patch.answerMode = 'auto';
                    }
                    handleUpdate(activeQuestion.id, patch);
                  }}
                  onOpenGallery={() => setFigureGalleryOpen(true)}
                  onRemove={() => handleUpdate(activeQuestion.id, { figure: undefined })}
                />
              )}
            </div>

            {/* Cartesian graph attachment */}
            <div className="pt-5 border-t border-[#E4E4E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-medium text-[#52525B]">
                    Gráfica cartesiana (opcional)
                  </span>
                  <p className="text-[11px] text-[#71717A]">
                    Agrega planos cartesianos con ecuaciones, integrales sombreadas, tangentes o intersecciones.
                  </p>
                </div>
                {!activeQuestion.graph && (
                  <div className="flex flex-wrap items-center gap-2">
                    {activeGraphLinkDesc && (
                      <button
                        type="button"
                        onClick={() => {
                          const synced = deriveGraphSyncFromExpression(activeQuestion.expression);
                          if (synced) {
                            handleUpdate(activeQuestion.id, { graph: synced.graph });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1D3557] text-white text-xs font-medium hover:bg-[#142640] transition-colors whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{activeGraphLinkDesc.label}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setGraphGalleryOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-[#1D3557]" />
                      <span>Galería de gráficas</span>
                    </button>
                  </div>
                )}
              </div>

              {activeQuestion.graph && (
                <QuestionGraphCard
                  graph={activeQuestion.graph}
                  expression={activeQuestion.expression}
                  sampleSlotLabelMap={sampleSlotLabelMap}
                  onRegenerateSample={() => setPreviewTick((t) => t + 1)}
                  onChange={(nextGraph) => handleUpdate(activeQuestion.id, { graph: nextGraph })}
                  onOpenGallery={() => setGraphGalleryOpen(true)}
                  onRemove={() => handleUpdate(activeQuestion.id, { graph: undefined })}
                />
              )}
            </div>

            {/* Answer options configuration */}
            <div className="pt-5 border-t border-[#E4E4E7] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#52525B]">
                  Opciones para hoja de alveolos ({activeLetters[0]}–{activeLetters[activeLetters.length - 1]})
                </span>
                <div className="flex items-center gap-1 p-1 bg-[#F4F4F5] border border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'auto' })}
                    className={`px-3 py-1 text-xs font-medium transition-colors ${
                      activeQuestion.answerMode === 'auto'
                        ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                        : 'text-[#52525B]'
                    }`}
                  >
                    Cálculo automático
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'manual' })}
                    className={`px-3 py-1 text-xs font-medium transition-colors ${
                      activeQuestion.answerMode === 'manual'
                        ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                        : 'text-[#52525B]'
                    }`}
                  >
                    Opciones fijas
                  </button>
                  {!canAutoEvaluate && (
                    <button
                      type="button"
                      onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'open' })}
                      className={`px-3 py-1 text-xs font-medium transition-colors ${
                        activeQuestion.answerMode === 'open'
                          ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                          : 'text-[#52525B]'
                      }`}
                    >
                      Pregunta abierta
                    </button>
                  )}
                </div>
              </div>

              {activeQuestion.answerMode === 'open' ? (
                <div className="bg-[#FAFAFA] border border-[#E4E4E7] p-4 space-y-3">
                  {activeQuestion.expression.length > 0 && sampleResult && (
                    sampleResult.graph ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs text-[#71717A]">Ejemplo aleatorio:</span>
                          <button
                            type="button"
                            onClick={() => setPreviewTick((t) => t + 1)}
                            className="text-xs font-medium text-[#1D3557] hover:underline whitespace-nowrap"
                          >
                            Probar otro valor
                          </button>
                        </div>
                        <div className="bg-white border border-[#E4E4E7] p-3 flex flex-col sm:flex-row items-center justify-center gap-6">
                          <div className="w-full max-w-[240px] shrink-0">
                            <QuestionGraphSvg
                              graph={sampleResult.graph}
                              className="w-full h-auto aspect-[4/3]"
                            />
                          </div>
                          <div className="flex items-center justify-center min-w-0">
                            <MathView nodes={sampleResult.resolvedExpression} size="md" />
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs text-[#71717A]">Ejemplo aleatorio:</span>
                          <MathView nodes={sampleResult.resolvedExpression} size="sm" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewTick((t) => t + 1)}
                          className="text-xs font-medium text-[#1D3557] hover:underline whitespace-nowrap"
                        >
                          Probar otro valor
                        </button>
                      </div>
                    )
                  )}
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    Este reactivo se imprimirá como <strong className="font-medium text-[#18181B]">pregunta abierta</strong> sin incisos A–{activeLetters[activeLetters.length - 1]}. En la hoja de alveolos aparecerá marcado como «Abierta» para conservar la numeración del resto del examen.
                  </p>
                  <p className="text-[11px] text-[#71717A]">
                    Se mostrarán {activeQuestion.workSpaceLines} {activeQuestion.workSpaceLines === 1 ? 'renglón' : 'renglones'} para responder. Puedes ajustar la cantidad arriba o añadir una nota de referencia en la clave del docente.
                  </p>
                </div>
              ) : activeQuestion.answerMode === 'auto' && sampleResult ? (
                <div className="bg-[#FAFAFA] border border-[#E4E4E7] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                      <span className="text-xs text-[#71717A]">
                        {sampleResult.evaluatedFigureFormula
                          ? `Ejemplo aleatorio · ${sampleResult.evaluatedFigureFormula.metricLabel} (${sampleResult.evaluatedFigureFormula.formulaText}):`
                          : 'Ejemplo aleatorio:'}
                      </span>
                      {sampleResult.resolvedExpression.length > 0 && !sampleResult.graph && (
                        <MathView nodes={sampleResult.resolvedExpression} size="sm" />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewTick((t) => t + 1)}
                      className="text-xs font-medium text-[#1D3557] hover:underline whitespace-nowrap"
                    >
                      Probar otro valor
                    </button>
                  </div>

                  {sampleResult.evaluatedFigureFormula && sampleResult.figure && (
                    <div className="bg-white border border-[#E4E4E7] p-2.5 flex justify-center">
                      <div className="w-full max-w-[160px]">
                        <GeometryFigureSvg
                          figure={sampleResult.figure}
                          className="w-full h-auto aspect-[4/3]"
                        />
                      </div>
                    </div>
                  )}

                  {sampleResult.graph && sampleResult.resolvedExpression.length > 0 ? (
                    <div className="bg-white border border-[#E4E4E7] p-3 flex flex-col sm:flex-row items-center justify-center gap-6">
                      <div className="w-full max-w-[240px] shrink-0">
                        <QuestionGraphSvg
                          graph={sampleResult.graph}
                          className="w-full h-auto aspect-[4/3]"
                        />
                      </div>
                      <div className="flex items-center justify-center min-w-0">
                        <MathView nodes={sampleResult.resolvedExpression} size="md" />
                      </div>
                    </div>
                  ) : (
                    activeGraphIsLinked && sampleResult.graph && (
                      <div className="bg-white border border-[#E4E4E7] p-2.5 flex justify-center">
                        <div className="w-full max-w-[240px]">
                          <QuestionGraphSvg
                            graph={sampleResult.graph}
                            className="w-full h-auto aspect-[4/3]"
                          />
                        </div>
                      </div>
                    )
                  )}

                  {sampleResult.constraintWarning && (
                    <p className="text-xs text-[#B45309]">{sampleResult.constraintWarning}</p>
                  )}

                  {sampleResult.evaluationStatus === 'exact' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E4E4E7]">
                      {sampleResult.options.map((opt) => (
                        <div
                          key={opt.letter}
                          className={`px-3 py-2 border text-xs flex items-center gap-2 ${
                            opt.isCorrect
                              ? 'bg-[#EFF6FF] border-[#1D3557] text-[#1D3557] font-medium'
                              : 'bg-white border-[#E4E4E7] text-[#52525B]'
                          }`}
                        >
                          <span className="font-mono font-semibold">{opt.letter})</span>
                          <span className="math-serif truncate">{opt.label}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-[#52525B] pt-2 border-t border-[#E4E4E7] leading-relaxed">
                      Esta estructura no se puede evaluar numéricamente de forma automática. Escribe valores numéricos o activa medidas aleatorias en la figura, cambia a{' '}
                      <button
                        type="button"
                        onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'manual' })}
                        className="text-[#1D3557] font-medium underline underline-offset-2"
                      >
                        Opciones fijas
                      </button>{' '}
                      o márcala como{' '}
                      <button
                        type="button"
                        onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'open' })}
                        className="text-[#1D3557] font-medium underline underline-offset-2"
                      >
                        Pregunta abierta
                      </button>
                      .
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {activeLetters.map((letter) => {
                    const existing = activeQuestion.manualOptions.find((o) => o.letter === letter);
                    const isCorrect = activeQuestion.manualCorrect === letter;
                    return (
                      <div key={letter} className="flex items-center gap-3">
                        <input
                          type="radio"
                          name={`correct-${activeQuestion.id}`}
                          id={`opt-radio-${activeQuestion.id}-${letter}`}
                          checked={isCorrect}
                          onChange={() =>
                            handleUpdate(activeQuestion.id, { manualCorrect: letter })
                          }
                          aria-label={`Marcar opción ${letter} como correcta`}
                        />
                        <label
                          htmlFor={`opt-radio-${activeQuestion.id}-${letter}`}
                          className="font-mono text-xs font-semibold w-5 text-[#18181B]"
                        >
                          {letter})
                        </label>
                        <input
                          type="text"
                          value={existing?.text ?? ''}
                          onChange={(e) => {
                            const updated = OPTION_LETTERS.map((l) => {
                              if (l === letter) return { letter: l, text: e.target.value };
                              return (
                                activeQuestion.manualOptions.find((o) => o.letter === l) ?? {
                                  letter: l,
                                  text: '',
                                }
                              );
                            });
                            handleUpdate(activeQuestion.id, { manualOptions: updated });
                          }}
                          placeholder={`Respuesta para ${letter}`}
                          className="flex-1 h-9 bg-white border border-[#D4D4D8] px-3 text-sm"
                        />
                      </div>
                    );
                  })}
                  <p className="text-[11px] text-[#71717A] pt-1">
                    Selecciona el círculo de la opción correcta para la clave del profesor.
                  </p>
                </div>
              )}
            </div>

            {/* Section & standalone DETENGASE page controls */}
            <div className="pt-5 border-t border-[#E4E4E7] space-y-3">
              <div className="text-xs font-medium text-[#52525B]">
                Sección y hoja de pausa («DETÉNGASE»)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`sec-${activeQuestion.id}`}
                    className="block text-[11px] text-[#71717A] mb-1"
                  >
                    Título de sección antes de este reactivo (opcional)
                  </label>
                  <input
                    id={`sec-${activeQuestion.id}`}
                    type="text"
                    value={activeQuestion.sectionTitle ?? ''}
                    onChange={(e) =>
                      handleUpdate(activeQuestion.id, { sectionTitle: e.target.value })
                    }
                    placeholder="Ej. Sección I — Álgebra"
                    className="w-full h-9 bg-white border border-[#D4D4D8] px-3 text-sm"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs text-[#18181B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(activeQuestion.stopAfter)}
                      onChange={(e) =>
                        handleUpdate(activeQuestion.id, { stopAfter: e.target.checked })
                      }
                    />
                    <span>Agregar hoja «DETÉNGASE» después de este reactivo</span>
                  </label>
                </div>
              </div>
              {activeQuestion.stopAfter && (
                <div>
                  <label
                    htmlFor={`stop-msg-${activeQuestion.id}`}
                    className="block text-[11px] text-[#71717A] mb-1"
                  >
                    Mensaje debajo de «DETÉNGASE»
                  </label>
                  <input
                    id={`stop-msg-${activeQuestion.id}`}
                    type="text"
                    value={activeQuestion.stopMessage ?? ''}
                    onChange={(e) =>
                      handleUpdate(activeQuestion.id, { stopMessage: e.target.value })
                    }
                    placeholder={DEFAULT_STOP_MESSAGE}
                    className="w-full h-9 bg-white border border-[#D4D4D8] px-3 text-sm"
                  />
                </div>
              )}
            </div>

            {/* Optional teacher-only note */}
            <div>
              <label
                htmlFor={`note-${activeQuestion.id}`}
                className="block text-xs font-medium text-[#52525B] mb-1.5"
              >
                Nota para el profesor (solo aparece en la clave separada)
              </label>
              <input
                id={`note-${activeQuestion.id}`}
                type="text"
                value={activeQuestion.teacherNote}
                onChange={(e) => handleUpdate(activeQuestion.id, { teacherNote: e.target.value })}
                placeholder="Ej. Procedimiento esperado o criterio de revisión"
                className="w-full h-9 bg-white border border-[#D4D4D8] px-3 text-sm"
              />
            </div>
          </div>
        )}
      </div>

      <GeometryGalleryModal
        open={figureGalleryOpen}
        selectedId={activeQuestion?.figure?.id}
        onClose={() => setFigureGalleryOpen(false)}
        onSelect={(figureId: GeometryFigureId) => {
          if (activeQuestion) {
            const nextFigure = createDefaultQuestionFigure(figureId, {
              size: activeQuestion.figure?.size,
              align: activeQuestion.figure?.align,
              caption: activeQuestion.figure?.caption,
              showLabels: activeQuestion.figure?.showLabels,
              shaded: activeQuestion.figure?.shaded,
            });
            handleUpdate(activeQuestion.id, { figure: nextFigure });
          }
          setFigureGalleryOpen(false);
        }}
      />

      <GraphGalleryModal
        open={graphGalleryOpen}
        onClose={() => setGraphGalleryOpen(false)}
        onSelect={(nextGraph) => {
          if (activeQuestion) {
            handleUpdate(activeQuestion.id, {
              graph: {
                ...nextGraph,
                size: activeQuestion.graph?.size ?? nextGraph.size,
                align: activeQuestion.graph?.align ?? nextGraph.align,
                caption: activeQuestion.graph?.caption ?? nextGraph.caption,
              },
            });
          }
          setGraphGalleryOpen(false);
        }}
      />
    </div>
  );
}
