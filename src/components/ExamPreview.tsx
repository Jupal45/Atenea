import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { Exam } from '../types/exam';
import { generateExamVersions } from '../lib/mathEngine';
import { getPdfPageStructure } from '../lib/pdfDesign';
import { buildSingleExamPdfBytes } from '../lib/pdfExport';
import { generateRandomSeed } from '../lib/prng';
import { PdfPageCanvas } from './PdfPageCanvas';

interface ExamPreviewProps {
  exam: Exam;
  onUpdateSeed: (seed: string) => void;
}

type PreviewPage = 'cover' | 'sheet' | 'questions';

export function ExamPreview({ exam, onUpdateSeed }: ExamPreviewProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pageView, setPageView] = useState<PreviewPage>('cover');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const hasGeneratedRef = useRef(false);

  const versions = useMemo(() => generateExamVersions(exam), [exam]);
  const current = versions[Math.min(selectedIdx, versions.length - 1)] ?? versions[0];
  const structure = useMemo(() => getPdfPageStructure(exam.pdfDesign), [exam.pdfDesign]);

  useEffect(() => {
    if (pageView === 'cover' && structure.coverPageNumber === null) {
      setPageView(structure.bubbleSheetPageNumber !== null ? 'sheet' : 'questions');
    } else if (pageView === 'sheet' && structure.bubbleSheetPageNumber === null) {
      setPageView('questions');
    }
  }, [pageView, structure]);

  const isA4 = exam.exportSettings.paperSize === 'a4';
  const sheetAspectClass = isA4 ? 'aspect-[210/297]' : 'aspect-[8.5/11]';
  const paperLabel = isA4 ? 'A4 · 210 × 297 mm' : 'Carta · 215.9 × 279.4 mm';

  useEffect(() => {
    if (!current || exam.questions.length === 0) {
      setPdfBytes(null);
      setNumPages(0);
      return;
    }

    let cancelled = false;
    const delayMs = hasGeneratedRef.current ? 160 : 0;
    const timer = window.setTimeout(() => {
      setGenerating(true);
      setPdfError('');
      buildSingleExamPdfBytes(exam, current)
        .then((bytes) => {
          if (!cancelled) {
            hasGeneratedRef.current = true;
            setPdfBytes(bytes);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPdfError('No se pudo generar la vista previa del documento.');
          }
        })
        .finally(() => {
          if (!cancelled) setGenerating(false);
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [exam, current]);

  if (exam.questions.length === 0) {
    return (
      <div className="app-card p-12 text-center max-w-xl mx-auto my-8">
        <h2 className="text-lg font-semibold text-[#18181B] dark:text-white">
          No hay reactivos para previsualizar
        </h2>
        <p className="mt-2 text-sm text-[#52525B] dark:text-zinc-300">
          Agrega al menos un reactivo en la pestaña Preguntas para ver cómo cambian los valores
          numéricos en cada versión del examen.
        </p>
      </div>
    );
  }

  const sectionLabel =
    pageView === 'cover' && structure.coverPageNumber !== null
      ? numPages > 0
        ? `Página ${structure.coverPageNumber} de ${numPages}`
        : `Página ${structure.coverPageNumber}`
      : pageView === 'sheet' && structure.bubbleSheetPageNumber !== null
        ? numPages > 0
          ? `Página ${structure.bubbleSheetPageNumber} de ${numPages}`
          : `Página ${structure.bubbleSheetPageNumber}`
        : numPages >= structure.questionsStartPageNumber
          ? numPages === structure.questionsStartPageNumber
            ? `Página ${structure.questionsStartPageNumber} de ${numPages}`
            : `Páginas ${structure.questionsStartPageNumber}–${numPages} de ${numPages}`
          : 'Páginas de preguntas';

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="app-card px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="preview-version-select" className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
            Versión:
          </label>
          <select
            id="preview-version-select"
            value={Math.min(selectedIdx, versions.length - 1)}
            onChange={(e) => setSelectedIdx(Number(e.target.value))}
            className="h-9 app-input px-3 text-sm font-mono tabular-nums"
          >
            {versions.map((v, i) => (
              <option key={v.versionCode} value={i}>
                {v.versionCode}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onUpdateSeed(generateRandomSeed())}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557]/50 dark:hover:border-zinc-500 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Nueva semilla ({exam.exportSettings.seed})</span>
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg app-panel">
          {(
            [
              ...(structure.coverPageNumber !== null
                ? ([['cover', `${structure.coverPageNumber}. Carátula`]] as Array<[PreviewPage, string]>)
                : []),
              ...(structure.bubbleSheetPageNumber !== null
                ? ([
                    ['sheet', `${structure.bubbleSheetPageNumber}. Hoja de alveolos`],
                  ] as Array<[PreviewPage, string]>)
                : []),
              ['questions', `${structure.questionsStartPageNumber}. Preguntas`],
            ] as Array<[PreviewPage, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPageView(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                pageView === id
                  ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                  : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Preview metadata line */}
      <div className="max-w-[680px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B] dark:text-zinc-300">
        <span className="font-mono tabular-nums">
          {sectionLabel} · ID: {current?.uniqueCode}
        </span>
        <span className="font-mono tabular-nums">
          {generating && pdfBytes ? 'Actualizando vista previa…' : paperLabel}
        </span>
      </div>

      {pdfError && (
        <div
          role="alert"
          className="max-w-[680px] mx-auto rounded-lg border border-[#B91C1C]/35 dark:border-red-900/60 bg-[#FEF2F2] dark:bg-[#1C1214] px-4 py-3 text-xs text-[#991B1B] dark:text-red-300"
        >
          {pdfError}
        </div>
      )}

      {/* Rendered PDF pages (strictly light paper via PdfPageCanvas) */}
      <div
        data-paper-size={exam.exportSettings.paperSize}
        className="w-full max-w-[680px] mx-auto"
      >
        {pageView === 'cover' && structure.coverPageNumber !== null && (
          <PdfPageCanvas
            pdfBytes={pdfBytes}
            pageNumber={structure.coverPageNumber}
            aspectClass={sheetAspectClass}
            maxRenderWidthPx={760}
            label={`Carátula ${current?.versionCode ?? ''}`}
            onLoaded={setNumPages}
          />
        )}

        {pageView === 'sheet' && structure.bubbleSheetPageNumber !== null && (
          <PdfPageCanvas
            pdfBytes={pdfBytes}
            pageNumber={structure.bubbleSheetPageNumber}
            aspectClass={sheetAspectClass}
            maxRenderWidthPx={760}
            label={`Hoja de alveolos ${current?.versionCode ?? ''}`}
            onLoaded={setNumPages}
          />
        )}

        {pageView === 'questions' && (
          <PdfPageCanvas
            pdfBytes={pdfBytes}
            startPage={structure.questionsStartPageNumber}
            aspectClass={sheetAspectClass}
            maxRenderWidthPx={760}
            label={`Preguntas ${current?.versionCode ?? ''}`}
            onLoaded={setNumPages}
          />
        )}
      </div>
    </div>
  );
}
