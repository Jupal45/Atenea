import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileImage,
  FileText,
  Loader2,
  RotateCcw,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  DetectedBubbleMark,
  Exam,
  ManualReviewDecision,
  ReviewItem,
} from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import { generateExamVersions } from '../lib/mathEngine';
import { runOfflineReview } from '../lib/offlineReview';
import {
  applyDetectedMarkOverride,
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
  const keySheetInputRef = useRef<HTMLInputElement>(null);

  const [sheetFile, setSheetFile] = useState<UploadedFile | null>(null);
  const [pdfFile, setPdfFile] = useState<UploadedFile | null>(null);
  const [keySheetFile, setKeySheetFile] = useState<UploadedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [stagePct, setStagePct] = useState(0);
  const [error, setError] = useState('');
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [reviewNotes, setReviewNotes] = useState<string | null>(null);
  const [codeStatus, setCodeStatus] = useState<ReviewCodeStatus | null>(null);
  const [detectedKeyCode, setDetectedKeyCode] = useState<string | null>(null);
  const [keyCodesMismatch, setKeyCodesMismatch] = useState(false);
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [annotatedImageUrl, setAnnotatedImageUrl] = useState<string | null>(null);
  const [keyAnnotatedImageUrl, setKeyAnnotatedImageUrl] = useState<string | null>(null);
  const [showStudentOverlay, setShowStudentOverlay] = useState(false);
  const [showKeyOverlay, setShowKeyOverlay] = useState(false);
  const [alignmentMode, setAlignmentMode] = useState<'fiducials' | 'approximate' | null>(null);

  const versionPoolCount = Math.max(50, exam.exportSettings.versionCount);
  const versions = useMemo(
    () => generateExamVersions(exam, versionPoolCount),
    [exam, versionPoolCount]
  );
  const summary = useMemo(() => (items ? computeReviewSummary(items) : null), [items]);
  const letters = OPTION_LETTERS.slice(0, exam.exportSettings.optionCount);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleStudentImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('La hoja de alveolos del estudiante debe estar en formato PNG, JPG o WEBP.');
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

  const handleKeySheetPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = ['image/png', 'image/jpeg', 'image/webp'].includes(file.type);
    if (!isPdf && !isImg) {
      setError('La hoja de respuestas correcta debe ser un PDF o imagen (PNG, JPG o WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('El archivo de hoja clave supera el límite de 10 MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setKeySheetFile({
        name: file.name,
        size: file.size,
        mime: isPdf ? 'application/pdf' : file.type,
        dataUrl,
      });
    } catch {
      setError('No se pudo cargar la hoja de respuestas correcta.');
    } finally {
      if (keySheetInputRef.current) keySheetInputRef.current.value = '';
    }
  };

  const canRunReview = Boolean(sheetFile && pdfFile && keySheetFile);

  const handleRunReview = async () => {
    if (!sheetFile || !pdfFile || !keySheetFile) {
      setError(
        'Sube los 3 archivos: hoja del estudiante, PDF del examen aplicado y hoja de respuestas correcta.'
      );
      return;
    }
    setError('');
    setBusy(true);
    setStageLabel('Iniciando revisión sin conexión…');
    setStagePct(10);

    try {
      const result = await runOfflineReview({
        exam,
        sheetDataUrl: sheetFile.dataUrl,
        pdfDataUrl: pdfFile.dataUrl,
        keySheetDataUrl: keySheetFile.dataUrl,
        keySheetIsPdf: keySheetFile.mime === 'application/pdf',
        onStage: (_idx, label, pct) => {
          setStageLabel(label);
          setStagePct(pct);
        },
      });

      const status = resolveReviewCodeStatus(
        result.detectedKeyCode ?? result.response.sheetExamCode,
        result.detectedPdfCode,
        result.availableVersions.length > 0 ? result.availableVersions : versions
      );
      const effectiveMatched = result.matchedVersion ?? status.matchedVersion;
      const graded = buildReviewItems(
        result.response,
        effectiveMatched,
        exam,
        result.usedReferenceKeySheet
      );

      setCodeStatus({ ...status, matchedVersion: effectiveMatched });
      setDetectedKeyCode(result.detectedKeyCode);
      setKeyCodesMismatch(result.keyCodesMismatch);
      setReviewNotes(result.response.notes ?? null);
      setAnnotatedImageUrl(result.annotatedImageUrl);
      setKeyAnnotatedImageUrl(result.keyAnnotatedImageUrl);
      setAlignmentMode(result.alignmentMode);
      setShowStudentOverlay(result.alignmentMode === 'approximate');
      setShowKeyOverlay(false);
      setItems(graded);
      setStagePct(100);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la revisión local de los archivos.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = (questionNumber: number, decision: ManualReviewDecision) => {
    setItems((prev) => (prev ? applyManualDecision(prev, questionNumber, decision) : prev));
  };

  const handleMarkOverride = (questionNumber: number, raw: string) => {
    const nextMark: DetectedBubbleMark =
      raw === '' ? 'blank' : (raw as DetectedBubbleMark);
    setItems((prev) => (prev ? applyDetectedMarkOverride(prev, questionNumber, nextMark) : prev));
  };

  const handleReset = () => {
    setItems(null);
    setCodeStatus(null);
    setDetectedKeyCode(null);
    setKeyCodesMismatch(false);
    setReviewNotes(null);
    setAnnotatedImageUrl(null);
    setKeyAnnotatedImageUrl(null);
    setAlignmentMode(null);
    setShowStudentOverlay(false);
    setShowKeyOverlay(false);
    setSheetFile(null);
    setPdfFile(null);
    setKeySheetFile(null);
    setError('');
  };

  const openItems = items?.filter((i) => i.isOpenEnded) ?? [];
  const objectiveItems = items?.filter((i) => !i.isOpenEnded) ?? [];

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-[#18181B] dark:text-white">
              Revisión de exámenes
            </h2>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] dark:text-zinc-300 app-panel px-2 py-0.5">
                <WifiOff className="w-3 h-3" />
                <span>Sin conexión (modo local activo)</span>
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-[#52525B] dark:text-zinc-300 max-w-2xl leading-relaxed">
            Funciona 100% en tu dispositivo, incluso sin internet. Sube los 3 archivos de la versión
            aplicada: la hoja del estudiante, el PDF del examen y la hoja de respuestas correcta
            como referencia.
          </p>
        </div>

        {items && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Nueva revisión</span>
          </button>
        )}
      </div>

      {/* 3-factor upload inputs */}
      {!items && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Factor 1: Student bubble sheet */}
            <div className="app-card p-5 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B] dark:text-white">
                  <FileImage className="w-4 h-4 text-[#1D3557] dark:text-zinc-200 shrink-0" />
                  <span>1. Hoja del estudiante</span>
                </div>
                <p className="text-xs text-[#52525B] dark:text-zinc-400 leading-relaxed">
                  Foto de la hoja de alveolos respondida. Encuadra las 4 marcas negras de esquina.
                </p>
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleStudentImagePick}
                className="hidden"
              />

              {sheetFile ? (
                <div className="app-panel p-2.5 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={sheetFile.dataUrl}
                      alt="Vista previa de hoja del estudiante"
                      className="w-10 h-10 object-cover rounded-md border border-zinc-200 dark:border-zinc-700 shrink-0 bg-white dark:bg-[#0C0C0F]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#18181B] dark:text-white truncate">
                        {sheetFile.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#52525B] dark:text-zinc-400 tabular-nums">
                        {formatFileSize(sheetFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetFile(null)}
                    aria-label="Quitar hoja del estudiante"
                    className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="h-28 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#18181D] hover:border-[#1D3557] dark:hover:border-zinc-500 flex flex-col items-center justify-center gap-2 px-3 text-center text-xs text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>Seleccionar foto (PNG, JPG o WEBP)</span>
                </button>
              )}
            </div>

            {/* Factor 2: Applied exam PDF */}
            <div className="app-card p-5 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B] dark:text-white">
                  <FileText className="w-4 h-4 text-[#1D3557] dark:text-zinc-200 shrink-0" />
                  <span>2. PDF del examen aplicado</span>
                </div>
                <p className="text-xs text-[#52525B] dark:text-zinc-400 leading-relaxed">
                  Verifica el código ID de la versión aplicada y aporta los enunciados y puntajes.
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
                <div className="app-panel p-2.5 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0C0C0F] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-[#1D3557] dark:text-zinc-200" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#18181B] dark:text-white truncate">{pdfFile.name}</p>
                      <p className="text-[11px] font-mono text-[#52525B] dark:text-zinc-400 tabular-nums">
                        {formatFileSize(pdfFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPdfFile(null)}
                    aria-label="Quitar PDF del examen"
                    className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="h-28 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#18181D] hover:border-[#1D3557] dark:hover:border-zinc-500 flex flex-col items-center justify-center gap-2 px-3 text-center text-xs text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>Seleccionar PDF del examen</span>
                </button>
              )}
            </div>

            {/* Factor 3: Filled reference answer key sheet */}
            <div className="app-card p-5 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B] dark:text-white">
                  <CheckCircle2 className="w-4 h-4 text-[#1D3557] dark:text-zinc-200 shrink-0" />
                  <span>3. Hoja clave (referencia)</span>
                </div>
                <p className="text-xs text-[#52525B] dark:text-zinc-400 leading-relaxed">
                  Hoja de alveolos con las respuestas correctas marcadas descargada en{' '}
                  <strong className="font-medium text-[#18181B] dark:text-white">Exportar</strong>.
                </p>
              </div>

              <input
                ref={keySheetInputRef}
                type="file"
                accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
                onChange={handleKeySheetPick}
                className="hidden"
              />

              {keySheetFile ? (
                <div className="app-panel p-2.5 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0C0C0F] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4 text-[#1D3557] dark:text-zinc-200" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#18181B] dark:text-white truncate">
                        {keySheetFile.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#52525B] dark:text-zinc-400 tabular-nums">
                        {formatFileSize(keySheetFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setKeySheetFile(null)}
                    aria-label="Quitar hoja de respuestas correcta"
                    className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => keySheetInputRef.current?.click()}
                  className="h-28 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#18181D] hover:border-[#1D3557] dark:hover:border-zinc-500 flex flex-col items-center justify-center gap-2 px-3 text-center text-xs text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>Seleccionar PDF o imagen clave</span>
                </button>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#B91C1C]/35 dark:border-red-900/60 bg-[#FEF2F2] dark:bg-[#1C1214] px-4 py-3 text-xs text-[#991B1B] dark:text-red-300"
            >
              {error}
            </div>
          )}

          {busy && (
            <div className="app-card p-5 space-y-2.5" aria-live="polite">
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="font-medium text-[#18181B] dark:text-white">{stageLabel || 'Analizando…'}</span>
                <span className="font-mono text-[#52525B] dark:text-zinc-300 tabular-nums">{stagePct}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Progreso del análisis del examen"
                aria-valuenow={stagePct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
              >
                <div
                  className="h-full bg-[#1D3557] dark:bg-zinc-200 transition-all duration-300 ease-out"
                  style={{ width: `${stagePct}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs text-[#52525B] dark:text-zinc-400">
              Las preguntas abiertas nunca se califican solas: siempre se dejan para tu revisión.
            </span>
            <button
              type="button"
              disabled={!canRunReview || busy}
              onClick={handleRunReview}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white text-sm font-medium hover:bg-[#142640] dark:hover:bg-[#323238] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{busy ? 'Revisando localmente…' : 'Revisar examen'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Graded results view */}
      {items && summary && codeStatus && (
        <div className="space-y-8">
          {/* Code verification banner */}
          <div
            className={`app-card px-5 py-4 flex flex-wrap items-center justify-between gap-4 ${
              keyCodesMismatch || codeStatus.codesMismatch || alignmentMode === 'approximate'
                ? '!border-[#B91C1C]/40 dark:!border-red-900/60 !bg-[#FEF2F2] dark:!bg-[#1C1214]'
                : ''
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B] dark:text-white">
                {keyCodesMismatch || codeStatus.codesMismatch ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-[#B91C1C] dark:text-red-400" />
                    <span className="text-[#991B1B] dark:text-red-300">
                      Los códigos ID no coinciden entre el examen y la hoja clave
                    </span>
                  </>
                ) : alignmentMode === 'approximate' ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-[#B91C1C] dark:text-red-400" />
                    <span className="text-[#991B1B] dark:text-red-300">
                      Alineación aproximada — verifica las marcas detectadas
                    </span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 text-[#1D3557] dark:text-zinc-200" />
                    <span>Código de examen y hoja clave verificados</span>
                  </>
                )}
              </div>
              <p className="text-xs text-[#52525B] dark:text-zinc-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  PDF:{' '}
                  <strong className="font-mono text-[#18181B] dark:text-white">
                    {codeStatus.pdfCode ?? 'No detectado'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Hoja clave:{' '}
                  <strong className="font-mono text-[#18181B] dark:text-white">
                    {detectedKeyCode ?? 'Imagen sin texto'}
                  </strong>
                </span>
                {codeStatus.matchedVersion && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Versión:{' '}
                      <strong className="font-mono text-[#18181B] dark:text-white">
                        {codeStatus.matchedVersion.versionCode}
                      </strong>
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {annotatedImageUrl && (
                <button
                  type="button"
                  onClick={() => setShowStudentOverlay((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg app-panel text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
                >
                  {showStudentOverlay ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Ocultar estudiante</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver lectura (estudiante)</span>
                    </>
                  )}
                </button>
              )}

              {keyAnnotatedImageUrl && (
                <button
                  type="button"
                  onClick={() => setShowKeyOverlay((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg app-panel text-[11px] font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
                >
                  {showKeyOverlay ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Ocultar clave</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver lectura (clave)</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {reviewNotes && (
            <p className="text-xs text-[#52525B] dark:text-zinc-300 border-l-2 border-[#1D3557] dark:border-zinc-500 pl-3">
              {reviewNotes}
            </p>
          )}

          {(showStudentOverlay || showKeyOverlay) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {showStudentOverlay && annotatedImageUrl && (
                <div className="app-card p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B] dark:text-zinc-300">
                    <span className="font-medium text-[#18181B] dark:text-white">Hoja del estudiante</span>
                    <span>Azul: detectada · Rojo: blanco / doble</span>
                  </div>
                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-white dark:bg-[#0C0C0F]">
                    <img
                      src={annotatedImageUrl}
                      alt="Hoja de alveolos del estudiante con marcas detectadas"
                      className="block w-full h-auto"
                    />
                  </div>
                </div>
              )}

              {showKeyOverlay && keyAnnotatedImageUrl && (
                <div className="app-card p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B] dark:text-zinc-300">
                    <span className="font-medium text-[#18181B] dark:text-white">Hoja clave (referencia)</span>
                    <span>Azul: respuesta correcta leída</span>
                  </div>
                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-white dark:bg-[#0C0C0F]">
                    <img
                      src={keyAnnotatedImageUrl}
                      alt="Hoja de respuestas clave con respuestas detectadas"
                      className="block w-full h-auto"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Review progress bar */}
          <div className="app-card p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#18181B] dark:text-white">
                  Progreso de revisión
                </span>
                <span className="text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                  {summary.reviewedCount} / {summary.totalQuestions}{' '}
                  {summary.totalQuestions === 1 ? 'reactivo revisado' : 'reactivos revisados'}
                </span>
              </div>
              <span
                className={`text-sm font-semibold font-mono tabular-nums ${
                  summary.isComplete ? 'text-[#1D3557] dark:text-white' : 'text-[#18181B] dark:text-white'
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
              className="w-full h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
            >
              <div
                className="h-full bg-[#1D3557] dark:bg-zinc-200 transition-all duration-300 ease-out"
                style={{ width: `${summary.reviewProgressPercent}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#52525B] dark:text-zinc-300 tabular-nums">
              <span>
                Automáticas: {summary.autoTotal}/{summary.autoTotal}
              </span>
              {summary.openTotal > 0 && (
                <>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <span>
                    Abiertas revisadas: {summary.openCorrect + summary.openIncorrect}/
                    {summary.openTotal}
                  </span>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <span
                    className={
                      summary.openPending > 0
                        ? 'font-medium text-[#B91C1C] dark:text-red-400'
                        : 'text-[#1D3557] dark:text-zinc-200 font-medium'
                    }
                  >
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
            <div className="app-card p-4">
              <div className="text-xs text-[#52525B] dark:text-zinc-400">Puntaje</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-[#18181B] dark:text-white tabular-nums">
                {summary.earnedPoints} / {summary.possiblePoints}
              </div>
              <div className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                {summary.percentage}%
              </div>
            </div>

            <div className="app-card p-4">
              <div className="text-xs text-[#52525B] dark:text-zinc-400">Opción múltiple</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-[#18181B] dark:text-white tabular-nums">
                {summary.autoCorrect} / {summary.autoTotal}
              </div>
              <div className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                {summary.autoIncorrect} incorrectas
              </div>
            </div>

            <div className="app-card p-4">
              <div className="text-xs text-[#52525B] dark:text-zinc-400">Abiertas</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-[#18181B] dark:text-white tabular-nums">
                {summary.openCorrect} / {summary.openTotal}
              </div>
              <div className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                {summary.openPending > 0
                  ? `${summary.openPending} pendientes`
                  : 'Todas revisadas'}
              </div>
            </div>

            <div className="app-card p-4">
              <div className="text-xs text-[#52525B] dark:text-zinc-400">Estado</div>
              <div className="mt-1 text-base font-semibold text-[#18181B] dark:text-white">
                {summary.isComplete ? 'Revisión completa' : 'Pendiente manual'}
              </div>
              <div className="mt-1 text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                {summary.totalQuestions} reactivos
              </div>
            </div>
          </div>

          {/* Open-ended manual review section */}
          {openItems.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#18181B] dark:text-white">
                  Preguntas abiertas (revisión manual)
                </h3>
                <span className="text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                  {summary.openPending}{' '}
                  {summary.openPending === 1 ? 'pendiente' : 'pendientes'}
                </span>
              </div>

              <div className="space-y-3">
                {openItems.map((item) => (
                  <div
                    key={item.number}
                    className="app-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-sm font-semibold text-[#18181B] dark:text-white tabular-nums">
                          {String(item.number).padStart(2, '0')}.
                        </span>
                        <p className="text-sm text-[#18181B] dark:text-white leading-snug">
                          {item.statementSummary}
                        </p>
                      </div>
                      <div className="pl-7 text-xs text-[#52525B] dark:text-zinc-400 flex flex-wrap items-center gap-x-2">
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
                        className={`h-9 px-3.5 rounded-lg text-xs font-medium border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                          item.manualDecision === 'correct'
                            ? 'bg-[#1D3557] dark:bg-[#27272A] text-white border-[#1D3557] dark:border-zinc-500'
                            : 'app-panel text-[#52525B] dark:text-zinc-300 hover:border-[#1D3557] dark:hover:border-zinc-500 hover:text-[#18181B] dark:hover:text-white'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Correcta</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDecision(item.number, 'incorrect')}
                        aria-pressed={item.manualDecision === 'incorrect'}
                        className={`h-9 px-3.5 rounded-lg text-xs font-medium border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                          item.manualDecision === 'incorrect'
                            ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                            : 'app-panel text-[#52525B] dark:text-zinc-300 hover:border-[#B91C1C] hover:text-[#B91C1C] dark:hover:text-red-400'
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
              <div className="flex items-baseline justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-[#18181B] dark:text-white">
                  Reactivos revisados automáticamente
                </h3>
                <span className="text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                  {objectiveItems.length} de opción múltiple (editable si hubo reflejos)
                </span>
              </div>

              <div className="app-card overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181D] text-left text-xs text-[#52525B] dark:text-zinc-300">
                      <th className="py-2.5 px-4 font-medium w-14">#</th>
                      <th className="py-2.5 px-4 font-medium">Reactivo</th>
                      <th className="py-2.5 px-4 font-medium whitespace-nowrap">Marcado</th>
                      <th className="py-2.5 px-4 font-medium whitespace-nowrap">Correcta</th>
                      <th className="py-2.5 px-4 font-medium whitespace-nowrap">Resultado</th>
                      <th className="py-2.5 px-4 font-medium text-right w-16">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {objectiveItems.map((item) => (
                      <tr key={item.number} className="align-top">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-[#18181B] dark:text-white tabular-nums">
                          {String(item.number).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#18181B] dark:text-zinc-200 min-w-[180px]">
                          <div className="line-clamp-2">{item.statementSummary}</div>
                          {item.correctAnswerText && (
                            <div className="mt-0.5 text-[11px] text-[#52525B] dark:text-zinc-400">
                              Valor: {item.correctAnswerText}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <select
                            aria-label={`Marca detectada reactivo ${item.number}`}
                            value={item.detectedMark ?? 'blank'}
                            onChange={(e) => handleMarkOverride(item.number, e.target.value)}
                            className="h-8 app-input px-2 font-mono text-xs"
                          >
                            {letters.map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                            <option value="blank">{markLabel('blank')}</option>
                            <option value="multiple">{markLabel('multiple')}</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1D3557] dark:text-zinc-200 whitespace-nowrap">
                          {item.correctOption ?? '—'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                          {item.autoCorrect ? (
                            <span className="text-[#1D3557] dark:text-white">Correcta</span>
                          ) : (
                            <span className="text-[#B91C1C] dark:text-red-400">Incorrecta</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#18181B] dark:text-white tabular-nums whitespace-nowrap">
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
