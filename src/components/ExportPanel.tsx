import { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileKey2, FileText, RefreshCw } from 'lucide-react';
import type { Exam, ExportSettings, GeneratedExamVersion } from '../types/exam';
import { generateExamVersions } from '../lib/mathEngine';
import {
  exportFilledAnswerKeySheetPdf,
  exportSingleStudentExamPdf,
  exportTeacherKeyPdf,
} from '../lib/pdfExport';
import { generateRandomSeed } from '../lib/prng';

interface ExportPanelProps {
  exam: Exam;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
}

export function ExportPanel({ exam, onUpdateSettings }: ExportPanelProps) {
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const settings = exam.exportSettings;
  const versions = useMemo(() => generateExamVersions(exam), [exam]);

  const uncomputedCount = useMemo(() => {
    const first = versions[0];
    if (!first) return 0;
    return first.questions.filter((q) => q.evaluationStatus === 'uncomputed').length;
  }, [versions]);

  const handleExportSinglePdf = async (version: GeneratedExamVersion) => {
    setError('');
    setStatus('');
    if (exam.questions.length === 0) {
      setError('Agrega al menos un reactivo antes de exportar el PDF.');
      return;
    }
    setBusyKey(`exam-${version.versionCode}`);
    try {
      const file = await exportSingleStudentExamPdf(exam, version);
      setStatus(`Examen ${version.versionCode} descargado: ${file}`);
    } catch {
      setError(`No se pudo generar el PDF de la versión ${version.versionCode}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportKeySheet = (version: GeneratedExamVersion) => {
    setError('');
    setStatus('');
    if (exam.questions.length === 0) {
      setError('Agrega al menos un reactivo antes de exportar la hoja clave.');
      return;
    }
    setBusyKey(`keysheet-${version.versionCode}`);
    try {
      const file = exportFilledAnswerKeySheetPdf(exam, version);
      setStatus(`Hoja clave con respuestas marcadas (${version.versionCode}) descargada: ${file}`);
    } catch {
      setError(`No se pudo generar la hoja clave de la versión ${version.versionCode}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportTeacherKey = () => {
    setError('');
    setStatus('');
    if (exam.questions.length === 0) {
      setError('Agrega al menos un reactivo antes de exportar la clave.');
      return;
    }
    try {
      const file = exportTeacherKeyPdf(exam, versions);
      setStatus(`Clave maestra descargada por separado: ${file}`);
    } catch {
      setError('No se pudo generar el PDF de la clave del profesor.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#18181B]">
          Exportación individual lista para imprimir
        </h2>
        <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
          Descarga cada examen uno por uno en su propio archivo PDF junto con su{' '}
          <strong className="font-medium text-[#18181B]">hoja de respuestas correcta (clave)</strong>{' '}
          para usarla como referencia en el modo de revisión.
        </p>
      </div>

      {/* Settings */}
      <div className="bg-white border border-[#E4E4E7] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div>
          <label htmlFor="exp-count" className="block text-xs font-medium text-[#52525B] mb-1.5">
            Cantidad de versiones
          </label>
          <input
            id="exp-count"
            type="number"
            min={1}
            max={50}
            value={settings.versionCount}
            onChange={(e) =>
              onUpdateSettings({
                versionCount: Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 1))),
              })
            }
            className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm font-mono tabular-nums"
          />
        </div>

        <div>
          <label htmlFor="exp-options" className="block text-xs font-medium text-[#52525B] mb-1.5">
            Alveolos por reactivo
          </label>
          <select
            id="exp-options"
            value={settings.optionCount}
            onChange={(e) =>
              onUpdateSettings({ optionCount: Number(e.target.value) === 5 ? 5 : 4 })
            }
            className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
          >
            <option value={4}>4 opciones (A–D)</option>
            <option value={5}>5 opciones (A–E)</option>
          </select>
        </div>

        <div>
          <label htmlFor="exp-paper" className="block text-xs font-medium text-[#52525B] mb-1.5">
            Tamaño de papel
          </label>
          <select
            id="exp-paper"
            value={settings.paperSize}
            onChange={(e) =>
              onUpdateSettings({ paperSize: e.target.value === 'a4' ? 'a4' : 'letter' })
            }
            className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
          >
            <option value="letter">Carta (Letter)</option>
            <option value="a4">A4</option>
          </select>
        </div>

        <div>
          <label htmlFor="exp-seed" className="block text-xs font-medium text-[#52525B] mb-1.5">
            Semilla compartida
          </label>
          <div className="flex items-center gap-1">
            <input
              id="exp-seed"
              type="text"
              value={settings.seed}
              onChange={(e) => onUpdateSettings({ seed: e.target.value.toUpperCase() })}
              className="w-full h-10 bg-white border border-[#D4D4D8] px-2.5 text-sm font-mono tabular-nums"
            />
            <button
              type="button"
              onClick={() => onUpdateSettings({ seed: generateRandomSeed() })}
              aria-label="Generar nueva semilla"
              className="h-10 w-10 shrink-0 border border-[#D4D4D8] bg-white flex items-center justify-center text-[#52525B] hover:text-[#18181B]"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-4 pt-3 border-t border-[#F0F0F2]">
          <label className="inline-flex items-center gap-2 text-sm text-[#18181B] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.showOptionsOnExam}
              onChange={(e) => onUpdateSettings({ showOptionsOnExam: e.target.checked })}
            />
            <span>
              Imprimir los incisos A–{settings.optionCount === 5 ? 'E' : 'D'} debajo de cada
              pregunta
            </span>
          </label>
        </div>
      </div>

      {uncomputedCount > 0 && (
        <div className="border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
          {uncomputedCount} {uncomputedCount === 1 ? 'reactivo está' : 'reactivos están'} en modo
          automático pero no pudo evaluarse numéricamente. Revisa la pestaña Preguntas y cambia esos
          reactivos a «Opciones fijas» o «Pregunta abierta» para que la hoja clave sea exacta.
        </div>
      )}

      {/* Per-version individual downloads */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#18181B] pb-2">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[#18181B]">
            Descargas individuales por versión
          </h3>
          <span className="text-xs text-[#71717A] tabular-nums">
            {versions.length} {versions.length === 1 ? 'versión' : 'versiones'} · sin carpetas .zip
          </span>
        </div>

        <div className="bg-white border border-[#E4E4E7] divide-y divide-[#F0F0F2]">
          {versions.map((v) => {
            const examBusy = busyKey === `exam-${v.versionCode}`;
            const keyBusy = busyKey === `keysheet-${v.versionCode}`;
            return (
              <div
                key={v.versionCode}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 shrink-0 font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                    {v.versionCode}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-[#52525B] tabular-nums">
                      ID: {v.uniqueCode}
                    </div>
                    <div className="text-[11px] text-[#71717A]">
                      Carátula + hoja de alveolos + preguntas (no incluye respuestas)
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => handleExportSinglePdf(v)}
                    className="h-9 px-3.5 bg-[#1D3557] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#142640] transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{examBusy ? 'Generando…' : 'Descargar examen (PDF)'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => handleExportKeySheet(v)}
                    className="h-9 px-3.5 bg-white border border-[#1D3557] text-[#1D3557] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#1D3557] hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {keyBusy ? 'Generando…' : 'Hoja de respuestas correcta'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Separate teacher summary key */}
      <section className="bg-white border border-[#E4E4E7] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
            <FileKey2 className="w-4 h-4 text-[#1D3557]" />
            <span>Clave maestra del profesor (opcional)</span>
          </div>
          <p className="text-xs text-[#52525B] leading-relaxed">
            Resumen con la matriz de respuestas correctas de V-01 a V-
            {String(settings.versionCount).padStart(2, '0')} (semilla{' '}
            <span className="font-mono">{settings.seed}</span>).
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportTeacherKey}
          disabled={busyKey !== null}
          className="h-10 px-4 bg-white text-[#18181B] border border-[#D4D4D8] text-xs font-medium inline-flex items-center justify-center gap-2 hover:border-[#1D3557] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Descargar clave maestra</span>
        </button>
      </section>

      {error && (
        <p role="alert" className="text-sm font-medium text-[#B91C1C]">
          {error}
        </p>
      )}
      {status && !error && (
        <p role="status" className="text-sm text-[#1D3557]">
          {status}
        </p>
      )}
    </div>
  );
}
