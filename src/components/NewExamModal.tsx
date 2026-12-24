import { useEffect, useState } from 'react';
import { BookOpen, Calculator, Layers, X } from 'lucide-react';
import type { ExamSubjectMode } from '../types/exam';

const SUBJECT_SUGGESTIONS = [
  'Comprensión lectora',
  'Historia',
  'Biología',
  'Química',
  'Física',
  'Geografía',
  'Inglés',
  'Literatura',
  'Formación cívica',
];

interface NewExamModalProps {
  open: boolean;
  title?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (subjectMode: ExamSubjectMode, subjectName?: string) => void;
}

export function NewExamModal({
  open,
  title = 'Nuevo examen',
  confirmLabel = 'Crear examen',
  onCancel,
  onConfirm,
}: NewExamModalProps) {
  const [mode, setMode] = useState<ExamSubjectMode>('math');
  const [customSubject, setCustomSubject] = useState('Historia');

  useEffect(() => {
    if (open) {
      setMode('math');
      setCustomSubject('Historia');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'math') {
      onConfirm('math', 'Matemáticas');
    } else if (mode === 'other') {
      onConfirm('other', customSubject.trim() || 'Materia específica');
    } else {
      onConfirm('mixed', 'Multidisciplinario');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
    >
      <form
        onSubmit={handleSubmit}
        className="app-modal w-full max-w-lg p-6 my-auto space-y-5 text-[#18181B] dark:text-white"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#18181B] dark:text-white">{title}</h2>
            <p className="mt-1 text-xs text-[#52525B] dark:text-zinc-400">
              Elige si este examen será exclusivo de matemáticas, de otra materia específica o mixto.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar"
            className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setMode('math')}
            aria-pressed={mode === 'math'}
            className={`w-full text-left p-4 app-panel transition-colors flex items-start gap-3.5 ${
              mode === 'math'
                ? 'border-[#1D3557] dark:border-zinc-400 ring-1 ring-[#1D3557]/30 dark:ring-zinc-400/40 dark:!bg-[#27272A]'
                : 'hover:border-zinc-400 dark:hover:border-zinc-600'
            }`}
          >
            <Calculator className="w-5 h-5 text-[#1D3557] dark:text-zinc-200 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#18181B] dark:text-white">
                Exclusivo de Matemáticas
              </div>
              <p className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-300 leading-relaxed">
                Editor enfocado en operaciones con variables aleatorias, cálculo automático, figuras 2D/3D y gráficas cartesianas.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('other')}
            aria-pressed={mode === 'other'}
            className={`w-full text-left p-4 app-panel transition-colors flex items-start gap-3.5 ${
              mode === 'other'
                ? 'border-[#1D3557] dark:border-zinc-400 ring-1 ring-[#1D3557]/30 dark:ring-zinc-400/40 dark:!bg-[#27272A]'
                : 'hover:border-zinc-400 dark:hover:border-zinc-600'
            }`}
          >
            <BookOpen className="w-5 h-5 text-[#1D3557] dark:text-zinc-200 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#18181B] dark:text-white">
                Exclusivo de otra materia
              </div>
              <p className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-300 leading-relaxed">
                Espacio limpio para lectura, historia, ciencias, idiomas o humanidades con opciones evaluadas por ti, Verdadero/Falso y desarrollo.
              </p>
            </div>
          </button>

          {mode === 'other' && (
            <div className="app-panel p-3.5 space-y-2.5">
              <label
                htmlFor="new-exam-subject-name"
                className="block text-xs font-medium text-[#18181B] dark:text-white"
              >
                ¿De qué materia es este examen?
              </label>
              <input
                id="new-exam-subject-name"
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="Ej. Historia, Biología, Comprensión lectora, Inglés..."
                className="w-full h-9 app-input px-3 text-sm"
              />
              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_SUGGESTIONS.map((subj) => {
                  const selected = customSubject.trim().toLowerCase() === subj.toLowerCase();
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setCustomSubject(subj)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap border ${
                        selected
                          ? 'bg-[#1D3557] dark:bg-[#27272A] text-white border-[#1D3557] dark:border-zinc-500'
                          : 'bg-white dark:bg-[#121216] border-zinc-200 dark:border-zinc-800 text-[#18181B] dark:text-zinc-300 hover:border-[#1D3557] dark:hover:border-zinc-600'
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMode('mixed')}
            aria-pressed={mode === 'mixed'}
            className={`w-full text-left p-4 app-panel transition-colors flex items-start gap-3.5 ${
              mode === 'mixed'
                ? 'border-[#1D3557] dark:border-zinc-400 ring-1 ring-[#1D3557]/30 dark:ring-zinc-400/40 dark:!bg-[#27272A]'
                : 'hover:border-zinc-400 dark:hover:border-zinc-600'
            }`}
          >
            <Layers className="w-5 h-5 text-[#1D3557] dark:text-zinc-200 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#18181B] dark:text-white">
                Mixto / Varias materias
              </div>
              <p className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-300 leading-relaxed">
                Combina lecturas, reactivos teóricos de distintas áreas y ejercicios matemáticos en el mismo cuadernillo.
              </p>
            </div>
          </button>
        </div>

        <div className="pt-2 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm text-[#52525B] dark:text-zinc-300 app-panel hover:text-[#18181B] dark:hover:text-white hover:border-zinc-400 dark:hover:border-zinc-600"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-sm font-medium bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white hover:bg-[#142640] dark:hover:bg-[#3F3F46] whitespace-nowrap"
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
