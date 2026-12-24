import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  BubbleSheetColumnsMode,
  BubbleSheetDesignConfig,
  BubbleSheetHeaderAlign,
  BubbleSheetShape,
  CoverTextFont,
  Exam,
  ExportSettings,
  PdfDesignConfig,
  PdfMathFont,
  PdfSealColorMode,
} from '../types/exam';
import {
  COVER_FONT_GROUPS,
  COVER_FONT_OPTIONS,
  fontFamilyCssFor,
} from '../lib/coverStyle';
import { generateExamVersions } from '../lib/mathEngine';
import {
  createDefaultBubbleSheetDesign,
  createDefaultPdfDesign,
  deriveSealColorFromCode,
  getPdfPageStructure,
  normalizeBubbleSheetDesign,
  normalizeHexColor,
  normalizePdfDesign,
  PDF_COLOR_PRESETS,
  PDF_MATH_FONT_OPTIONS,
  resolveSealColorHex,
} from '../lib/pdfDesign';
import { buildSingleExamPdfBytes } from '../lib/pdfExport';
import { PdfPageCanvas } from './PdfPageCanvas';

interface PdfDesignEditorProps {
  exam: Exam;
  onChangeDesign: (next: PdfDesignConfig) => void;
  onUpdateExportSettings?: (patch: Partial<ExportSettings>) => void;
  onChangeAnswerSheetInstructions?: (next: string) => void;
}

type PreviewSection = 'cover' | 'sheet' | 'questions';
type SheetEditorTab = 'texts' | 'elements' | 'colors' | 'typography' | 'bubbles';

const SAMPLE_PREVIEW_EXAM_QUESTIONS: Exam['questions'] = [
  {
    id: 'design_sample_1',
    sectionTitle: 'Sección I · Ciencias y Matemáticas',
    subjectTag: 'Cálculo y Análisis',
    contextTitle: 'Contexto del ejercicio',
    contextText:
      'Las tasas de variación permiten modelar la acumulación neta de magnitudes físicas en un intervalo continuo.',
    statement: 'Resuelve la siguiente integral definida y selecciona la opción correcta:',
    expression: [
      {
        id: 'smp_int',
        type: 'integral',
        definite: true,
        lower: [{ id: 'smp_l', type: 'number', value: '0' }],
        upper: [{ id: 'smp_u', type: 'number', value: '3' }],
        integrand: [
          { id: 'smp_2', type: 'number', value: '2' },
          { id: 'smp_x', type: 'var', symbol: 'x' },
          { id: 'smp_plus', type: 'op', symbol: '+' },
          { id: 'smp_1', type: 'number', value: '1' },
        ],
        variable: 'x',
      },
    ],
    points: 10,
    workSpaceLines: 2,
    answerMode: 'auto',
    manualOptions: [
      { letter: 'A', text: '' },
      { letter: 'B', text: '' },
      { letter: 'C', text: '' },
      { letter: 'D', text: '' },
      { letter: 'E', text: '' },
    ],
    manualCorrect: 'A',
    teacherNote: '',
  },
];

interface ColorFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

function ColorField({ id, label, value, onChange }: ColorFieldProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="app-panel p-2.5 flex items-center justify-between gap-2.5">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-xs font-medium text-[#18181B] dark:text-white truncate">
          {label}
        </label>
        <input
          type="text"
          aria-label={`Código hexadecimal de ${label}`}
          value={draft}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const normalized = normalizeHexColor(raw, '');
            if (normalized) onChange(normalized);
          }}
          onBlur={() => setDraft(value)}
          maxLength={7}
          className="mt-0.5 w-20 bg-transparent text-[11px] font-mono uppercase text-[#52525B] dark:text-zinc-400 focus:outline-none focus:text-[#18181B] dark:focus:text-white"
        />
      </div>
      <input
        id={id}
        type="color"
        value={value}
        onChange={(e) => onChange(normalizeHexColor(e.target.value, value))}
        className="w-9 h-8 p-0.5 bg-white dark:bg-[#0C0C0F] rounded-md border border-zinc-300 dark:border-zinc-700 cursor-pointer shrink-0"
      />
    </div>
  );
}

interface SizeSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: 'pt' | 'mm' | '%';
  onChange: (val: number) => void;
}

function SizeSlider({
  id,
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: SizeSliderProps) {
  return (
    <div className="app-panel p-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-medium text-[#18181B] dark:text-white">
          {label}
        </label>
        <div className="inline-flex items-center gap-1 shrink-0">
          <input
            id={`${id}-num`}
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => {
              const raw = Number(e.target.value);
              if (Number.isFinite(raw)) {
                onChange(Math.max(min, Math.min(max, raw)));
              }
            }}
            className="w-16 h-7 app-input px-1.5 text-xs font-mono tabular-nums text-right"
          />
          <span className="font-mono text-[11px] text-[#52525B] dark:text-zinc-400">{unit}</span>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#1D3557] dark:accent-zinc-300"
      />
    </div>
  );
}

interface VisibilityToggleProps {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

function VisibilityToggle({
  id,
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: VisibilityToggleProps) {
  return (
    <label
      htmlFor={id}
      className={`flex items-start gap-2.5 p-2.5 app-panel transition-colors ${
        disabled
          ? 'opacity-50 cursor-not-allowed'
          : 'cursor-pointer hover:border-[#1D3557]/40 dark:hover:border-zinc-500'
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 accent-[#1D3557] dark:accent-zinc-300"
      />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-[#18181B] dark:text-white">{label}</span>
        {hint && <span className="block text-[11px] text-[#52525B] dark:text-zinc-400 mt-0.5">{hint}</span>}
      </span>
    </label>
  );
}

export function PdfDesignEditor({
  exam,
  onChangeDesign,
  onUpdateExportSettings,
  onChangeAnswerSheetInstructions,
}: PdfDesignEditorProps) {
  const design = useMemo(() => normalizePdfDesign(exam.pdfDesign), [exam.pdfDesign]);
  const bubbleSheet = useMemo(
    () => normalizeBubbleSheetDesign(design.bubbleSheet),
    [design.bubbleSheet]
  );
  const structure = useMemo(() => getPdfPageStructure(design), [design]);

  const [previewSection, setPreviewSection] = useState<PreviewSection>('questions');
  const [sheetTab, setSheetTab] = useState<SheetEditorTab>('texts');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [generating, setGenerating] = useState(false);
  const hasGeneratedRef = useRef(false);

  // Ensure active preview tab stays valid when cover or bubble sheet are toggled off
  useEffect(() => {
    if (previewSection === 'cover' && !design.includeCover) {
      setPreviewSection('questions');
    } else if (previewSection === 'sheet' && !design.includeBubbleSheet) {
      setPreviewSection('questions');
    }
  }, [previewSection, design.includeCover, design.includeBubbleSheet]);

  const isSampleExam = exam.questions.length === 0;
  const previewExam = useMemo<Exam>(
    () =>
      isSampleExam
        ? {
            ...exam,
            questions: SAMPLE_PREVIEW_EXAM_QUESTIONS,
            pdfDesign: design,
          }
        : {
            ...exam,
            pdfDesign: design,
          },
    [exam, design, isSampleExam]
  );

  const previewVersion = useMemo(
    () => generateExamVersions(previewExam, 1)[0],
    [previewExam]
  );

  useEffect(() => {
    if (!previewVersion) {
      setPdfBytes(null);
      return;
    }

    let cancelled = false;
    const delayMs = hasGeneratedRef.current ? 180 : 0;
    const timer = window.setTimeout(() => {
      setGenerating(true);
      buildSingleExamPdfBytes(previewExam, previewVersion)
        .then((bytes) => {
          if (!cancelled) {
            hasGeneratedRef.current = true;
            setPdfBytes(bytes);
          }
        })
        .catch(() => {
          // Keep last valid rendered preview on transient errors
        })
        .finally(() => {
          if (!cancelled) setGenerating(false);
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [previewExam, previewVersion]);

  const updateDesign = (patch: Partial<PdfDesignConfig>) => {
    onChangeDesign(normalizePdfDesign({ ...design, ...patch }));
  };

  const updateBubbleSheet = (patch: Partial<BubbleSheetDesignConfig>) => {
    onChangeDesign(
      normalizePdfDesign({
        ...design,
        bubbleSheet: normalizeBubbleSheetDesign({ ...bubbleSheet, ...patch }),
      })
    );
    if (design.includeBubbleSheet && previewSection !== 'sheet') {
      setPreviewSection('sheet');
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = PDF_COLOR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateDesign(preset.colors);
  };

  const isPresetActive = (preset: (typeof PDF_COLOR_PRESETS)[number]) =>
    preset.colors.primaryTextColor === design.primaryTextColor &&
    preset.colors.secondaryTextColor === design.secondaryTextColor &&
    preset.colors.accentColor === design.accentColor &&
    preset.colors.mathColor === design.mathColor &&
    preset.colors.coverTitleColor === design.coverTitleColor &&
    preset.colors.dividerColor === design.dividerColor;

  const isA4 = exam.exportSettings.paperSize === 'a4';
  const aspectClass = isA4 ? 'aspect-[210/297]' : 'aspect-[8.5/11]';
  const paperLabel = isA4 ? 'A4 · 210 × 297 mm' : 'Carta · 215.9 × 279.4 mm';

  const targetPageInfo = useMemo(() => {
    if (previewSection === 'cover' && structure.coverPageNumber !== null) {
      return { pageNumber: structure.coverPageNumber, label: `Página ${structure.coverPageNumber}` };
    }
    if (previewSection === 'sheet' && structure.bubbleSheetPageNumber !== null) {
      return {
        pageNumber: structure.bubbleSheetPageNumber,
        label: `Página ${structure.bubbleSheetPageNumber}`,
      };
    }
    return {
      pageNumber: structure.questionsStartPageNumber,
      label:
        numPages > structure.questionsStartPageNumber
          ? `Páginas ${structure.questionsStartPageNumber}–${numPages}`
          : `Página ${structure.questionsStartPageNumber}`,
    };
  }, [previewSection, structure, numPages]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      {/* Left: PDF Design Controls */}
      <div className="lg:col-span-6 space-y-8 app-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold tracking-tight text-[#18181B] dark:text-white">
              Editor de diseño del PDF
            </h2>
            <p className="mt-1 text-sm text-[#52525B] dark:text-zinc-300">
              Personaliza qué elementos aparecen en el examen, colores de texto, tipografías, tamaños y márgenes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onChangeDesign(createDefaultPdfDesign());
              onUpdateExportSettings?.({ showOptionsOnExam: true });
            }}
            className="h-9 px-3 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 hover:text-[#1D3557] dark:hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restablecer diseño</span>
          </button>
        </div>

        {/* 1. Color Palette & Custom Colors */}
        <section aria-labelledby="design-colors-heading" className="space-y-3">
          <div>
            <h3 id="design-colors-heading" className="text-sm font-semibold text-[#18181B] dark:text-white">
              1. Paleta y colores de letra
            </h3>
            <p className="text-xs text-[#52525B] dark:text-zinc-400">
              Elige una paleta editorial o ajusta cada color de forma independiente.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PDF_COLOR_PRESETS.map((preset) => {
              const active = isPresetActive(preset);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  aria-pressed={active}
                  className={`p-3 text-left app-panel transition-colors ${
                    active
                      ? 'border-[#1D3557] dark:border-zinc-400 ring-1 ring-[#1D3557]/30 dark:ring-zinc-400/40'
                      : 'hover:border-[#1D3557]/35 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#18181B] dark:text-white">{preset.name}</span>
                    <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                      <span
                        className="w-3 h-3 rounded-sm border border-black/15"
                        style={{ backgroundColor: preset.colors.primaryTextColor }}
                      />
                      <span
                        className="w-3 h-3 rounded-sm border border-black/15"
                        style={{ backgroundColor: preset.colors.accentColor }}
                      />
                      <span
                        className="w-3 h-3 rounded-sm border border-black/15"
                        style={{ backgroundColor: preset.colors.coverTitleColor }}
                      />
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#52525B] dark:text-zinc-400 leading-snug">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <ColorField
              id="pdf-color-primary"
              label="Texto principal"
              value={design.primaryTextColor}
              onChange={(primaryTextColor) => updateDesign({ primaryTextColor })}
            />
            <ColorField
              id="pdf-color-secondary"
              label="Texto secundario y pies"
              value={design.secondaryTextColor}
              onChange={(secondaryTextColor) => updateDesign({ secondaryTextColor })}
            />
            <ColorField
              id="pdf-color-accent"
              label="Títulos, números y acentos"
              value={design.accentColor}
              onChange={(accentColor) => updateDesign({ accentColor })}
            />
            <ColorField
              id="pdf-color-math"
              label="Operaciones matemáticas"
              value={design.mathColor}
              onChange={(mathColor) => updateDesign({ mathColor })}
            />
            <ColorField
              id="pdf-color-cover-title"
              label="Título de carátula"
              value={design.coverTitleColor}
              onChange={(coverTitleColor) => updateDesign({ coverTitleColor })}
            />
            <ColorField
              id="pdf-color-divider"
              label="Líneas divisorias y renglones"
              value={design.dividerColor}
              onChange={(dividerColor) => updateDesign({ dividerColor })}
            />
          </div>
        </section>

        {/* 2. Typefaces */}
        <section aria-labelledby="design-fonts-heading" className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
          <div>
            <h3 id="design-fonts-heading" className="text-sm font-semibold text-[#18181B] dark:text-white">
              2. Tipografías del examen
            </h3>
            <p className="text-xs text-[#52525B] dark:text-zinc-400">
              Incluye Serifa, Rockwell y las {COVER_FONT_OPTIONS.length} fuentes del catálogo para títulos, enunciados y encabezados.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="app-panel p-3">
              <label
                htmlFor="pdf-font-heading"
                className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
              >
                Títulos, secciones y numeración
              </label>
              <select
                id="pdf-font-heading"
                value={design.headingFont}
                onChange={(e) => updateDesign({ headingFont: e.target.value as CoverTextFont })}
                style={{ fontFamily: fontFamilyCssFor(design.headingFont) }}
                className="w-full h-9 app-input px-2.5 text-sm"
              >
                {COVER_FONT_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
                      <option
                        key={opt.id}
                        value={opt.id}
                        style={{ fontFamily: opt.cssFamily }}
                      >
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="app-panel p-3">
              <label
                htmlFor="pdf-font-body"
                className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
              >
                Enunciados y opciones múltiples
              </label>
              <select
                id="pdf-font-body"
                value={design.bodyFont}
                onChange={(e) => updateDesign({ bodyFont: e.target.value as CoverTextFont })}
                style={{ fontFamily: fontFamilyCssFor(design.bodyFont) }}
                className="w-full h-9 app-input px-2.5 text-sm"
              >
                {COVER_FONT_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
                      <option
                        key={opt.id}
                        value={opt.id}
                        style={{ fontFamily: opt.cssFamily }}
                      >
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="app-panel p-3">
              <label
                htmlFor="pdf-font-chrome"
                className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
              >
                Encabezado y pie de página
              </label>
              <select
                id="pdf-font-chrome"
                value={design.chromeFont}
                onChange={(e) => updateDesign({ chromeFont: e.target.value as CoverTextFont })}
                style={{ fontFamily: fontFamilyCssFor(design.chromeFont) }}
                className="w-full h-9 app-input px-2.5 text-sm"
              >
                {COVER_FONT_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
                      <option
                        key={opt.id}
                        value={opt.id}
                        style={{ fontFamily: opt.cssFamily }}
                      >
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="app-panel p-3">
              <label
                htmlFor="pdf-font-math"
                className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
              >
                Expresiones matemáticas
              </label>
              <select
                id="pdf-font-math"
                value={design.mathFont}
                onChange={(e) => updateDesign({ mathFont: e.target.value as PdfMathFont })}
                className="w-full h-9 app-input px-2.5 text-sm"
              >
                {PDF_MATH_FONT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* 3. Sizes, Margins & Columns */}
        <section aria-labelledby="design-sizes-heading" className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
          <div>
            <h3 id="design-sizes-heading" className="text-sm font-semibold text-[#18181B] dark:text-white">
              3. Tamaños, márgenes y distribución
            </h3>
            <p className="text-xs text-[#52525B] dark:text-zinc-400">
              Controla el tamaño tipográfico, aire entre bloques y columnas de respuesta.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SizeSlider
              id="pdf-size-statement"
              label="Texto de enunciados"
              value={design.statementSizePt}
              min={9}
              max={15}
              step={0.5}
              unit="pt"
              onChange={(statementSizePt) => updateDesign({ statementSizePt })}
            />
            <SizeSlider
              id="pdf-size-math"
              label="Fórmulas y operaciones"
              value={design.mathSizePt}
              min={9}
              max={18}
              step={0.5}
              unit="pt"
              onChange={(mathSizePt) => updateDesign({ mathSizePt })}
            />
            <SizeSlider
              id="pdf-size-options"
              label="Opciones múltiples"
              value={design.optionsSizePt}
              min={8}
              max={14}
              step={0.5}
              unit="pt"
              onChange={(optionsSizePt) => updateDesign({ optionsSizePt })}
            />
            <SizeSlider
              id="pdf-size-section"
              label="Títulos de sección"
              value={design.sectionTitleSizePt}
              min={8}
              max={16}
              step={0.5}
              unit="pt"
              onChange={(sectionTitleSizePt) => updateDesign({ sectionTitleSizePt })}
            />
            <SizeSlider
              id="pdf-size-chrome"
              label="Encabezado y pie"
              value={design.chromeSizePt}
              min={6.5}
              max={11}
              step={0.5}
              unit="pt"
              onChange={(chromeSizePt) => updateDesign({ chromeSizePt })}
            />
            <SizeSlider
              id="pdf-size-margin"
              label="Margen lateral de página"
              value={design.marginMm}
              min={12}
              max={30}
              step={1}
              unit="mm"
              onChange={(marginMm) => updateDesign({ marginMm })}
            />
            <SizeSlider
              id="pdf-size-qgap"
              label="Separación entre preguntas"
              value={design.questionGapMm}
              min={4}
              max={16}
              step={0.5}
              unit="mm"
              onChange={(questionGapMm) => updateDesign({ questionGapMm })}
            />
            <SizeSlider
              id="pdf-size-optgap"
              label="Distancia antes de opciones"
              value={design.optionsGapMm}
              min={2}
              max={12}
              step={0.5}
              unit="mm"
              onChange={(optionsGapMm) => updateDesign({ optionsGapMm })}
            />
          </div>

          <div className="app-panel p-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-medium text-[#18181B] dark:text-white">
                Columnas de opción múltiple
              </span>
              <span className="text-[11px] text-[#52525B] dark:text-zinc-400">
                Usa 1 columna para respuestas largas o gráficas amplias.
              </span>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg app-card">
              {([2, 1] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => updateDesign({ optionsColumns: cols })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    design.optionsColumns === cols
                      ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  {cols === 2 ? '2 columnas' : '1 columna'}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Visibility Toggles */}
        <section aria-labelledby="design-visibility-heading" className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
          <div>
            <h3 id="design-visibility-heading" className="text-sm font-semibold text-[#18181B] dark:text-white">
              4. Elementos visibles en el PDF
            </h3>
            <p className="text-xs text-[#52525B] dark:text-zinc-400">
              Activa o desactiva páginas y detalles del examen sin perder tu contenido.
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-400 uppercase tracking-wider">
              Páginas del cuadernillo
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VisibilityToggle
                id="vis-include-cover"
                label="Incluir carátula"
                hint="Portada inicial con título y datos."
                checked={design.includeCover}
                onChange={(includeCover) => updateDesign({ includeCover })}
              />
              <VisibilityToggle
                id="vis-include-bubble"
                label="Incluir hoja de alveolos"
                hint="Hoja OMR para lectura automática."
                checked={design.includeBubbleSheet}
                onChange={(includeBubbleSheet) => updateDesign({ includeBubbleSheet })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-400 uppercase tracking-wider">
              Contenido de la carátula
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VisibilityToggle
                id="vis-cover-meta"
                label="Resumen de puntaje y tiempo"
                hint="Muestra reactivos, puntaje total, docente y duración."
                checked={design.showCoverMetadata}
                disabled={!design.includeCover}
                onChange={(showCoverMetadata) => updateDesign({ showCoverMetadata })}
              />
              <VisibilityToggle
                id="vis-cover-student"
                label="Recuadro del estudiante"
                hint="Líneas para nombre, matrícula y grupo."
                checked={design.showCoverStudentBox}
                disabled={!design.includeCover}
                onChange={(showCoverStudentBox) => updateDesign({ showCoverStudentBox })}
              />
              <VisibilityToggle
                id="vis-cover-instr"
                label="Instrucciones generales"
                hint="Bloque de indicaciones en la portada."
                checked={design.showCoverInstructions}
                disabled={!design.includeCover}
                onChange={(showCoverInstructions) => updateDesign({ showCoverInstructions })}
              />
              <VisibilityToggle
                id="vis-unique-id"
                label="Código único de versión (ID)"
                hint="Identificador discreto en portada y pie."
                checked={design.showUniqueId}
                onChange={(showUniqueId) => updateDesign({ showUniqueId })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-400 uppercase tracking-wider">
              Hojas de preguntas
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VisibilityToggle
                id="vis-page-header"
                label="Encabezado superior"
                hint="Título y versión arriba de cada página."
                checked={design.showPageHeader}
                onChange={(showPageHeader) => updateDesign({ showPageHeader })}
              />
              <VisibilityToggle
                id="vis-page-footer"
                label="Pie de página y numeración"
                hint="Código y número de página al calce."
                checked={design.showPageFooter}
                onChange={(showPageFooter) => updateDesign({ showPageFooter })}
              />
              <VisibilityToggle
                id="vis-section-headers"
                label="Títulos de sección"
                hint="Separadores temáticos entre bloques."
                checked={design.showSectionHeaders}
                onChange={(showSectionHeaders) => updateDesign({ showSectionHeaders })}
              />
              <VisibilityToggle
                id="vis-q-points"
                label="Puntaje por reactivo (pts)"
                hint="Etiqueta de puntos junto al número."
                checked={design.showQuestionPoints}
                onChange={(showQuestionPoints) => updateDesign({ showQuestionPoints })}
              />
              {onUpdateExportSettings && (
                <VisibilityToggle
                  id="vis-options-on-exam"
                  label="Mostrar opciones múltiples"
                  hint="Desactívalo si el alumno solo responde con desarrollo."
                  checked={exam.exportSettings.showOptionsOnExam}
                  onChange={(showOptionsOnExam) =>
                    onUpdateExportSettings({ showOptionsOnExam })
                  }
                />
              )}
              <VisibilityToggle
                id="vis-q-divider"
                label="Línea divisoria entre reactivos"
                hint="Regla horizontal al final de cada problema."
                checked={design.showQuestionDivider}
                onChange={(showQuestionDivider) => updateDesign({ showQuestionDivider })}
              />
              <VisibilityToggle
                id="vis-work-lines"
                label="Renglones de procedimiento"
                hint="Líneas para escribir desarrollo debajo de la pregunta."
                checked={design.showWorkSpaceLines}
                onChange={(showWorkSpaceLines) => updateDesign({ showWorkSpaceLines })}
              />
            </div>
          </div>
        </section>

        {/* 5. Discreet Right-Edge Seal (< Half Circle) */}
        <section aria-labelledby="design-seal-heading" className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
          <div>
            <h3 id="design-seal-heading" className="text-sm font-semibold text-[#18181B] dark:text-white">
              5. Sello discreto en borde derecho
            </h3>
            <p className="text-xs text-[#52525B] dark:text-zinc-400">
              Agrega un arco menor a medio círculo de color puro en el borde derecho superior-medio de la carátula.
            </p>
          </div>

          <VisibilityToggle
            id="vis-right-edge-seal"
            label="Sellar carátula con arco discreto al borde derecho"
            hint="Aparece únicamente en la carátula; es menor a medio círculo y su color varía según el código ID o tu selección."
            checked={design.showRightEdgeSeal}
            onChange={(showRightEdgeSeal) => {
              updateDesign({ showRightEdgeSeal });
              if (showRightEdgeSeal && design.includeCover) {
                setPreviewSection('cover');
              }
            }}
          />

          <div
            className={`app-panel p-3.5 space-y-3 transition-opacity ${
              design.showRightEdgeSeal ? '' : 'opacity-50 pointer-events-none'
            }`}
          >
            <div>
              <span className="block text-xs font-medium text-[#18181B] dark:text-white mb-1.5">
                Color del sello
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 rounded-lg app-card">
                {(
                  [
                    ['auto', 'Según código ID'],
                    ['exam', 'Color del examen'],
                    ['custom', 'Color fijo'],
                  ] as Array<[PdfSealColorMode, string]>
                ).map(([modeId, label]) => (
                  <button
                    key={modeId}
                    type="button"
                    disabled={!design.showRightEdgeSeal}
                    onClick={() => updateDesign({ sealColorMode: modeId })}
                    aria-pressed={design.sealColorMode === modeId}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      design.sealColorMode === modeId
                        ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                        : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {design.sealColorMode === 'auto' && previewVersion && (
              <div className="flex items-center justify-between gap-3 app-card px-3 py-2">
                <span className="text-xs text-[#52525B] dark:text-zinc-300">
                  Cambia automáticamente según el código único de cada examen (vista actual:{' '}
                  <span className="font-mono font-semibold text-[#18181B] dark:text-white">
                    {previewVersion.uniqueCode}
                  </span>
                  ).
                </span>
                <span
                  className="inline-flex items-center gap-1.5 shrink-0 text-[11px] font-mono text-[#18181B] dark:text-white"
                  aria-label="Color generado para este código"
                >
                  <span
                    className="w-4 h-4 rounded-sm border border-black/15"
                    style={{
                      backgroundColor: deriveSealColorFromCode(previewVersion.uniqueCode),
                    }}
                  />
                  {deriveSealColorFromCode(previewVersion.uniqueCode)}
                </span>
              </div>
            )}

            {design.sealColorMode === 'exam' && (
              <div className="space-y-2">
                <ColorField
                  id="pdf-seal-exam-color"
                  label="Color del examen (títulos, acentos y sello)"
                  value={design.accentColor}
                  onChange={(accentColor) => updateDesign({ accentColor })}
                />
              </div>
            )}

            {design.sealColorMode === 'custom' && (
              <div className="space-y-2">
                <ColorField
                  id="pdf-seal-custom-color"
                  label="Color personalizado del sello"
                  value={design.sealCustomColor}
                  onChange={(sealCustomColor) => updateDesign({ sealCustomColor })}
                />
              </div>
            )}

            {previewVersion && (
              <div className="flex items-center justify-between text-[11px] text-[#52525B] dark:text-zinc-400">
                <span>Color activo en la vista previa:</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[#18181B] dark:text-white">
                  <span
                    className="w-3 h-3 rounded-sm border border-black/15"
                    style={{
                      backgroundColor: resolveSealColorHex(design, previewVersion.uniqueCode),
                    }}
                  />
                  {resolveSealColorHex(design, previewVersion.uniqueCode)}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* 6. Full Answer Sheet (Bubble Sheet) Customization */}
        <section aria-labelledby="design-sheet-heading" className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
            <div>
              <h3 id="design-sheet-heading" className="text-sm font-semibold text-[#18181B] dark:text-white">
                6. Hoja de respuestas (personalización completa)
              </h3>
              <p className="text-xs text-[#52525B] dark:text-zinc-400">
                Ajusta textos, elementos, colores, tipografías y alveolos. Solo se muestra el código ID, sin la versión del examen.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateBubbleSheet(createDefaultBubbleSheetDesign())}
              className="h-8 px-2.5 rounded-lg app-panel text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 inline-flex items-center gap-1 whitespace-nowrap shrink-0 self-start"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restablecer hoja</span>
            </button>
          </div>

          {!design.includeBubbleSheet && (
            <div className="app-panel p-3 text-xs text-[#52525B] dark:text-zinc-300 flex items-center justify-between gap-2">
              <span>La hoja de respuestas está desactivada en la sección 4.</span>
              <button
                type="button"
                onClick={() => {
                  updateDesign({ includeBubbleSheet: true });
                  setPreviewSection('sheet');
                }}
                className="px-2.5 py-1 rounded-md bg-[#1D3557] text-white text-[11px] font-medium shrink-0"
              >
                Activar hoja
              </button>
            </div>
          )}

          <div
            className={`space-y-4 ${design.includeBubbleSheet ? '' : 'opacity-50 pointer-events-none'}`}
          >
            {/* Sub-tabs */}
            <div
              role="tablist"
              aria-label="Categorías de personalización de hoja de respuestas"
              className="flex flex-wrap gap-1 p-1 rounded-lg app-panel"
            >
              {(
                [
                  ['texts', 'Textos'],
                  ['elements', 'Elementos'],
                  ['colors', 'Colores'],
                  ['typography', 'Tipografía'],
                  ['bubbles', 'Alveolos'],
                ] as Array<[SheetEditorTab, string]>
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  aria-selected={sheetTab === tabId}
                  onClick={() => {
                    setSheetTab(tabId);
                    if (design.includeBubbleSheet) setPreviewSection('sheet');
                  }}
                  className={`flex-1 min-w-[70px] py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    sheetTab === tabId
                      ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {sheetTab === 'texts' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bs-title" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1">
                      Título de la hoja
                    </label>
                    <input
                      id="bs-title"
                      type="text"
                      value={bubbleSheet.title}
                      maxLength={60}
                      onChange={(e) => updateBubbleSheet({ title: e.target.value })}
                      placeholder="Hoja de respuestas"
                      className="w-full h-9 app-input px-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="bs-key-title" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1">
                      Título de la clave
                    </label>
                    <input
                      id="bs-key-title"
                      type="text"
                      value={bubbleSheet.keyTitle}
                      maxLength={60}
                      onChange={(e) => updateBubbleSheet({ keyTitle: e.target.value })}
                      placeholder="Hoja de respuestas — CLAVE"
                      className="w-full h-9 app-input px-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bs-subtitle" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1">
                    Subtítulo personalizado (opcional)
                  </label>
                  <input
                    id="bs-subtitle"
                    type="text"
                    value={bubbleSheet.subtitle}
                    maxLength={100}
                    onChange={(e) => updateBubbleSheet({ subtitle: e.target.value })}
                    placeholder={exam.cover.title.trim() || 'Usa el título del examen si se deja vacío'}
                    className="w-full h-9 app-input px-2.5 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bs-id-label" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1">
                      Etiqueta del recuadro ID
                    </label>
                    <input
                      id="bs-id-label"
                      type="text"
                      value={bubbleSheet.idBoxLabel}
                      maxLength={24}
                      onChange={(e) => updateBubbleSheet({ idBoxLabel: e.target.value })}
                      placeholder="CÓDIGO ID"
                      className="w-full h-9 app-input px-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="bs-footer-label" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1">
                      Texto del pie de página
                    </label>
                    <input
                      id="bs-footer-label"
                      type="text"
                      value={bubbleSheet.footerLabel}
                      maxLength={60}
                      onChange={(e) => updateBubbleSheet({ footerLabel: e.target.value })}
                      placeholder="Hoja de respuestas"
                      className="w-full h-9 app-input px-2.5 text-sm"
                    />
                  </div>
                </div>

                {onChangeAnswerSheetInstructions && (
                  <div>
                    <label htmlFor="bs-instructions" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1">
                      Instrucciones de llenado
                    </label>
                    <textarea
                      id="bs-instructions"
                      rows={3}
                      value={exam.cover.answerSheetInstructions}
                      onChange={(e) => {
                        onChangeAnswerSheetInstructions(e.target.value);
                        if (design.includeBubbleSheet && previewSection !== 'sheet') {
                          setPreviewSection('sheet');
                        }
                      }}
                      placeholder="Marca únicamente una opción por reactivo rellenando el círculo por completo."
                      className="w-full app-input px-2.5 py-2 text-sm resize-y"
                    />
                  </div>
                )}
              </div>
            )}

            {sheetTab === 'elements' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-400 uppercase tracking-wider">
                    Encabezado y diseño
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <VisibilityToggle
                      id="bs-vis-subtitle"
                      label="Subtítulo"
                      checked={bubbleSheet.showSubtitle}
                      onChange={(showSubtitle) => updateBubbleSheet({ showSubtitle })}
                    />
                    <VisibilityToggle
                      id="bs-vis-idbox"
                      label="Código ID"
                      hint="Solo muestra el ID, nunca la versión."
                      checked={bubbleSheet.showIdBox}
                      onChange={(showIdBox) => updateBubbleSheet({ showIdBox })}
                    />
                    <VisibilityToggle
                      id="bs-vis-idborder"
                      label="Borde del código ID"
                      hint="Muestra u oculta el recuadro alrededor del ID."
                      disabled={!bubbleSheet.showIdBox}
                      checked={bubbleSheet.showIdBoxBorder}
                      onChange={(showIdBoxBorder) => updateBubbleSheet({ showIdBoxBorder })}
                    />
                    <VisibilityToggle
                      id="bs-vis-example"
                      label="Ejemplo de llenado"
                      hint="Muestra correcto, incorrecto e incompleto."
                      checked={bubbleSheet.showExampleRow}
                      onChange={(showExampleRow) => updateBubbleSheet({ showExampleRow })}
                    />
                    <VisibilityToggle
                      id="bs-vis-instr"
                      label="Instrucciones de la hoja"
                      checked={bubbleSheet.showInstructions}
                      onChange={(showInstructions) => updateBubbleSheet({ showInstructions })}
                    />
                    <VisibilityToggle
                      id="bs-vis-hdiv"
                      label="Línea divisoria superior"
                      checked={bubbleSheet.showHeaderDivider}
                      onChange={(showHeaderDivider) => updateBubbleSheet({ showHeaderDivider })}
                    />
                    <VisibilityToggle
                      id="bs-vis-gridhead"
                      label="Encabezado de columnas (# / A–E)"
                      checked={bubbleSheet.showGridHeader}
                      onChange={(showGridHeader) => updateBubbleSheet({ showGridHeader })}
                    />
                    <VisibilityToggle
                      id="bs-vis-zebra"
                      label="Filas alternas sombreadas"
                      checked={bubbleSheet.showZebraStripes}
                      onChange={(showZebraStripes) => updateBubbleSheet({ showZebraStripes })}
                    />
                    <VisibilityToggle
                      id="bs-vis-rowdiv"
                      label="Líneas entre filas"
                      checked={bubbleSheet.showRowDividers}
                      onChange={(showRowDividers) => updateBubbleSheet({ showRowDividers })}
                    />
                    <VisibilityToggle
                      id="bs-vis-letters"
                      label="Letras dentro de los alveolos"
                      checked={bubbleSheet.showBubbleLetters}
                      onChange={(showBubbleLetters) => updateBubbleSheet({ showBubbleLetters })}
                    />
                    <VisibilityToggle
                      id="bs-vis-fiducials"
                      label="Marcas de esquina (escaneo)"
                      hint="Mantén activadas para lectura automática."
                      checked={bubbleSheet.showFiducials}
                      onChange={(showFiducials) => updateBubbleSheet({ showFiducials })}
                    />
                    <VisibilityToggle
                      id="bs-vis-footer"
                      label="Pie de página"
                      checked={bubbleSheet.showFooter}
                      onChange={(showFooter) => updateBubbleSheet({ showFooter })}
                    />
                    <VisibilityToggle
                      id="bs-vis-pagenum"
                      label="Número de página"
                      disabled={!bubbleSheet.showFooter}
                      checked={bubbleSheet.showPageNumber}
                      onChange={(showPageNumber) => updateBubbleSheet({ showPageNumber })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-400 uppercase tracking-wider">
                    Recuadro de datos del estudiante
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <VisibilityToggle
                      id="bs-vis-sbox"
                      label="Mostrar recuadro"
                      checked={bubbleSheet.showStudentBox}
                      onChange={(showStudentBox) => updateBubbleSheet({ showStudentBox })}
                    />
                    <VisibilityToggle
                      id="bs-vis-sname"
                      label="Nombre"
                      disabled={!bubbleSheet.showStudentBox}
                      checked={bubbleSheet.showStudentName}
                      onChange={(showStudentName) => updateBubbleSheet({ showStudentName })}
                    />
                    <VisibilityToggle
                      id="bs-vis-smat"
                      label="Matrícula"
                      disabled={!bubbleSheet.showStudentBox}
                      checked={bubbleSheet.showStudentMatricula}
                      onChange={(showStudentMatricula) => updateBubbleSheet({ showStudentMatricula })}
                    />
                    <VisibilityToggle
                      id="bs-vis-sgrp"
                      label="Grupo"
                      disabled={!bubbleSheet.showStudentBox}
                      checked={bubbleSheet.showStudentGroup}
                      onChange={(showStudentGroup) => updateBubbleSheet({ showStudentGroup })}
                    />
                    <VisibilityToggle
                      id="bs-vis-sdate"
                      label="Fecha"
                      disabled={!bubbleSheet.showStudentBox}
                      checked={bubbleSheet.showStudentDate}
                      onChange={(showStudentDate) => updateBubbleSheet({ showStudentDate })}
                    />
                    <VisibilityToggle
                      id="bs-vis-ssig"
                      label="Firma"
                      disabled={!bubbleSheet.showStudentBox}
                      checked={bubbleSheet.showStudentSignature}
                      onChange={(showStudentSignature) => updateBubbleSheet({ showStudentSignature })}
                    />
                  </div>
                </div>
              </div>
            )}

            {sheetTab === 'colors' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ColorField
                  id="bs-color-title"
                  label="Título principal"
                  value={bubbleSheet.titleColor}
                  onChange={(titleColor) => updateBubbleSheet({ titleColor })}
                />
                <ColorField
                  id="bs-color-text"
                  label="Números y texto"
                  value={bubbleSheet.textColor}
                  onChange={(textColor) => updateBubbleSheet({ textColor })}
                />
                <ColorField
                  id="bs-color-secondary"
                  label="Subtítulo e instrucciones"
                  value={bubbleSheet.secondaryTextColor}
                  onChange={(secondaryTextColor) => updateBubbleSheet({ secondaryTextColor })}
                />
                <ColorField
                  id="bs-color-border"
                  label="Bordes de recuadro y filas"
                  value={bubbleSheet.borderColor}
                  onChange={(borderColor) => updateBubbleSheet({ borderColor })}
                />
                <ColorField
                  id="bs-color-divider"
                  label="Línea divisoria superior"
                  value={bubbleSheet.dividerColor}
                  onChange={(dividerColor) => updateBubbleSheet({ dividerColor })}
                />
                <ColorField
                  id="bs-color-headbg"
                  label="Fondo encabezado (# / A–E)"
                  value={bubbleSheet.headerBgColor}
                  onChange={(headerBgColor) => updateBubbleSheet({ headerBgColor })}
                />
                <ColorField
                  id="bs-color-zebra"
                  label="Fondo de filas alternas"
                  value={bubbleSheet.zebraBgColor}
                  onChange={(zebraBgColor) => updateBubbleSheet({ zebraBgColor })}
                />
                <ColorField
                  id="bs-color-bstroke"
                  label="Contorno de alveolos"
                  value={bubbleSheet.bubbleStrokeColor}
                  onChange={(bubbleStrokeColor) => updateBubbleSheet({ bubbleStrokeColor })}
                />
                <ColorField
                  id="bs-color-bletter"
                  label="Letras dentro del alveolo"
                  value={bubbleSheet.bubbleLetterColor}
                  onChange={(bubbleLetterColor) => updateBubbleSheet({ bubbleLetterColor })}
                />
                <ColorField
                  id="bs-color-bfill"
                  label="Alveolo relleno (clave / ejemplo)"
                  value={bubbleSheet.filledBubbleColor}
                  onChange={(filledBubbleColor) => updateBubbleSheet({ filledBubbleColor })}
                />
                <ColorField
                  id="bs-color-idbg"
                  label="Fondo recuadro ID"
                  value={bubbleSheet.idBoxBgColor}
                  onChange={(idBoxBgColor) => updateBubbleSheet({ idBoxBgColor })}
                />
                <ColorField
                  id="bs-color-idborder"
                  label="Borde recuadro ID"
                  value={bubbleSheet.idBoxBorderColor}
                  onChange={(idBoxBorderColor) => updateBubbleSheet({ idBoxBorderColor })}
                />
              </div>
            )}

            {sheetTab === 'typography' && (
              <div className="space-y-3">
                <div className="app-panel p-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[#18181B] dark:text-white">
                    Alineación del encabezado
                  </span>
                  <div className="flex items-center gap-1 p-1 rounded-lg app-card">
                    {(
                      [
                        ['left', 'Izquierda'],
                        ['center', 'Centro'],
                      ] as Array<[BubbleSheetHeaderAlign, string]>
                    ).map(([alignId, label]) => (
                      <button
                        key={alignId}
                        type="button"
                        onClick={() => updateBubbleSheet({ headerAlignment: alignId })}
                        aria-pressed={bubbleSheet.headerAlignment === alignId}
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                          bubbleSheet.headerAlignment === alignId
                            ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                            : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="app-panel p-3">
                    <label htmlFor="bs-font-title" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                      Fuente del título
                    </label>
                    <select
                      id="bs-font-title"
                      value={bubbleSheet.titleFont}
                      onChange={(e) => updateBubbleSheet({ titleFont: e.target.value as CoverTextFont })}
                      style={{ fontFamily: fontFamilyCssFor(bubbleSheet.titleFont) }}
                      className="w-full h-9 app-input px-2.5 text-sm"
                    >
                      {COVER_FONT_GROUPS.map((group) => (
                        <optgroup key={group} label={group}>
                          {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
                            <option key={opt.id} value={opt.id} style={{ fontFamily: opt.cssFamily }}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div className="app-panel p-3">
                    <label htmlFor="bs-font-body" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                      Fuente de datos y tabla
                    </label>
                    <select
                      id="bs-font-body"
                      value={bubbleSheet.bodyFont}
                      onChange={(e) => updateBubbleSheet({ bodyFont: e.target.value as CoverTextFont })}
                      style={{ fontFamily: fontFamilyCssFor(bubbleSheet.bodyFont) }}
                      className="w-full h-9 app-input px-2.5 text-sm"
                    >
                      {COVER_FONT_GROUPS.map((group) => (
                        <optgroup key={group} label={group}>
                          {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
                            <option key={opt.id} value={opt.id} style={{ fontFamily: opt.cssFamily }}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div className="app-panel p-3 sm:col-span-2">
                    <label htmlFor="bs-font-instr" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                      Fuente de instrucciones
                    </label>
                    <select
                      id="bs-font-instr"
                      value={bubbleSheet.instructionsFont}
                      onChange={(e) =>
                        updateBubbleSheet({ instructionsFont: e.target.value as CoverTextFont })
                      }
                      style={{ fontFamily: fontFamilyCssFor(bubbleSheet.instructionsFont) }}
                      className="w-full h-9 app-input px-2.5 text-sm"
                    >
                      {COVER_FONT_GROUPS.map((group) => (
                        <optgroup key={group} label={group}>
                          {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
                            <option key={opt.id} value={opt.id} style={{ fontFamily: opt.cssFamily }}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SizeSlider
                    id="bs-size-title"
                    label="Tamaño del título"
                    value={bubbleSheet.titleSizePt}
                    min={10}
                    max={24}
                    step={0.5}
                    unit="pt"
                    onChange={(titleSizePt) => updateBubbleSheet({ titleSizePt })}
                  />
                  <SizeSlider
                    id="bs-size-subtitle"
                    label="Tamaño del subtítulo"
                    value={bubbleSheet.subtitleSizePt}
                    min={7}
                    max={14}
                    step={0.5}
                    unit="pt"
                    onChange={(subtitleSizePt) => updateBubbleSheet({ subtitleSizePt })}
                  />
                  <div className="sm:col-span-2">
                    <SizeSlider
                      id="bs-size-instr"
                      label="Tamaño de instrucciones"
                      value={bubbleSheet.instructionsSizePt}
                      min={7}
                      max={13}
                      step={0.5}
                      unit="pt"
                      onChange={(instructionsSizePt) => updateBubbleSheet({ instructionsSizePt })}
                    />
                  </div>
                </div>
              </div>
            )}

            {sheetTab === 'bubbles' && (
              <div className="space-y-3">
                {onUpdateExportSettings && (
                  <div className="app-panel p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="block text-xs font-medium text-[#18181B] dark:text-white">
                        Cantidad de opciones por fila
                      </span>
                      <span className="text-[11px] text-[#52525B] dark:text-zinc-400">
                        Se aplica al examen y a la hoja de respuestas.
                      </span>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-lg app-card">
                      {([4, 5] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => {
                            onUpdateExportSettings({ optionCount: cnt });
                            if (design.includeBubbleSheet) setPreviewSection('sheet');
                          }}
                          aria-pressed={exam.exportSettings.optionCount === cnt}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            exam.exportSettings.optionCount === cnt
                              ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                              : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                          }`}
                        >
                          {cnt === 4 ? 'A–D (4)' : 'A–E (5)'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="app-panel p-3 space-y-2">
                  <span className="block text-xs font-medium text-[#18181B] dark:text-white">
                    Columnas de la hoja
                  </span>
                  <div className="grid grid-cols-6 gap-1 p-1 rounded-lg app-card">
                    {(['auto', 1, 2, 3, 4, 5] as BubbleSheetColumnsMode[]).map((mode) => (
                      <button
                        key={String(mode)}
                        type="button"
                        onClick={() => updateBubbleSheet({ columnsMode: mode })}
                        aria-pressed={bubbleSheet.columnsMode === mode}
                        className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                          bubbleSheet.columnsMode === mode
                            ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                            : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                        }`}
                      >
                        {mode === 'auto' ? 'Auto' : String(mode)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="app-panel p-3 space-y-2">
                  <span className="block text-xs font-medium text-[#18181B] dark:text-white">
                    Forma del alveolo
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg app-card">
                    {(
                      [
                        ['circle', 'Círculo'],
                        ['rounded', 'Redondeado'],
                        ['square', 'Cuadrado'],
                      ] as Array<[BubbleSheetShape, string]>
                    ).map(([shapeId, label]) => (
                      <button
                        key={shapeId}
                        type="button"
                        onClick={() => updateBubbleSheet({ bubbleShape: shapeId })}
                        aria-pressed={bubbleSheet.bubbleShape === shapeId}
                        className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                          bubbleSheet.bubbleShape === shapeId
                            ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                            : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SizeSlider
                    id="bs-bubble-scale"
                    label="Tamaño de alveolos"
                    value={Math.round(bubbleSheet.bubbleScale * 100)}
                    min={65}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(pct) => updateBubbleSheet({ bubbleScale: pct / 100 })}
                  />
                  <SizeSlider
                    id="bs-bubble-stroke"
                    label="Grosor del borde"
                    value={bubbleSheet.bubbleStrokeWidthMm}
                    min={0.15}
                    max={0.6}
                    step={0.05}
                    unit="mm"
                    onChange={(bubbleStrokeWidthMm) => updateBubbleSheet({ bubbleStrokeWidthMm })}
                  />
                  <div className="sm:col-span-2">
                    <SizeSlider
                      id="bs-row-height"
                      label="Altura máxima por fila"
                      value={bubbleSheet.rowHeightMaxMm}
                      min={4.5}
                      max={12}
                      step={0.5}
                      unit="mm"
                      onChange={(rowHeightMaxMm) => updateBubbleSheet({ rowHeightMaxMm })}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Right: Real Live PDF Preview (strictly light paper via PdfPageCanvas) */}
      <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg app-panel">
            <button
              type="button"
              disabled={!design.includeCover}
              onClick={() => setPreviewSection('cover')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                previewSection === 'cover'
                  ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                  : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              Carátula
            </button>
            <button
              type="button"
              disabled={!design.includeBubbleSheet}
              onClick={() => setPreviewSection('sheet')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                previewSection === 'sheet'
                  ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                  : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              Alveolos
            </button>
            <button
              type="button"
              onClick={() => setPreviewSection('questions')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                previewSection === 'questions'
                  ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                  : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
              }`}
            >
              Preguntas
            </button>
          </div>

          <span className="text-xs font-mono tabular-nums text-[#52525B] dark:text-zinc-300">
            {generating && pdfBytes ? 'Actualizando PDF…' : `${targetPageInfo.label} · ${paperLabel}`}
          </span>
        </div>

        <div className="w-full max-w-[500px] mx-auto" data-paper-size={exam.exportSettings.paperSize}>
          {previewSection === 'questions' ? (
            <PdfPageCanvas
              pdfBytes={pdfBytes}
              startPage={structure.questionsStartPageNumber}
              aspectClass={aspectClass}
              maxRenderWidthPx={620}
              label="Vista previa del diseño del PDF"
              onLoaded={setNumPages}
            />
          ) : (
            <PdfPageCanvas
              pdfBytes={pdfBytes}
              pageNumber={targetPageInfo.pageNumber}
              aspectClass={aspectClass}
              maxRenderWidthPx={620}
              label="Vista previa del diseño del PDF"
              onLoaded={setNumPages}
            />
          )}
        </div>

        {isSampleExam && (
          <p className="text-[11px] text-center text-[#52525B] dark:text-zinc-400">
            Mostrando un reactivo ilustrativo mientras agregas preguntas reales en la pestaña Preguntas.
          </p>
        )}
      </div>
    </div>
  );
}
