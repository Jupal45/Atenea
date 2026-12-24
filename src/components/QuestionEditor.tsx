import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Box,
  Calculator,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Link2,
  Lock,
  OctagonAlert,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ExamSubjectMode, GeometryFigureId, OptionLetter, Question } from '../types/exam';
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
  subjectMode?: ExamSubjectMode;
  subjectName?: string;
  onChangeSubjectFocus?: (subjectMode: ExamSubjectMode, subjectName?: string) => void;
  onChange: (next: Question[]) => void;
}

type QuickQuestionPreset = 'mcq' | 'reading' | 'tf' | 'open' | 'math' | 'figure' | 'graph';

export function QuestionEditor({
  questions,
  optionCount,
  subjectMode = 'mixed',
  subjectName,
  onChangeSubjectFocus,
  onChange,
}: QuestionEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(questions[0]?.id ?? null);
  const [previewTick, setPreviewTick] = useState(1);
  const [figureGalleryOpen, setFigureGalleryOpen] = useState(false);
  const [graphGalleryOpen, setGraphGalleryOpen] = useState(false);
  const [expandedContextIds, setExpandedContextIds] = useState<Record<string, boolean>>({});
  const [expandedMathIds, setExpandedMathIds] = useState<Record<string, boolean>>({});
  const [showNumericToolsInOther, setShowNumericToolsInOther] = useState<Record<string, boolean>>({});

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

  const handleAddPreset = (preset: QuickQuestionPreset) => {
    const q = createBlankQuestion(subjectMode, subjectName);
    if (preset === 'mcq') {
      q.answerMode = 'manual';
      q.statement = '';
    } else if (preset === 'reading') {
      q.answerMode = 'manual';
      q.contextTitle = 'Texto de referencia';
      q.contextText = '';
      setExpandedContextIds((prev) => ({ ...prev, [q.id]: true }));
    } else if (preset === 'tf') {
      q.answerMode = 'manual';
      q.manualOptions = [
        { letter: 'A', text: 'Verdadero' },
        { letter: 'B', text: 'Falso' },
        { letter: 'C', text: '' },
        { letter: 'D', text: '' },
        { letter: 'E', text: '' },
      ];
      q.manualCorrect = 'A';
    } else if (preset === 'open') {
      q.answerMode = 'open';
      q.workSpaceLines = 4;
    } else if (preset === 'math') {
      q.answerMode = 'auto';
      setExpandedMathIds((prev) => ({ ...prev, [q.id]: true }));
    } else if (preset === 'figure') {
      q.answerMode = 'auto';
      q.statement = 'Calcula el área de la siguiente figura:';
      q.figure = createDefaultQuestionFigure('rectangle');
    } else if (preset === 'graph') {
      q.answerMode = 'auto';
      q.statement = 'Analiza la función representada en la gráfica:';
      setExpandedMathIds((prev) => ({ ...prev, [q.id]: true }));
    }
    const next = [...questions, q];
    onChange(next);
    setSelectedId(q.id);
    if (preset === 'figure') {
      setFigureGalleryOpen(true);
    } else if (preset === 'graph') {
      setGraphGalleryOpen(true);
    }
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
    const nextQ = createBlankQuestion(subjectMode, subjectName);
    nextQ.sectionTitle = `Sección ${sectionNum}`;
    nextQ.answerMode = subjectMode === 'math' ? 'auto' : 'manual';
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

  const applyTrueFalseOptions = (q: Question) => {
    handleUpdate(q.id, {
      answerMode: 'manual',
      manualOptions: [
        { letter: 'A', text: 'Verdadero' },
        { letter: 'B', text: 'Falso' },
        { letter: 'C', text: '' },
        { letter: 'D', text: '' },
        { letter: 'E', text: '' },
      ],
      manualCorrect: q.manualCorrect === 'B' ? 'B' : 'A',
    });
  };

  const hasContext = Boolean(
    activeQuestion && (activeQuestion.contextTitle?.trim() || activeQuestion.contextText?.trim())
  );
  const showContextCard = Boolean(
    activeQuestion &&
      (hasContext || expandedContextIds[activeQuestion.id])
  );
  const hasMath = Boolean(activeQuestion && activeQuestion.expression.length > 0);
  const hasAnyMathTools = Boolean(
    activeQuestion &&
      (activeQuestion.expression.length > 0 || activeQuestion.figure || activeQuestion.graph)
  );
  const showMathCard = Boolean(
    activeQuestion &&
      (subjectMode === 'math' || hasMath || expandedMathIds[activeQuestion.id])
  );
  const showNumericToolsPanel = Boolean(
    activeQuestion &&
      (subjectMode !== 'other' || hasAnyMathTools || showNumericToolsInOther[activeQuestion.id])
  );
  const defaultAddPreset: QuickQuestionPreset = subjectMode === 'math' ? 'math' : 'mcq';

  return (
    <div className="space-y-5">
      {onChangeSubjectFocus ? (
        <div className="app-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
              Enfoque del examen:
            </span>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800">
              {(
                [
                  ['math', 'Solo Matemáticas'],
                  ['other', 'Otra materia'],
                  ['mixed', 'Mixto'],
                ] as Array<[ExamSubjectMode, string]>
              ).map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  onClick={() =>
                    onChangeSubjectFocus(
                      modeId,
                      modeId === 'math'
                        ? 'Matemáticas'
                        : modeId === 'other'
                          ? subjectName && subjectName !== 'Matemáticas' && subjectName !== 'Multidisciplinario'
                            ? subjectName
                            : 'Historia'
                          : 'Multidisciplinario'
                    )
                  }
                  aria-pressed={subjectMode === modeId}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    subjectMode === modeId
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white shadow-sm'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {subjectMode === 'other' ? (
            <label className="inline-flex items-center gap-2 text-xs text-[#52525B] dark:text-zinc-300">
              <span className="whitespace-nowrap">Materia:</span>
              <input
                type="text"
                aria-label="Materia exclusiva del examen"
                value={subjectName ?? ''}
                onChange={(e) => onChangeSubjectFocus('other', e.target.value)}
                placeholder="Ej. Biología, Historia..."
                className="h-8 w-48 app-input px-2.5 text-xs"
              />
            </label>
          ) : (
            <span className="text-xs text-[#52525B] dark:text-zinc-400">
              {subjectMode === 'math'
                ? 'Espacio exclusivo de matemáticas (variables, figuras y gráficas).'
                : 'Herramientas combinadas para exámenes de varias materias.'}
            </span>
          )}
        </div>
      ) : (
        <div
          className="app-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
          data-focus-locked="true"
        >
          <div className="inline-flex items-center gap-2 text-xs">
            <Lock className="w-3.5 h-3.5 text-[#52525B] dark:text-zinc-400 shrink-0" />
            <span className="font-medium text-[#52525B] dark:text-zinc-300">
              Enfoque del examen:
            </span>
            <span className="font-semibold text-[#18181B] dark:text-white">
              {subjectMode === 'math'
                ? 'Solo Matemáticas'
                : subjectMode === 'other'
                  ? subjectName?.trim()
                    ? subjectName.trim()
                    : 'Otra materia'
                  : 'Mixto'}
            </span>
          </div>
          <span className="text-[11px] text-[#71717A] dark:text-zinc-400">
            Fijado al crear el examen (no se puede cambiar)
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left rail: question list & quick presets */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#18181B] dark:text-white tabular-nums">
            Reactivos ({questions.length})
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddSection}
              title="Finalizar sección actual con hoja DETÉNGASE y empezar otra"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg app-panel text-[#18181B] dark:text-white text-xs font-medium hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
            >
              <OctagonAlert className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
              <span>Nueva sección</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddPreset(defaultAddPreset)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white text-xs font-medium hover:bg-[#142640] dark:hover:bg-[#323238] transition-colors whitespace-nowrap shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar reactivo</span>
            </button>
          </div>
        </div>

        {/* Quick creation bar tailored to subject mode */}
        <div className="app-panel p-2.5 space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-zinc-400">
            {subjectMode === 'math'
              ? 'Añadir reactivo matemático'
              : subjectMode === 'other'
                ? `Añadir reactivo (${subjectName?.trim() || 'materia'})`
                : 'Añadir reactivo rápido'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {subjectMode !== 'math' && (
              <>
                <button
                  type="button"
                  onClick={() => handleAddPreset('mcq')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                >
                  <CheckSquare className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
                  <span>Opción múltiple</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPreset('reading')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                >
                  <BookOpen className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
                  <span>Lectura / caso</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPreset('tf')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                >
                  <span>V / F</span>
                </button>
              </>
            )}

            {subjectMode === 'math' && (
              <>
                <button
                  type="button"
                  onClick={() => handleAddPreset('math')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                >
                  <Calculator className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
                  <span>Operación aleatoria</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPreset('figure')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                >
                  <Box className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
                  <span>Figura 2D/3D</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPreset('graph')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                >
                  <TrendingUp className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
                  <span>Gráfica</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => handleAddPreset('open')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
            >
              <FileText className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
              <span>Abierta</span>
            </button>

            {subjectMode === 'mixed' && (
              <button
                type="button"
                onClick={() => handleAddPreset('math')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                <Calculator className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
                <span>Matemática</span>
              </button>
            )}
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="app-panel border-dashed p-6 text-center">
            <p className="text-sm text-[#52525B] dark:text-zinc-300">
              Aún no hay reactivos. Agrega uno de cualquier materia o usa las plantillas rápidas arriba.
            </p>
          </div>
        ) : (
          <ul className="app-card overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800">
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
                    isSelected
                      ? 'bg-zinc-100 dark:bg-[#27272A]'
                      : 'hover:bg-zinc-50 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  {q.sectionTitle?.trim() && (
                    <div className="px-3.5 pt-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#1D3557] dark:text-zinc-300">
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
                            isSelected ? 'text-[#1D3557] dark:text-white' : 'text-[#71717A] dark:text-zinc-500'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-sm truncate ${
                            isSelected
                              ? 'font-semibold text-[#18181B] dark:text-white'
                              : 'text-[#52525B] dark:text-zinc-300'
                          }`}
                        >
                          {previewText}
                        </span>
                      </div>
                      <div className="mt-1 pl-6 text-[11px] text-[#52525B] dark:text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span>{q.points} pt{q.points === 1 ? '' : 's'}</span>
                        {q.subjectTag?.trim() && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D3557] dark:text-zinc-300 font-medium">
                              {q.subjectTag.trim()}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {slotCount > 0
                            ? `${slotCount} variable${slotCount === 1 ? '' : 's'}`
                            : q.answerMode === 'open'
                              ? 'Abierta'
                              : q.answerMode === 'manual'
                                ? 'Opciones fijas'
                                : 'Texto fijo'}
                        </span>
                        {q.contextText?.trim() && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D3557] dark:text-zinc-300">Lectura</span>
                          </>
                        )}
                        {q.figure && getFigureDef(q.figure.id) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D3557] dark:text-zinc-300">
                              Figura {getFigureDef(q.figure.id)!.dimension.toUpperCase()}
                            </span>
                          </>
                        )}
                        {q.graph && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D3557] dark:text-zinc-300">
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
                        className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 1)}
                        disabled={idx === questions.length - 1}
                        aria-label={`Bajar reactivo ${idx + 1}`}
                        className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {q.stopAfter && (
                    <div className="px-3.5 py-1.5 bg-zinc-100 dark:bg-[#18181D] border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-[#18181B] dark:text-white">
                      <OctagonAlert className="w-3 h-3 text-[#1D3557] dark:text-zinc-300" />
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
          <div className="app-card p-12 text-center">
            <h3 className="text-base font-semibold text-[#18181B] dark:text-white">
              {subjectMode === 'math'
                ? 'Empieza a construir tu examen de Matemáticas'
                : subjectMode === 'other'
                  ? `Empieza tu examen de ${subjectName?.trim() || 'esta materia'}`
                  : 'Empieza a construir tu examen'}
            </h3>
            <p className="mt-2 text-sm text-[#52525B] dark:text-zinc-300 max-w-md mx-auto">
              {subjectMode === 'math'
                ? 'Crea reactivos matemáticos con variables aleatorias, cálculo automático, figuras geométricas 2D/3D y gráficas cartesianas.'
                : subjectMode === 'other'
                  ? 'Agrega preguntas de opción múltiple, lecturas o casos base, reactivos de Verdadero/Falso y desarrollo abierto.'
                  : 'Crea evaluaciones de cualquier materia: comprensión lectora, historia, biología, química, física o matemáticas con variables aleatorias, figuras y gráficas.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {subjectMode === 'math' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleAddPreset('math')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white text-sm font-medium hover:bg-[#142640] dark:hover:bg-[#323238]"
                  >
                    <Calculator className="w-4 h-4" />
                    <span>Operación matemática</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddPreset('figure')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg app-panel text-sm font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                  >
                    <Box className="w-4 h-4" />
                    <span>Figura 2D / 3D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddPreset('graph')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg app-panel text-sm font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>Gráfica cartesiana</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleAddPreset('mcq')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white text-sm font-medium hover:bg-[#142640] dark:hover:bg-[#323238]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Opción múltiple</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddPreset('reading')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg app-panel text-sm font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Con lectura / texto</span>
                  </button>
                  {subjectMode === 'mixed' ? (
                    <button
                      type="button"
                      onClick={() => handleAddPreset('math')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg app-panel text-sm font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                    >
                      <Calculator className="w-4 h-4" />
                      <span>Matemática aleatoria</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAddPreset('tf')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg app-panel text-sm font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                    >
                      <CheckSquare className="w-4 h-4" />
                      <span>Verdadero / Falso</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="app-card p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-base font-semibold text-[#18181B] dark:text-white tabular-nums">
                Reactivo {questions.findIndex((q) => q.id === activeQuestion.id) + 1}
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#52525B] dark:text-zinc-300">
                  <span>Puntos</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={activeQuestion.points}
                    onChange={(e) =>
                      handleUpdate(activeQuestion.id, { points: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-16 h-8 app-input px-2 text-xs font-mono tabular-nums"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#52525B] dark:text-zinc-300">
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
                    className="w-14 h-8 app-input px-2 text-xs font-mono tabular-nums"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => handleDuplicate(activeQuestion)}
                  aria-label="Duplicar reactivo"
                  className="p-1.5 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(activeQuestion.id)}
                  aria-label="Eliminar reactivo"
                  className="p-1.5 text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Subject Tag + Context / Reading Passage (shown in Mixed/Other modes, or when already populated in Math mode) */}
            {(subjectMode !== 'math' || hasContext || Boolean(activeQuestion.subjectTag?.trim())) && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label
                      htmlFor={`subj-${activeQuestion.id}`}
                      className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
                    >
                      {subjectMode === 'other'
                        ? 'Subtema o etiqueta (opcional)'
                        : 'Materia o etiqueta temática (opcional)'}
                    </label>
                    <input
                      id={`subj-${activeQuestion.id}`}
                      type="text"
                      value={activeQuestion.subjectTag ?? ''}
                      onChange={(e) => handleUpdate(activeQuestion.id, { subjectTag: e.target.value })}
                      placeholder={
                        subjectMode === 'other'
                          ? `Ej. ${subjectName?.trim() || 'Tema'} · Unidad I`
                          : 'Ej. Comprensión lectora, Biología, Historia...'
                      }
                      className="w-full h-9 app-input px-3 text-sm"
                    />
                  </div>
                  <div className="flex items-center sm:justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedContextIds((prev) => ({
                          ...prev,
                          [activeQuestion.id]: !showContextCard,
                        }))
                      }
                      className="h-9 px-3 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
                      <span>{showContextCard ? 'Ocultar lectura / caso' : 'Agregar lectura o caso base'}</span>
                      {showContextCard ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {showContextCard && (
                  <div className="app-panel p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#18181B] dark:text-white flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
                        <span>Lectura, fragmento o caso base del reactivo</span>
                      </span>
                      {hasContext && (
                        <button
                          type="button"
                          onClick={() => {
                            handleUpdate(activeQuestion.id, {
                              contextTitle: '',
                              contextText: '',
                            });
                            setExpandedContextIds((prev) => ({ ...prev, [activeQuestion.id]: false }));
                          }}
                          className="text-[11px] text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400"
                        >
                          Quitar texto
                        </button>
                      )}
                    </div>
                    <input
                      id={`ctx-title-${activeQuestion.id}`}
                      type="text"
                      value={activeQuestion.contextTitle ?? ''}
                      onChange={(e) =>
                        handleUpdate(activeQuestion.id, { contextTitle: e.target.value })
                      }
                      placeholder="Título de la lectura o fuente (opcional, ej. Fragmento literario)"
                      className="w-full h-9 app-input px-3 text-sm"
                    />
                    <textarea
                      id={`ctx-text-${activeQuestion.id}`}
                      rows={3}
                      value={activeQuestion.contextText ?? ''}
                      onChange={(e) =>
                        handleUpdate(activeQuestion.id, { contextText: e.target.value })
                      }
                      placeholder="Escribe o pega el texto de lectura, caso clínico, cita histórica o contexto del reactivo…"
                      className="w-full app-input p-3 text-sm leading-relaxed"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Statement */}
            <div>
              <label
                htmlFor={`stmt-${activeQuestion.id}`}
                className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
              >
                Pregunta o enunciado (texto fijo, igual en todas las versiones)
              </label>
              <textarea
                id={`stmt-${activeQuestion.id}`}
                rows={2}
                value={activeQuestion.statement}
                onChange={(e) => handleUpdate(activeQuestion.id, { statement: e.target.value })}
                placeholder={
                  subjectMode === 'math'
                    ? 'Ej. Resuelve la siguiente operación y simplifica el resultado:'
                    : 'Ej. De acuerdo con la lectura anterior, ¿cuál es la idea principal?'
                }
                className="w-full app-input p-3 text-sm leading-relaxed"
              />
            </div>

            {/* Numeric / Math / Geometry / Graph Tools (hidden by default in 'other' subject mode unless expanded or populated) */}
            {!showNumericToolsPanel ? (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#52525B] dark:text-zinc-400">
                  ¿Este reactivo requiere una fórmula científica, figura o gráfica?
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setShowNumericToolsInOther((prev) => ({
                      ...prev,
                      [activeQuestion.id]: true,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
                >
                  <Calculator className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
                  <span>Mostrar fórmulas / gráficas</span>
                </button>
              </div>
            ) : (
              <>
                {/* Collapsible Structural math composer */}
                <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div>
                      <span className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                        {subjectMode === 'math'
                          ? 'Estructura matemática'
                          : 'Estructura matemática (opcional)'}
                      </span>
                      <p className="text-[11px] text-[#52525B] dark:text-zinc-400">
                        Útil para ejercicios numéricos o científicos con variables aleatorias.
                      </p>
                    </div>
                    {!showMathCard ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMathIds((prev) => ({ ...prev, [activeQuestion.id]: true }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
                      >
                        <Calculator className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
                        <span>Agregar operación matemática</span>
                      </button>
                    ) : (
                      !hasMath && subjectMode !== 'math' && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMathIds((prev) => ({ ...prev, [activeQuestion.id]: false }))
                          }
                          className="text-xs text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white"
                        >
                          Ocultar editor matemático
                        </button>
                      )
                    )}
                  </div>

                  {showMathCard && (
                    <MathComposer
                      expression={activeQuestion.expression}
                      onChange={(next) => {
                        const patch: Partial<Question> = { expression: next };
                        if (activeQuestion.answerMode === 'open' && isExpressionEvaluatable(next)) {
                          patch.answerMode = 'auto';
                        }
                        if (activeQuestion.graph?.syncWithExpression) {
                          const synced = deriveGraphSyncFromExpression(next, activeQuestion.graph);
                          if (synced) {
                            patch.graph = {
                              ...synced.graph,
                              tangentLine: activeQuestion.graph.tangentLine ?? synced.graph.tangentLine,
                              points: activeQuestion.graph.points ?? synced.graph.points,
                              autoFitBounds:
                                activeQuestion.graph.autoFitBounds ?? synced.graph.autoFitBounds,
                              caption: activeQuestion.graph.caption,
                              size: activeQuestion.graph.size,
                              align: activeQuestion.graph.align,
                              showGrid: activeQuestion.graph.showGrid,
                              showAxes: activeQuestion.graph.showAxes,
                              showNumbers: activeQuestion.graph.showNumbers,
                              showLabels: activeQuestion.graph.showLabels,
                              syncWithExpression: true,
                            };
                          }
                        }
                        handleUpdate(activeQuestion.id, patch);
                      }}
                    />
                  )}
                </div>

                {/* 2D / 3D geometric figure gallery attachment */}
                <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                        Figura geométrica 2D / 3D (opcional)
                      </span>
                      <p className="text-[11px] text-[#52525B] dark:text-zinc-400">
                        Agrega diagramas vectoriales para problemas de áreas, perímetros o volúmenes.
                      </p>
                    </div>
                    {!activeQuestion.figure && (
                      <button
                        type="button"
                        onClick={() => setFigureGalleryOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
                      >
                        <Box className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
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
                <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                        Gráfica cartesiana (opcional)
                      </span>
                      <p className="text-[11px] text-[#52525B] dark:text-zinc-400">
                        Agrega planos cartesianos con ecuaciones, integrales sombreadas, tangentes o intersecciones.
                      </p>
                    </div>
                    {!activeQuestion.graph && (
                      <div className="flex flex-wrap items-center gap-2">
                        {activeGraphLinkDesc && (
                          <button
                            type="button"
                            disabled={activeGraphLinkDesc.supported === false}
                            title={activeGraphLinkDesc.reason}
                            onClick={() => {
                              const synced = deriveGraphSyncFromExpression(activeQuestion.expression);
                              if (synced) {
                                handleUpdate(activeQuestion.id, { graph: synced.graph });
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white text-xs font-medium hover:bg-[#142640] dark:hover:bg-[#323238] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>{activeGraphLinkDesc.label}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setGraphGalleryOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
                        >
                          <TrendingUp className="w-3.5 h-3.5 text-[#1D3557] dark:text-zinc-300" />
                          <span>Galería de gráficas</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {!activeQuestion.graph && activeGraphLinkDesc?.reason && (
                    <p className="text-[11px] text-[#B45309] dark:text-amber-300">
                      {activeGraphLinkDesc.reason}
                    </p>
                  )}

                  {activeQuestion.graph && (
                    <QuestionGraphCard
                      graph={activeQuestion.graph}
                      expression={activeQuestion.expression}
                      sampleSlotLabelMap={sampleSlotLabelMap}
                      onRegenerateSample={() => setPreviewTick((t) => t + 1)}
                      onChange={(nextGraph) => handleUpdate(activeQuestion.id, { graph: nextGraph })}
                      onApplyExpression={(nextExpr, nextGraph) => {
                        const patch: Partial<Question> = {
                          expression: nextExpr,
                          ...(nextGraph ? { graph: nextGraph } : {}),
                        };
                        if (
                          (activeQuestion.answerMode === 'open' || activeQuestion.answerMode === 'manual') &&
                          isExpressionEvaluatable(nextExpr)
                        ) {
                          patch.answerMode = 'auto';
                        }
                        setExpandedMathIds((prev) => ({ ...prev, [activeQuestion.id]: true }));
                        handleUpdate(activeQuestion.id, patch);
                      }}
                      onOpenGallery={() => setGraphGalleryOpen(true)}
                      onRemove={() => handleUpdate(activeQuestion.id, { graph: undefined })}
                    />
                  )}
                </div>
              </>
            )}

            {/* Answer options configuration */}
            <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                  Opciones y respuesta correcta ({activeLetters[0]}–{activeLetters[activeLetters.length - 1]})
                </span>
                <div className="flex items-center gap-1 p-1 rounded-lg app-panel">
                  {(subjectMode !== 'other' || canAutoEvaluate || activeQuestion.answerMode === 'auto') && (
                    <button
                      type="button"
                      onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'auto' })}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        activeQuestion.answerMode === 'auto'
                          ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                          : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                      }`}
                    >
                      Cálculo automático
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'manual' })}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      activeQuestion.answerMode === 'manual'
                        ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                        : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    Opciones fijas
                  </button>
                  {!canAutoEvaluate && (
                    <button
                      type="button"
                      onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'open' })}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        activeQuestion.answerMode === 'open'
                          ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                          : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                      }`}
                    >
                      Pregunta abierta
                    </button>
                  )}
                </div>
              </div>

              {activeQuestion.answerMode === 'open' ? (
                <div className="app-panel p-4 space-y-3">
                  {activeQuestion.expression.length > 0 && sampleResult && (
                    sampleResult.graph ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs text-[#52525B] dark:text-zinc-400">Ejemplo aleatorio:</span>
                          <button
                            type="button"
                            onClick={() => setPreviewTick((t) => t + 1)}
                            className="text-xs font-medium text-[#1D3557] dark:text-zinc-200 hover:underline whitespace-nowrap"
                          >
                            Probar otro valor
                          </button>
                        </div>
                        <div className="bg-white dark:bg-[#0C0C0F] rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col sm:flex-row items-center justify-center gap-6 text-[#18181B] dark:text-white">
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
                          <span className="text-xs text-[#52525B] dark:text-zinc-400">Ejemplo aleatorio:</span>
                          <MathView nodes={sampleResult.resolvedExpression} size="sm" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewTick((t) => t + 1)}
                          className="text-xs font-medium text-[#1D3557] dark:text-zinc-200 hover:underline whitespace-nowrap"
                        >
                          Probar otro valor
                        </button>
                      </div>
                    )
                  )}
                  <p className="text-xs text-[#52525B] dark:text-zinc-300 leading-relaxed">
                    Este reactivo se imprimirá como <strong className="font-medium text-[#18181B] dark:text-white">pregunta abierta</strong> sin incisos A–{activeLetters[activeLetters.length - 1]}. En la hoja de alveolos aparecerá marcado como «Abierta» para conservar la numeración del resto del examen.
                  </p>
                  <p className="text-[11px] text-[#52525B] dark:text-zinc-400">
                    Se mostrarán {activeQuestion.workSpaceLines} {activeQuestion.workSpaceLines === 1 ? 'renglón' : 'renglones'} para responder. Puedes ajustar la cantidad arriba o añadir una nota de referencia en la clave del docente.
                  </p>
                </div>
              ) : activeQuestion.answerMode === 'auto' && sampleResult ? (
                <div className="app-panel p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                      <span className="text-xs text-[#52525B] dark:text-zinc-400">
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
                      className="text-xs font-medium text-[#1D3557] dark:text-zinc-200 hover:underline whitespace-nowrap"
                    >
                      Probar otro valor
                    </button>
                  </div>

                  {sampleResult.evaluatedFigureFormula && sampleResult.figure && (
                    <div className="bg-white dark:bg-[#0C0C0F] rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 flex justify-center">
                      <div className="w-full max-w-[160px]">
                        <GeometryFigureSvg
                          figure={sampleResult.figure}
                          className="w-full h-auto aspect-[4/3]"
                        />
                      </div>
                    </div>
                  )}

                  {sampleResult.graph && sampleResult.resolvedExpression.length > 0 ? (
                    <div className="bg-white dark:bg-[#0C0C0F] rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col sm:flex-row items-center justify-center gap-6 text-[#18181B] dark:text-white">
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
                      <div className="bg-white dark:bg-[#0C0C0F] rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 flex justify-center">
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
                    <p className="text-xs text-[#B45309] dark:text-amber-300">{sampleResult.constraintWarning}</p>
                  )}

                  {sampleResult.evaluationStatus === 'exact' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                      {sampleResult.options.map((opt) => (
                        <div
                          key={opt.letter}
                          className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                            opt.isCorrect
                              ? 'bg-[#EFF6FF] dark:bg-[#27272A] border-[#1D3557] dark:border-zinc-400 text-[#1D3557] dark:text-white font-medium'
                              : 'bg-white dark:bg-[#121216] border-zinc-200 dark:border-zinc-800 text-[#52525B] dark:text-zinc-300'
                          }`}
                        >
                          <span className="font-mono font-semibold">{opt.letter})</span>
                          <span className="math-serif truncate">{opt.label}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-[#52525B] dark:text-zinc-300 pt-2 border-t border-zinc-200 dark:border-zinc-800 leading-relaxed">
                      Esta pregunta no tiene operación matemática evaluable automáticamente. Usa{' '}
                      <button
                        type="button"
                        onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'manual' })}
                        className="text-[#1D3557] dark:text-white font-medium underline underline-offset-2"
                      >
                        Opciones fijas (evaluadas por el creador)
                      </button>{' '}
                      o márcala como{' '}
                      <button
                        type="button"
                        onClick={() => handleUpdate(activeQuestion.id, { answerMode: 'open' })}
                        className="text-[#1D3557] dark:text-white font-medium underline underline-offset-2"
                      >
                        Pregunta abierta
                      </button>
                      .
                    </div>
                  )}
                </div>
              ) : (
                <div className="app-panel p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#18181B] dark:text-white">
                      Opciones evaluadas por el creador
                    </span>
                    <button
                      type="button"
                      onClick={() => applyTrueFalseOptions(activeQuestion)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-[#1D3557] dark:text-zinc-200 hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors"
                    >
                      Rellenar Verdadero / Falso
                    </button>
                  </div>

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
                            className="accent-[#1D3557] dark:accent-zinc-300"
                          />
                          <label
                            htmlFor={`opt-radio-${activeQuestion.id}-${letter}`}
                            className="font-mono text-xs font-semibold w-5 text-[#18181B] dark:text-white"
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
                            placeholder={
                              letter === 'C' || letter === 'D' || letter === 'E'
                                ? `Respuesta para ${letter} (opcional si solo usas anteriores)`
                                : `Respuesta para ${letter}`
                            }
                            className="flex-1 h-9 app-input px-3 text-sm"
                          />
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#52525B] dark:text-zinc-400 pt-1">
                    Marca el círculo de la respuesta correcta para la hoja clave y OMR. Si dejas las últimas casillas vacías (por ejemplo solo A y B en Verdadero/Falso), el PDF y los alveolos mostrarán únicamente esas opciones.
                  </p>
                </div>
              )}
            </div>

            {/* Section & standalone DETENGASE page controls */}
            <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                Sección y hoja de pausa («DETÉNGASE»)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`sec-${activeQuestion.id}`}
                    className="block text-[11px] text-[#52525B] dark:text-zinc-400 mb-1"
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
                    placeholder="Ej. Sección I — Comprensión Lectora"
                    className="w-full h-9 app-input px-3 text-sm"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs text-[#18181B] dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(activeQuestion.stopAfter)}
                      onChange={(e) =>
                        handleUpdate(activeQuestion.id, { stopAfter: e.target.checked })
                      }
                      className="accent-[#1D3557] dark:accent-zinc-300"
                    />
                    <span>Agregar hoja «DETÉNGASE» después de este reactivo</span>
                  </label>
                </div>
              </div>
              {activeQuestion.stopAfter && (
                <div>
                  <label
                    htmlFor={`stop-msg-${activeQuestion.id}`}
                    className="block text-[11px] text-[#52525B] dark:text-zinc-400 mb-1"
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
                    className="w-full h-9 app-input px-3 text-sm"
                  />
                </div>
              )}
            </div>

            {/* Optional teacher-only note */}
            <div>
              <label
                htmlFor={`note-${activeQuestion.id}`}
                className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
              >
                Nota para el profesor (solo aparece en la clave separada)
              </label>
              <input
                id={`note-${activeQuestion.id}`}
                type="text"
                value={activeQuestion.teacherNote}
                onChange={(e) => handleUpdate(activeQuestion.id, { teacherNote: e.target.value })}
                placeholder="Ej. Criterio de evaluación o respuesta modelo"
                className="w-full h-9 app-input px-3 text-sm"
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
    </div>
  );
}
