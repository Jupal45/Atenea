import { useMemo, useState } from 'react';
import { Download, FileKey2, FileText, FolderArchive, RefreshCw } from 'lucide-react';
import type { Exam, ExportSettings, GeneratedExamVersion } from '../types/exam';
import { generateExamVersions } from '../lib/mathEngine';
import {
  exportSingleStudentExamPdf,
  exportStudentExamsFolderZip,
  exportTeacherKeyPdf,
} from '../lib/pdfExport';
import { generateRandomSeed } from '../lib/prng';

interface ExportPanelProps {
  exam: Exam;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
}

function chunkVersions(
  versions: GeneratedExamVersion[],
  perFolder: number
): GeneratedExamVersion[][] {
  const size = Math.max(1, Math.round(perFolder || 1));
  const chunks: GeneratedExamVersion[][] = [];
  for (let i = 0; i < versions.length; i += size) {
    chunks.push(versions.slice(i, i + size));
  }
  return chunks;
}

export function ExportPanel({ exam, onUpdateSettings }: ExportPanelProps) {
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [singleVersionIdx, setSingleVersionIdx] = useState<number>(0);

  const settings = exam.exportSettings;
  const examsPerFolder = Math.max(1, Math.min(50, settings.examsPerFolder || 5));

  const versions = useMemo(() => generateExamVersions(exam), [exam]);
  const folders = useMemo(
    () => chunkVersions(versions, examsPerFolder),
    [versions, examsPerFolder]
  );

  const safeSingleIdx = Math.min(singleVersionIdx, Math.max(0, versions.length - 1));
  const selectedVersion = versions[safeSingleIdx] ?? versions[0];

  const uncomputedCount = useMemo(() => {
    const first = versions[0];
    if (!first) return 0;
    return first.questions.filter((q) => q.evaluationStatus === 'uncomputed').length;
  }, [versions]);

  const handleExportSinglePdf = async () => {
    setError('');
    setStatus('');
    if (exam.questions.length === 0 || !selectedVersion) {
      setError('Agrega al menos un reactivo antes de exportar el PDF.');
      return;
    }
    setBusyKey('single');
    try {
      const file = await exportSingleStudentExamPdf(exam, selectedVersion);
      setStatus(`Examen individual descargado (1 examen en el PDF): ${file}`);
    } catch {
      setError('No se pudo generar el PDF individual.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportFolder = async (folderVersions: GeneratedExamVersion[], folderNum?: number) => {
    setError('');
    setStatus('');
    if (exam.questions.length === 0) {
      setError('Agrega al menos un reactivo antes de exportar la carpeta.');
      return;
    }
    const key = folderNum ? `folder-${folderNum}` : 'folder-all';
    setBusyKey(key);
    try {
      const file = await exportStudentExamsFolderZip(exam, folderVersions, folderNum);
      const countLabel =
        folderVersions.length === 1
          ? '1 PDF individual'
          : `${folderVersions.length} PDFs individuales`;
      setStatus(`Carpeta descargada (${countLabel}): ${file}`);
    } catch {
      setError('No se pudo generar la carpeta comprimida (.zip).');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportKey = () => {
    setError('');
    setStatus('');
    if (exam.questions.length === 0) {
      setError('Agrega al menos un reactivo antes de exportar la clave.');
      return;
    }
    try {
      const file = exportTeacherKeyPdf(exam, versions);
      setStatus(`Clave descargada por separado: ${file}`);
    } catch {
      setError('No se pudo generar el PDF de la clave del profesor.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-10">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#18181B]">
          Exportación lista para imprimir
        </h2>
        <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
          Cada archivo PDF contiene exactamente un examen único. Para varios alumnos, los exámenes
          se entregan en carpetas (.zip) con un PDF independiente por estudiante. La clave del
          profesor se descarga siempre aparte.
        </p>
      </div>

      {/* Settings */}
      <div className="bg-white border border-[#E4E4E7] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div>
          <label htmlFor="exp-count" className="block text-xs font-medium text-[#52525B] mb-1.5">
            Total de exámenes únicos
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
          <label
            htmlFor="exp-per-folder"
            className="block text-xs font-medium text-[#52525B] mb-1.5"
          >
            Exámenes por carpeta
          </label>
          <input
            id="exp-per-folder"
            type="number"
            min={1}
            max={50}
            value={examsPerFolder}
            onChange={(e) =>
              onUpdateSettings({
                examsPerFolder: Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 1))),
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

        <div className="sm:col-span-2">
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

        <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-[#F0F0F2]">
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
          reactivos a «Opciones fijas» o «Pregunta abierta» para que la clave del profesor sea exacta.
        </div>
      )}

      {/* Strictly separated export cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Student exams card: 1 PDF per exam, or folder ZIP(s) */}
        <section className="bg-white border border-[#E4E4E7] p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <FolderArchive className="w-5 h-5 text-[#18181B] shrink-0" />
              <span className="text-[11px] font-mono text-[#71717A] tabular-nums">
                1 examen / PDF
              </span>
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#18181B]">
                Exámenes para estudiantes
              </h3>
              <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                Cada PDF abre con la carátula (pág. 1), la hoja de alveolos (pág. 2) y los reactivos
                (pág. 3+). Nunca se combinan dos exámenes en un mismo PDF.
              </p>
            </div>

            {/* Single PDF download */}
            <div className="pt-3 border-t border-[#F0F0F2] space-y-2">
              <label
                htmlFor="exp-single-ver"
                className="block text-xs font-medium text-[#52525B]"
              >
                Examen individual (1 solo PDF)
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="exp-single-ver"
                  value={safeSingleIdx}
                  onChange={(e) => setSingleVersionIdx(Number(e.target.value))}
                  className="h-9 bg-white border border-[#D4D4D8] px-2.5 text-sm font-mono tabular-nums"
                >
                  {versions.map((v, idx) => (
                    <option key={v.versionCode} value={idx}>
                      {v.versionCode} · {v.uniqueCode}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={handleExportSinglePdf}
                  className="flex-1 h-9 px-3 bg-white border border-[#18181B] text-xs font-medium text-[#18181B] inline-flex items-center justify-center gap-1.5 hover:bg-[#18181B] hover:text-white transition-colors disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {busyKey === 'single' ? 'Generando…' : 'Descargar 1 examen PDF'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Folder ZIP downloads */}
          <div className="space-y-2.5">
            {folders.length === 1 ? (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => handleExportFolder(folders[0])}
                className="w-full h-11 bg-[#1D3557] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#142640] transition-colors disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>
                  {busyKey === 'folder-all'
                    ? 'Empaquetando carpeta…'
                    : `Descargar carpeta (.zip · ${versions.length} ${
                        versions.length === 1 ? 'PDF' : 'PDFs'
                      })`}
                </span>
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-[#52525B] tabular-nums">
                  {versions.length} exámenes divididos en {folders.length} carpetas (máx.{' '}
                  {examsPerFolder} por carpeta):
                </p>
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {folders.map((chunk, idx) => {
                    const folderNum = idx + 1;
                    const firstCode = chunk[0]?.versionCode ?? '';
                    const lastCode = chunk[chunk.length - 1]?.versionCode ?? '';
                    const isBusy = busyKey === `folder-${folderNum}`;
                    return (
                      <button
                        key={folderNum}
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => handleExportFolder(chunk, folderNum)}
                        className="w-full h-10 px-3 bg-[#1D3557] text-white text-xs font-medium inline-flex items-center justify-between gap-2 hover:bg-[#142640] transition-colors disabled:opacity-50"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {isBusy
                              ? 'Empaquetando…'
                              : `Carpeta ${folderNum} (${firstCode}${
                                  firstCode !== lastCode ? ` – ${lastCode}` : ''
                                })`}
                          </span>
                        </span>
                        <span className="font-mono text-[11px] opacity-85 tabular-nums">
                          {chunk.length} {chunk.length === 1 ? 'PDF' : 'PDFs'} · .zip
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <p className="text-xs text-[#71717A]">
              No incluye respuestas ni clave de corrección.
            </p>
          </div>
        </section>

        {/* Teacher key card: always strictly separate */}
        <section className="bg-white border border-[#E4E4E7] p-6 flex flex-col justify-between">
          <div>
            <FileKey2 className="w-5 h-5 text-[#1D3557]" />
            <h3 className="mt-4 text-base font-semibold text-[#18181B]">
              Clave del profesor
            </h3>
            <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
              Archivo PDF independiente con la matriz maestra de respuestas y el detalle resuelto
              de cada versión (V-01 a V-{String(settings.versionCount).padStart(2, '0')}).
            </p>
            <p className="mt-3 text-xs text-[#71717A] font-mono tabular-nums">
              Semilla vinculada: {settings.seed}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportKey}
            disabled={busyKey !== null}
            className="mt-6 w-full h-11 bg-white text-[#1D3557] border border-[#1D3557] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#1D3557] hover:text-white transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Descargar clave (PDF)</span>
          </button>
        </section>
      </div>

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
