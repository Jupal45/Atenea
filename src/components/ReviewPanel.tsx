import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  FileImage,
  FileText,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type {
  Exam,
  ManualReviewDecision,
  ReviewItem,
  ServerReviewResponse,
} from '../types/exam';
import { generateExamVersions } from '../lib/mathEngine';
import {
  applyManualDecision,
  buildReviewItems,
  computeReviewSummary,
  resolveReviewCodeStatus,
  type ReviewCodeStatus,
} from '../lib/review';

interface ReviewPanelProps {
  exam: Exam;
}

interface UploadedFile {
  name: string;
  size: number;
  mime: string;
  dataUrl: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer el archivo.'));
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

function markLabel(mark: ReviewItem['detectedMark']): string {
  if (mark === 'blank') return 'En blanco';
  if (mark === 'multiple') return 'Doble marca';
  if (!mark) return 'No legible';
  return mark;
}

export function ReviewPanel({ exam }: ReviewPanelProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [sheetFile, setSheetFile] = useState<UploadedFile | null>(null);
  const [pdfFile, setPdfFile] = useState<UploadedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [error, setError] = useState('');

  const [studentName, setStudentName] = useState<string | null>(null);
  const [serverNotes, setServerNotes] = useState<string | null>(null);
  const [codeStatus, setCodeStatus] = useState<ReviewCodeStatus | null>(null);
  const [items, setItems] = useState<ReviewItem[] | null>(null);

  const versions = useMemo(() => generateExamVersions(exam), [exam]);
  const summary = useMemo(() => (items ? computeReviewSummary(items) : null), [items]);

  const ANALYSIS_STAGES = [
    { label: 'Leyendo fotografía de alveolos y código ID…', pct: 22 },
    { label: 'Extrayendo reactivos y clave del PDF…', pct: 52 },
    { label: 'Comparando respuestas de opción múltiple…', pct: 78 },
    { label: 'Preparando preguntas abiertas para revisión…', pct: 92 },
  ];

  useEffect(() => {
    if (!busy) {
      setAnalysisStep(0);
      return;
    }
    const timers = [
      window.setTimeout(() => setAnalysisStep(1), 900),
      window.setTimeout(() => setAnalysisStep(2), 2400),
      window.setTimeout(() => setAnalysisStep(3), 4200),
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [busy]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('La foto de la hoja de alveolos debe estar en formato PNG, JPG o WEBP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('La fotografía supera el límite de 10 MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setSheetFile({ name: file.name, size: file.size, mime: file.type, dataUrl });
    } catch {
      setError('No se pudo cargar la fotografía.');
    } finally {
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const handlePdfPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('El examen aplicado debe ser un archivo PDF.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('El archivo PDF supera el límite de 10 MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPdfFile({ name: file.name, size: file.size, mime: 'application/pdf', dataUrl });
    } catch {
      setError('No se pudo cargar el archivo PDF.');
    } finally {
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  const handleRunReview = async () => {
    if (!sheetFile || !pdfFile) return;
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/review/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sheetImageBase64: sheetFile.dataUrl,
          sheetImageMime: sheetFile.mime,
          examPdfBase64: pdfFile.dataUrl,
          examTitle: exam.cover.title,
          questionCount: exam.questions.length || undefined,
        }),
      });

      const payload = (await res.json().catch(() => null)) as
        | (ServerReviewResponse & { error?: string })
        | null;

      if (!res.ok || !payload || !Array.isArray(payload.questions)) {
        setError(payload?.error || 'No se pudo completar la revisión. Inténtalo de nuevo.');
        return;
      }

      const status = resolveReviewCodeStatus(
        payload.sheetExamCode,
        payload.pdfExamCode,
        versions
      );
      const graded = buildReviewItems(payload, status.matchedVersion, exam);
      setCodeStatus(status);
      setStudentName(payload.studentName ?? null);
      setServerNotes(payload.notes ?? null);
      setItems(graded);
    } catch {
      setError('Error de conexión con el servidor al revisar los archivos.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = (questionNumber: number, decision: ManualReviewDecision) => {
    setItems((prev) => (prev ? applyManualDecision(prev, questionNumber, decision) : prev));
  };

  const handleReset = () => {
    setItems(null);
    setCodeStatus(null);
    setStudentName(null);
    setServerNotes(null);
    setSheetFile(null);
    setPdfFile(null);
    setError('');
  };

  const openItems = items?.filter((i) => i.isOpenEnded) ?? [];
  const objectiveItems = items?.filter((i) => !i.isOpenEnded) ?? [];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#18181B]">
            Revisión de exámenes
          </h2>
          <p className="mt-1.5 text-sm text-[#52525B] max-w-2xl leading-relaxed">
            Sube la foto de la hoja de alveolos del estudiante junto con el PDF del examen que se
            aplicó. Las preguntas de opción múltiple se revisan automáticamente y las abiertas
            quedan listas para tu decisión manual.
          </p>
        </div>

        {items && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Nueva revisión</span>
          </button>
        )}
      </div>

      {/* Upload inputs */}
      {!items && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Bubble sheet photo */}
            <div className="bg-white border border-[#E4E4E7] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                  <FileImage className="w-4 h-4 text-[#1D3557]" />
                  <span>1. Foto de la hoja de alveolos</span>
                </div>
                <p className="text-xs text-[#71717A] leading-relaxed">
                  Asegúrate de que los alveolos y el código ID de 5 caracteres se vean nítidos y
                  sin sombras.
                </p>
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImagePick}
                className="hidden"
              />

              {sheetFile ? (
                <div className="border border-[#E4E4E7] bg-[#FAFAFA] p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={sheetFile.dataUrl}
                      alt="Vista previa de hoja de alveolos"
                      className="w-12 h-12 object-cover border border-[#D4D4D8] shrink-0 bg-white"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#18181B] truncate">
                        {sheetFile.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#71717A] tabular-nums">
                        {formatFileSize(sheetFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetFile(null)}
                    aria-label="Quitar foto de alveolos"
                    className="p-1.5 text-[#71717A] hover:text-[#B91C1C] shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="h-28 border border-dashed border-[#D4D4D8] bg-[#FAFAFA] hover:border-[#1D3557] flex flex-col items-center justify-center gap-2 text-xs text-[#52525B] hover:text-[#18181B] transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>Seleccionar fotografía (PNG, JPG o WEBP)</span>
                </button>
              )}
            </div>

            {/* Applied exam PDF */}
            <div className="bg-white border border-[#E4E4E7] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                  <FileText className="w-4 h-4 text-[#1D3557]" />
                  <span>2. PDF del examen aplicado</span>
                </div>
                <p className="text-xs text-[#71717A] leading-relaxed">
                  Importa exactamente el archivo PDF de la versión que se entregó al estudiante.
                </p>
              </div>

              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePdfPick}
                className="hidden"
              />

              {pdfFile ? (
                <div className="border border-[#E4E4E7] bg-[#FAFAFA] p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 border border-[#D4D4D8] bg-white flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-[#1D3557]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#18181B] truncate">{pdfFile.name}</p>
                      <p className="text-[11px] font-mono text-[#71717A] tabular-nums">
                        {formatFileSize(pdfFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPdfFile(null)}
                    aria-label="Quitar PDF del examen"
                    className="p-1.5 text-[#71717A] hover:text-[#B91C1C] shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="h-28 border border-dashed border-[#D4D4D8] bg-[#FAFAFA] hover:border-[#1D3557] flex flex-col items-center justify-center gap-2 text-xs text-[#52525B] hover:text-[#18181B] transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>Seleccionar PDF del examen</span>
                </button>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {busy && (
            <div className="bg-white border border-[#E4E4E7] p-5 space-y-2.5" aria-live="polite">
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="font-medium text-[#18181B]">
                  {ANALYSIS_STAGES[analysisStep]?.label ?? 'Analizando archivos…'}
                </span>
                <span className="font-mono text-[#52525B] tabular-nums">
                  {ANALYSIS_STAGES[analysisStep]?.pct ?? 20}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Progreso del análisis del examen"
                aria-valuenow={ANALYSIS_STAGES[analysisStep]?.pct ?? 20}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-2 bg-[#F4F4F5] overflow-hidden"
              >
                <div
                  className="h-full bg-[#1D3557] transition-all duration-700 ease-out"
                  style={{ width: `${ANALYSIS_STAGES[analysisStep]?.pct ?? 20}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-[#71717A]">
              Las preguntas abiertas nunca se califican solas: siempre se dejan para tu revisión.
            </span>
            <button
              type="button"
              disabled={!sheetFile || !pdfFile || busy}
              onClick={handleRunReview}
              className="inline-flex items-center gap-2 h-11 px-6 bg-[#1D3557] text-white text-sm font-medium hover:bg-[#142640] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{busy ? 'Analizando hoja y examen…' : 'Revisar examen'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Graded results view */}
      {items && summary && codeStatus && (
        <div className="space-y-8">
          {/* Code verification banner */}
          <div
            className={`border px-5 py-4 flex flex-wrap items-center justify-between gap-4 ${
              codeStatus.codesMismatch
                ? 'border-[#B91C1C]/40 bg-[#FEF2F2]'
                : 'border-[#E4E4E7] bg-white'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                {codeStatus.codesMismatch ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
                    <span className="text-[#991B1B]">
                      Los códigos ID no coinciden entre la hoja y el PDF
                    </span>
                  </>
                ) : codeStatus.codesMatch ? (
                  <>
                    <Check className="w-4 h-4 text-[#1D3557]" />
                    <span>Código de examen verificado</span>
                  </>
                ) : (
                  <span>Verificación de código</span>
                )}
              </div>
              <p className="text-xs text-[#52525B] flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  Hoja:{' '}
                  <strong className="font-mono text-[#18181B]">
                    {codeStatus.sheetCode ?? 'No detectado'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  PDF:{' '}
                  <strong className="font-mono text-[#18181B]">
                    {codeStatus.pdfCode ?? 'No detectado'}
                  </strong>
                </span>
                {studentName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Estudiante: {studentName}</span>
                  </>
                )}
              </p>
            </div>

            <span className="text-[11px] font-mono text-[#71717A] whitespace-nowrap">
              {codeStatus.matchedVersion
                ? `Clave exacta · ${codeStatus.matchedVersion.versionCode}`
                : 'Clave extraída del PDF'}
            </span>
          </div>

          {serverNotes && (
            <p className="text-xs text-[#52525B] border-l-2 border-[#D4D4D8] pl-3">
              {serverNotes}
            </p>
          )}

          {/* Review progress bar */}
          <div className="bg-white border border-[#E4E4E7] p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#18181B]">
                  Progreso de revisión
                </span>
                <span className="text-xs text-[#71717A] tabular-nums">
                  {summary.reviewedCount} / {summary.totalQuestions}{' '}
                  {summary.totalQuestions === 1 ? 'reactivo revisado' : 'reactivos revisados'}
                </span>
              </div>
              <span
                className={`text-sm font-semibold font-mono tabular-nums ${
                  summary.isComplete ? 'text-[#1D3557]' : 'text-[#18181B]'
                }`}
              >
                {summary.reviewProgressPercent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Progreso de revisión de reactivos"
              aria-valuenow={summary.reviewProgressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-2.5 bg-[#F4F4F5] overflow-hidden"
            >
              <div
                className="h-full bg-[#1D3557] transition-all duration-300 ease-out"
                style={{ width: `${summary.reviewProgressPercent}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#52525B] tabular-nums">
              <span>
                Automáticas: {summary.autoTotal}/{summary.autoTotal}
              </span>
              {summary.openTotal > 0 && (
                <>
                  <span aria-hidden="true" className="text-[#D4D4D8]">
                    ·
                  </span>
                  <span>
                    Abiertas revisadas: {summary.openCorrect + summary.openIncorrect}/{summary.openTotal}
                  </span>
                  <span aria-hidden="true" className="text-[#D4D4D8]">
                    ·
                  </span>
                  <span className={summary.openPending > 0 ? 'font-medium text-[#B91C1C]' : 'text-[#1D3557] font-medium'}>
                    {summary.openPending > 0
                      ? `${summary.openPending} ${summary.openPending === 1 ? 'pendiente' : 'pendientes'}`
                      : 'Revisión completa'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Score summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E4E4E7] p-4">
              <div className="text-xs text-[#71717A]">Puntaje</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-[#18181B] tabular-nums">
                {summary.earnedPoints} / {summary.possiblePoints}
              </div>
              <div className="mt-0.5 text-xs text-[#52525B] tabular-nums">
                {summary.percentage}%
              </div>
            </div>

            <div className="bg-white border border-[#E4E4E7] p-4">
              <div className="text-xs text-[#71717A]">Opción múltiple</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-[#18181B] tabular-nums">
                {summary.autoCorrect} / {summary.autoTotal}
              </div>
              <div className="mt-0.5 text-xs text-[#52525B] tabular-nums">
                {summary.autoIncorrect} incorrectas
              </div>
            </div>

            <div className="bg-white border border-[#E4E4E7] p-4">
              <div className="text-xs text-[#71717A]">Abiertas</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-[#18181B] tabular-nums">
                {summary.openCorrect} / {summary.openTotal}
              </div>
              <div className="mt-0.5 text-xs text-[#52525B] tabular-nums">
                {summary.openPending > 0
                  ? `${summary.openPending} pendientes`
                  : 'Todas revisadas'}
              </div>
            </div>

            <div className="bg-white border border-[#E4E4E7] p-4">
              <div className="text-xs text-[#71717A]">Estado</div>
              <div className="mt-1 text-base font-semibold text-[#18181B]">
                {summary.isComplete ? 'Revisión completa' : 'Pendiente manual'}
              </div>
              <div className="mt-1 text-xs text-[#52525B] tabular-nums">
                {summary.totalQuestions} reactivos
              </div>
            </div>
          </div>

          {/* Open-ended manual review section */}
          {openItems.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-[#18181B] pb-2">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#18181B]">
                  Preguntas abiertas (revisión manual)
                </h3>
                <span className="text-xs text-[#71717A] tabular-nums">
                  {summary.openPending}{' '}
                  {summary.openPending === 1 ? 'pendiente' : 'pendientes'}
                </span>
              </div>

              <div className="space-y-3">
                {openItems.map((item) => (
                  <div
                    key={item.number}
                    className="bg-white border border-[#E4E4E7] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                          {String(item.number).padStart(2, '0')}.
                        </span>
                        <p className="text-sm text-[#18181B] leading-snug">
                          {item.statementSummary}
                        </p>
                      </div>
                      <div className="pl-7 text-xs text-[#71717A] flex flex-wrap items-center gap-x-2">
                        <span className="tabular-nums">
                          {item.points} {item.points === 1 ? 'pt' : 'pts'}
                        </span>
                        {item.correctAnswerText && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Nota: {item.correctAnswerText}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => handleDecision(item.number, 'correct')}
                        aria-pressed={item.manualDecision === 'correct'}
                        className={`h-9 px-3.5 text-xs font-medium border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                          item.manualDecision === 'correct'
                            ? 'bg-[#1D3557] text-white border-[#1D3557]'
                            : 'bg-white text-[#52525B] border-[#D4D4D8] hover:border-[#1D3557] hover:text-[#18181B]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Correcta</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDecision(item.number, 'incorrect')}
                        aria-pressed={item.manualDecision === 'incorrect'}
                        className={`h-9 px-3.5 text-xs font-medium border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                          item.manualDecision === 'incorrect'
                            ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                            : 'bg-white text-[#52525B] border-[#D4D4D8] hover:border-[#B91C1C] hover:text-[#B91C1C]'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Incorrecta</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Objective auto-graded table */}
          {objectiveItems.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-[#18181B] pb-2">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#18181B]">
                  Reactivos revisados automáticamente
                </h3>
                <span className="text-xs text-[#71717A] tabular-nums">
                  {objectiveItems.length} de opción múltiple
                </span>
              </div>

              <div className="bg-white border border-[#E4E4E7] overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-left text-xs text-[#52525B]">
                      <th className="py-2.5 px-4 font-medium w-14">#</th>
                      <th className="py-2.5 px-4 font-medium">Reactivo</th>
                      <th className="py-2.5 px-4 font-medium whitespace-nowrap">Marcado</th>
                      <th className="py-2.5 px-4 font-medium whitespace-nowrap">Correcta</th>
                      <th className="py-2.5 px-4 font-medium whitespace-nowrap">Resultado</th>
                      <th className="py-2.5 px-4 font-medium text-right w-16">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F0F2]">
                    {objectiveItems.map((item) => (
                      <tr key={item.number} className="align-top">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-[#18181B] tabular-nums">
                          {String(item.number).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#3F3F46] min-w-[180px]">
                          <div className="line-clamp-2">{item.statementSummary}</div>
                          {item.correctAnswerText && (
                            <div className="mt-0.5 text-[11px] text-[#71717A]">
                              Valor: {item.correctAnswerText}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#18181B] whitespace-nowrap">
                          {markLabel(item.detectedMark)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1D3557] whitespace-nowrap">
                          {item.correctOption ?? '—'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                          {item.autoCorrect ? (
                            <span className="text-[#1D3557]">Correcta</span>
                          ) : (
                            <span className="text-[#B91C1C]">Incorrecta</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#18181B] tabular-nums whitespace-nowrap">
                          {item.autoCorrect ? item.points : 0}/{item.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
