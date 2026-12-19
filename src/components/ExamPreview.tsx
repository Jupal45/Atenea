import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CoverLogo, Exam } from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import {
  alignClassFor,
  fontFamilyCssFor,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from '../lib/coverStyle';
import { computeBubbleSheetLayout } from '../lib/bubbleLayout';
import { paginateQuestionsIntoPages } from '../lib/pagination';
import { generateExamVersions } from '../lib/mathEngine';
import { generateRandomSeed } from '../lib/prng';
import { MathView } from './MathView';
import { CoverFloatLogo, CoverLogoRow, getWrappableSingleLogo } from './CoverLogoRow';

interface ExamPreviewProps {
  exam: Exam;
  onUpdateSeed: (seed: string) => void;
}

type PreviewPage = 'cover' | 'sheet' | 'questions';

const PREVIEW_MM_TO_PX = 2.6;

export function ExamPreview({ exam, onUpdateSeed }: ExamPreviewProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pageView, setPageView] = useState<PreviewPage>('cover');

  const versions = useMemo(() => generateExamVersions(exam), [exam]);
  const current = versions[Math.min(selectedIdx, versions.length - 1)] ?? versions[0];
  const letters = OPTION_LETTERS.slice(0, exam.exportSettings.optionCount);

  const isA4 = exam.exportSettings.paperSize === 'a4';
  const sheetAspectClass = isA4 ? 'aspect-[210/297]' : 'aspect-[8.5/11]';
  const paperLabel = isA4 ? 'A4 · 210 × 297 mm' : 'Carta · 215.9 × 279.4 mm';

  const logos: CoverLogo[] = exam.cover.logos ?? [];

  const typography = mergeCoverTypography(exam.cover.typography);
  const extraTexts = normalizeCoverExtraTexts(exam.cover.extraTexts);
  const headerExtraTexts = extraTexts.filter((t) => t.position === 'header' && t.text.trim());
  const afterInstExtraTexts = extraTexts.filter(
    (t) => t.position === 'after-institution' && t.text.trim()
  );
  const footerExtraTexts = extraTexts.filter((t) => t.position === 'footer' && t.text.trim());
  const totalPoints = exam.questions.reduce((acc, q) => acc + (q.points || 0), 0);
  const activeFields = exam.cover.studentFields.filter((f) => f.enabled);

  const printPages = useMemo(
    () =>
      current
        ? paginateQuestionsIntoPages(
            current.questions,
            exam.exportSettings.paperSize,
            exam.exportSettings.showOptionsOnExam
          )
        : [],
    [current, exam.exportSettings.paperSize, exam.exportSettings.showOptionsOnExam]
  );

  if (exam.questions.length === 0) {
    return (
      <div className="bg-white border border-[#E4E4E7] p-12 text-center max-w-xl mx-auto my-8">
        <h2 className="text-lg font-semibold text-[#18181B]">
          No hay reactivos para previsualizar
        </h2>
        <p className="mt-2 text-sm text-[#52525B]">
          Agrega al menos un reactivo en la pestaña Preguntas para ver cómo cambian los valores
          numéricos en cada versión del examen.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="preview-version-select" className="text-xs font-medium text-[#52525B]">
            Versión:
          </label>
          <select
            id="preview-version-select"
            value={Math.min(selectedIdx, versions.length - 1)}
            onChange={(e) => setSelectedIdx(Number(e.target.value))}
            className="h-9 bg-white border border-[#D4D4D8] px-3 text-sm font-mono tabular-nums"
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
            className="inline-flex items-center gap-1.5 h-9 px-3 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Nueva semilla ({exam.exportSettings.seed})</span>
          </button>

          <span className="text-xs font-mono text-[#71717A] tabular-nums">
            {paperLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4F4F5] border border-[#E4E4E7]">
          {(
            [
              ['cover', '1. Carátula'],
              ['sheet', '2. Hoja de alveolos'],
              ['questions', '3. Preguntas'],
            ] as Array<[PreviewPage, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPageView(id)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                pageView === id
                  ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Simulated full-size Letter / A4 cover page */}
      {pageView === 'cover' && current && (
        <div
          data-paper-size={exam.exportSettings.paperSize}
          className={`relative w-full max-w-[680px] ${sheetAspectClass} mx-auto bg-white border border-[#E4E4E7] paper-sheet p-6 sm:p-14 flex flex-col justify-between`}
        >
          {exam.cover.style === 'academic' && (
            <>
              <div className="pointer-events-none absolute inset-4 border-2 border-[#18181B]" />
              <div className="pointer-events-none absolute inset-[21px] border border-[#18181B]" />
            </>
          )}
          {exam.cover.style === 'editorial' && (
            <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-[#1D3557]" />
          )}

          <div
            className={`relative space-y-5 ${
              exam.cover.style === 'editorial' ? 'pl-3' : ''
            } ${exam.cover.style === 'minimal' ? 'pt-4 border-t border-[#D4D4D8]' : ''}`}
          >
            {(() => {
              const wrappableLogo = getWrappableSingleLogo(logos);
              const innerW = isA4 ? 166 : 171.9;
              return (
                <>
                  {!wrappableLogo && logos.length > 0 && (
                    <CoverLogoRow
                      logos={logos}
                      mmToPx={(mm) => mm * PREVIEW_MM_TO_PX}
                      innerWidthMm={innerW}
                      className="mb-2"
                    />
                  )}

                  {exam.cover.showVersionCode && !wrappableLogo && (
                    <div className="flex justify-end !mt-2">
                      <div className="border border-[#18181B] px-4 py-1.5 text-center shrink-0">
                        <div className="text-[9px] uppercase tracking-wider text-[#71717A]">
                          Versión
                        </div>
                        <div className="text-base font-mono font-semibold tabular-nums">
                          {current.versionCode}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className={`flow-root ${!wrappableLogo && logos.length > 0 ? '!mt-3' : ''}`}>
                    {wrappableLogo && (
                      <CoverFloatLogo
                        logo={wrappableLogo}
                        mmToPx={(mm) => mm * PREVIEW_MM_TO_PX}
                        innerWidthMm={innerW}
                      />
                    )}

                    {exam.cover.showVersionCode && wrappableLogo && (
                      <div
                        className={`border border-[#18181B] px-3 py-1 text-center shrink-0 mb-2 ${
                          wrappableLogo.align === 'right'
                            ? 'float-left mr-4'
                            : 'float-right ml-4'
                        }`}
                      >
                        <div className="text-[8px] uppercase tracking-wider text-[#71717A]">
                          Versión
                        </div>
                        <div className="text-sm font-mono font-semibold tabular-nums leading-tight">
                          {current.versionCode}
                        </div>
                      </div>
                    )}

                    {headerExtraTexts.map((item) => (
                      <p
                        key={item.id}
                        data-cover-extra="header"
                        style={{
                          fontSize: `${Math.round(item.style.sizePt * 1.15)}px`,
                          fontFamily: fontFamilyCssFor(item.style.font),
                        }}
                        className={`${
                          item.style.bold ? 'font-bold' : 'font-normal'
                        } leading-snug text-[#3F3F46] whitespace-pre-wrap break-words mb-2 ${alignClassFor(
                          item.style.align
                        )}`}
                      >
                        {item.text}
                      </p>
                    ))}

                    <h2
                      data-cover-role="title"
                      style={{
                        fontSize: `${Math.round(typography.title.sizePt * 1.15)}px`,
                        fontFamily: fontFamilyCssFor(typography.title.font),
                      }}
                      className={`${
                        typography.title.bold ? 'font-bold' : 'font-normal'
                      } text-[#18181B] leading-tight break-words ${alignClassFor(
                        typography.title.align
                      )}`}
                    >
                      {exam.cover.title}
                    </h2>
                    {exam.cover.subtitle && (
                      <p
                        data-cover-role="subtitle"
                        style={{
                          fontSize: `${Math.round(typography.subtitle.sizePt * 1.15)}px`,
                          fontFamily: fontFamilyCssFor(typography.subtitle.font),
                        }}
                        className={`mt-2 ${
                          typography.subtitle.bold ? 'font-bold' : 'font-normal'
                        } italic text-[#52525B] break-words ${alignClassFor(
                          typography.subtitle.align
                        )}`}
                      >
                        {exam.cover.subtitle}
                      </p>
                    )}
                    {exam.cover.institution && (
                      <p
                        data-cover-role="institution"
                        style={{
                          fontSize: `${Math.round(typography.institution.sizePt * 1.15)}px`,
                          fontFamily: fontFamilyCssFor(typography.institution.font),
                        }}
                        className={`mt-2 ${
                          typography.institution.bold ? 'font-bold' : 'font-normal'
                        } uppercase tracking-[0.12em] text-[#52525B] break-words ${alignClassFor(
                          typography.institution.align
                        )}`}
                      >
                        {exam.cover.institution}
                      </p>
                    )}
                    {afterInstExtraTexts.map((item) => (
                      <p
                        key={item.id}
                        data-cover-extra="after-institution"
                        style={{
                          fontSize: `${Math.round(item.style.sizePt * 1.15)}px`,
                          fontFamily: fontFamilyCssFor(item.style.font),
                        }}
                        className={`mt-2 ${
                          item.style.bold ? 'font-bold' : 'font-normal'
                        } leading-snug text-[#3F3F46] whitespace-pre-wrap break-words ${alignClassFor(
                          item.style.align
                        )}`}
                      >
                        {item.text}
                      </p>
                    ))}
                  </div>
                </>
              );
            })()}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-5 border-y border-[#E4E4E7] text-sm">
              <div>
                <div className="text-xs text-[#71717A]">Docente</div>
                <div className="font-medium text-[#18181B]">{exam.cover.author || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-[#71717A]">Duración</div>
                <div className="font-medium text-[#18181B]">{exam.cover.duration || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-[#71717A]">Puntaje total</div>
                <div className="font-mono text-[#18181B] tabular-nums">
                  {exam.cover.totalScoreLabel.trim() ||
                    `${totalPoints} ${totalPoints === 1 ? 'pt' : 'pts'}`}
                </div>
              </div>
            </div>

            {activeFields.length > 0 && (
              <div className="border border-[#E4E4E7] p-6 space-y-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                  Datos del estudiante
                </div>
                {activeFields.map((f) => (
                  <div key={f.id} className="flex items-end gap-3 text-sm text-[#52525B]">
                    <span className="whitespace-nowrap">{f.label}:</span>
                    <span className="flex-1 border-b border-[#A1A1AA]" />
                  </div>
                ))}
              </div>
            )}

            {exam.cover.instructions && (
              <div>
                <div
                  className={`text-xs font-semibold uppercase tracking-wider text-[#18181B] ${alignClassFor(
                    typography.instructions.align
                  )}`}
                >
                  Instrucciones generales
                </div>
                <p
                  style={{
                    fontSize: `${Math.round(typography.instructions.sizePt * 1.15)}px`,
                    fontFamily: fontFamilyCssFor(typography.instructions.font),
                  }}
                  className={`mt-2 ${
                    typography.instructions.bold ? 'font-bold' : 'font-normal'
                  } leading-relaxed text-[#3F3F46] break-words ${alignClassFor(
                    typography.instructions.align
                  )}`}
                >
                  {exam.cover.instructions}
                </p>
              </div>
            )}
          </div>

          <div className={`relative pt-4 space-y-3 ${exam.cover.style === 'editorial' ? 'pl-3' : ''}`}>
            {footerExtraTexts.length > 0 && (
              <div className="space-y-1.5">
                {footerExtraTexts.map((item) => (
                  <p
                    key={item.id}
                    data-cover-extra="footer"
                    style={{
                      fontSize: `${Math.round(item.style.sizePt * 1.15)}px`,
                      fontFamily: fontFamilyCssFor(item.style.font),
                    }}
                    className={`${
                      item.style.bold ? 'font-bold' : 'font-normal'
                    } leading-snug text-[#3F3F46] whitespace-pre-wrap break-words ${alignClassFor(
                      item.style.align
                    )}`}
                  >
                    {item.text}
                  </p>
                ))}
              </div>
            )}
            <div className="pt-3 border-t border-[#F0F0F2] flex items-center justify-between text-[11px] text-[#71717A]">
              <span>La hoja de respuestas (alveolos) está en la página 2.</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                ID: {current.uniqueCode} · Página 1
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Simulated full-size Letter / A4 bubble sheet */}
      {pageView === 'sheet' && current && (
        <div
          data-paper-size={exam.exportSettings.paperSize}
          className={`relative w-full max-w-[680px] ${sheetAspectClass} mx-auto bg-white border border-[#E4E4E7] paper-sheet p-6 sm:p-14 flex flex-col justify-between`}
        >
          <span aria-hidden="true" className="absolute top-5 left-5 w-3 h-3 bg-[#18181B]" />
          <span aria-hidden="true" className="absolute top-5 right-5 w-3 h-3 bg-[#18181B]" />
          <span aria-hidden="true" className="absolute bottom-5 left-5 w-3 h-3 bg-[#18181B]" />
          <span aria-hidden="true" className="absolute bottom-5 right-5 w-3 h-3 bg-[#18181B]" />

          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#18181B] pb-4">
              <div className="min-w-0">
                <h2 className="text-xl font-semibold text-[#18181B]">Hoja de respuestas</h2>
                <p className="text-sm text-[#52525B] mt-0.5 truncate">{exam.cover.title}</p>
              </div>
              <div className="border border-[#18181B] px-3.5 py-1.5 text-center shrink-0">
                <div className="text-[8px] uppercase tracking-wider text-[#71717A]">Versión</div>
                <div className="text-sm font-mono font-semibold tabular-nums leading-tight">
                  {current.versionCode}
                </div>
                <div className="text-[9px] font-mono text-[#52525B] tracking-widest mt-0.5 tabular-nums">
                  ID: {current.uniqueCode}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#52525B]">
              <div className="sm:col-span-2 flex items-end gap-2">
                <span className="whitespace-nowrap">Nombre:</span>
                <span className="flex-1 border-b border-[#A1A1AA]" />
              </div>
              <div className="flex items-end gap-2">
                <span className="whitespace-nowrap">Grupo:</span>
                <span className="flex-1 border-b border-[#A1A1AA]" />
              </div>
            </div>

            <p className="math-serif text-sm text-[#52525B]">
              {exam.cover.answerSheetInstructions}
            </p>

            {(() => {
              const paperWmm = isA4 ? 210 : 215.9;
              const paperHmm = isA4 ? 297 : 279.4;
              const layout = computeBubbleSheetLayout(
                current.questions.length,
                exam.exportSettings.optionCount,
                paperWmm - 36,
                paperHmm - 122
              );
              const pxPerMm = 2.6;
              const diameterPx = Math.max(10, Math.round(layout.bubbleR * 2 * pxPerMm));
              const gapPx = Math.max(2, Math.round((layout.spacing - layout.bubbleR * 2) * pxPerMm));
              const rowHeightPx = Math.max(14, Math.round(layout.rowH * pxPerMm));
              const colGapPx = Math.max(8, Math.round(layout.colGapMm * pxPerMm));
              const numFontPx = Math.max(7, Math.round(layout.numFontPt * 1.15));
              const letterFontPx = Math.max(6, Math.round(layout.letterFontPt * 1.15));

              return (
                <div
                  data-bubble-cols={layout.cols}
                  style={{
                    gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
                    columnGap: `${colGapPx}px`,
                  }}
                  className="grid pt-1"
                >
                  {Array.from({ length: layout.cols }).map((_, colIdx) => {
                    const start = colIdx * layout.rowsPerCol;
                    const slice = current.questions.slice(start, start + layout.rowsPerCol);
                    if (slice.length === 0) return <div key={colIdx} />;
                    return (
                      <div key={colIdx} className="min-w-0">
                        {slice.map((q) => (
                          <div
                            key={q.questionId}
                            style={{ height: `${rowHeightPx}px` }}
                            className="flex items-center justify-between border-b border-[#F0F0F2] px-1"
                          >
                            <span
                              style={{ fontSize: `${numFontPx}px` }}
                              className="font-mono font-semibold tabular-nums shrink-0"
                            >
                              {String(q.number).padStart(2, '0')}
                            </span>
                            {q.evaluationStatus === 'open' ? (
                              <span
                                style={{ fontSize: `${Math.max(7, Math.round(numFontPx * 0.9))}px` }}
                                className="italic text-[#71717A] pr-1"
                              >
                                Abierta
                              </span>
                            ) : (
                              <div className="flex items-center" style={{ gap: `${gapPx}px` }}>
                                {letters.map((letter) => (
                                  <span
                                    key={letter}
                                    style={{
                                      width: `${diameterPx}px`,
                                      height: `${diameterPx}px`,
                                      fontSize: `${letterFontPx}px`,
                                    }}
                                    className="rounded-full border border-[#52525B] flex items-center justify-center font-medium text-[#71717A] leading-none"
                                  >
                                    {letter}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          <div className="pt-6 border-t border-[#F0F0F2] flex items-center justify-between text-[11px] text-[#71717A]">
            <span>Rellena completamente un solo alveolo por reactivo.</span>
            <span className="font-mono tabular-nums">
              ID: {current.uniqueCode} · Página 2 · {current.versionCode}
            </span>
          </div>
        </div>
      )}

      {/* Simulated full-size Letter / A4 question & DETENGASE pages */}
      {pageView === 'questions' && current && (
        <div className="space-y-8">
          {printPages.map((pg, pageIdx) => {
            if (pg.kind === 'stop') {
              return (
                <div
                  key={`stop-${pg.pageNum}-${pageIdx}`}
                  data-paper-size={exam.exportSettings.paperSize}
                  data-stop-page="true"
                  className={`relative w-full max-w-[680px] ${sheetAspectClass} mx-auto bg-white border border-[#E4E4E7] paper-sheet p-6 sm:p-14 flex flex-col justify-between`}
                >
                  <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3 text-xs text-[#71717A]">
                    <span className="truncate pr-4">{exam.cover.title}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      Versión {current.versionCode}
                    </span>
                  </div>

                  <div className="my-auto py-12 px-6 border border-[#18181B] text-center space-y-5">
                    <h2 className="text-3xl sm:text-5xl font-semibold tracking-[0.18em] text-[#18181B]">
                      DETÉNGASE
                    </h2>
                    <div className="mx-auto w-14 h-[2px] bg-[#18181B]" />
                    <p className="math-serif text-base sm:text-lg text-[#3F3F46] max-w-md mx-auto leading-relaxed">
                      {pg.message}
                    </p>
                  </div>

                  <div className="pt-6 border-t border-[#F0F0F2] flex items-center justify-between text-[11px] text-[#71717A]">
                    <span>Fin de la sección</span>
                    <span className="font-mono tabular-nums">
                      ID: {current.uniqueCode} · Página {pg.pageNum} · {current.versionCode}
                    </span>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`qpage-${pg.pageNum}-${pageIdx}`}
                data-paper-size={exam.exportSettings.paperSize}
                data-question-page={pg.pageNum}
                className={`relative w-full max-w-[680px] ${sheetAspectClass} mx-auto bg-white border border-[#E4E4E7] paper-sheet p-6 sm:p-11 flex flex-col justify-between overflow-hidden`}
              >
                <div className="space-y-4 min-h-0">
                  <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2.5 text-xs text-[#71717A]">
                    <span className="truncate pr-4">{exam.cover.title}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      Versión {current.versionCode}
                    </span>
                  </div>

                  <div className="divide-y divide-[#F0F0F2]">
                    {pg.questions.map((q) => (
                      <article key={q.questionId} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                        {q.sectionTitle?.trim() && (
                          <div className="pb-1.5 border-b border-[#18181B]">
                            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1D3557]">
                              {q.sectionTitle.trim()}
                            </h3>
                          </div>
                        )}
                        <div className="flex items-baseline justify-between gap-4">
                          <div className="flex items-baseline gap-2.5 min-w-0">
                            <span className="font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                              {q.number}.
                            </span>
                            <p className="math-serif text-[15px] text-[#18181B] leading-snug">
                              {q.statement || 'Resuelve:'}
                            </p>
                          </div>
                          <span className="text-xs text-[#71717A] whitespace-nowrap shrink-0 tabular-nums">
                            {q.points} pt{q.points === 1 ? '' : 's'}
                          </span>
                        </div>

                        {q.resolvedExpression.length > 0 && (
                          <div className="pl-6 py-1">
                            <MathView nodes={q.resolvedExpression} size="md" />
                          </div>
                        )}

                        {q.evaluationStatus === 'open' ? (
                          <div className="pl-6 text-xs italic text-[#71717A]">
                            Respuesta abierta
                          </div>
                        ) : (
                          exam.exportSettings.showOptionsOnExam && (
                            <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
                              {q.options.map((opt) => (
                                <div key={opt.letter} className="flex items-baseline gap-2">
                                  <span className="font-mono text-xs font-semibold text-[#1D3557]">
                                    {opt.letter})
                                  </span>
                                  <span className="math-serif text-[#18181B]">{opt.label}</span>
                                </div>
                              ))}
                            </div>
                          )
                        )}

                        {q.workSpaceLines > 0 && (
                          <div className="pl-6 pt-1 space-y-4">
                            {Array.from({ length: q.workSpaceLines }).map((_, i) => (
                              <div key={i} className="border-b border-[#E4E4E7]" />
                            ))}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-[#F0F0F2] flex items-center justify-between text-[11px] text-[#71717A] shrink-0">
                  <span>{exam.cover.institution || 'Atenea'}</span>
                  <span className="font-mono tabular-nums">
                    ID: {current.uniqueCode} · Página {pg.pageNum} · {current.versionCode}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
