import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { TemplateKind } from '../types/exam';

interface SaveTemplateModalProps {
  open: boolean;
  defaultName: string;
  defaultDescription?: string;
  defaultKind?: TemplateKind;
  lockKind?: boolean;
  questionCount?: number;
  title?: string;
  onCancel: () => void;
  onSave: (name: string, description: string, kind: TemplateKind) => void;
}

export function SaveTemplateModal({
  open,
  defaultName,
  defaultDescription = '',
  defaultKind = 'exam',
  lockKind = false,
  questionCount = 0,
  title = 'Guardar como plantilla',
  onCancel,
  onSave,
}: SaveTemplateModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState(defaultDescription);
  const [kind, setKind] = useState<TemplateKind>(defaultKind);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setDescription(defaultDescription);
      setKind(defaultKind);
      setError('');
    }
  }, [open, defaultName, defaultDescription, defaultKind]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Escribe un nombre para identificar la plantilla.');
      return;
    }
    onSave(trimmed, description.trim(), kind);
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="backdrop:bg-black/50 dark:backdrop:bg-black/75 app-modal text-[#18181B] dark:text-white p-0 w-full max-w-md m-auto"
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[#18181B] dark:text-white">{title}</h2>
            <p className="mt-1 text-xs text-[#71717A] dark:text-zinc-400 leading-relaxed">
              Quedará disponible en la galería de plantillas para reutilizarla cuando quieras.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar diálogo"
            className="text-[#71717A] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white p-1 -m-1 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="tpl-save-name" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
              Nombre de la plantilla
            </label>
            <input
              id="tpl-save-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder={kind === 'cover' ? 'Ej. Carátula institucional' : 'Ej. Parcial multidisciplinario'}
              autoFocus
              className="app-input w-full h-10 px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="tpl-save-desc" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
              Descripción breve (opcional)
            </label>
            <textarea
              id="tpl-save-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Incluye marco doble, logotipo y dos secciones."
              className="app-input w-full p-3 text-sm leading-relaxed"
            />
          </div>

          {!lockKind && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                ¿Qué deseas guardar?
              </legend>
              <div className="grid grid-cols-1 gap-2">
                <label
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    kind === 'exam'
                      ? 'border-[#1D3557] dark:border-zinc-500 bg-[#1D3557]/5 dark:bg-[#27272A]'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181D] hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="tpl-kind"
                    checked={kind === 'exam'}
                    onChange={() => setKind('exam')}
                    className="mt-0.5 accent-[#1D3557] dark:accent-zinc-300"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#18181B] dark:text-white">Examen completo</div>
                    <div className="text-xs text-[#71717A] dark:text-zinc-400 tabular-nums">
                      Carátula y {questionCount} {questionCount === 1 ? 'reactivo' : 'reactivos'} con sus ajustes.
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    kind === 'cover'
                      ? 'border-[#1D3557] dark:border-zinc-500 bg-[#1D3557]/5 dark:bg-[#27272A]'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181D] hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="tpl-kind"
                    checked={kind === 'cover'}
                    onChange={() => setKind('cover')}
                    className="mt-0.5 accent-[#1D3557] dark:accent-zinc-300"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#18181B] dark:text-white">Solo diseño de carátula</div>
                    <div className="text-xs text-[#71717A] dark:text-zinc-400">
                      Tipografía, estilo, logotipos, instrucciones y campos del estudiante.
                    </div>
                  </div>
                </label>
              </div>
            </fieldset>
          )}
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="app-panel px-4 py-2 text-sm font-medium text-[#18181B] dark:text-white hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors whitespace-nowrap shrink-0"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg px-4 py-2 text-sm font-medium bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white hover:bg-[#142640] dark:hover:bg-[#3F3F46] transition-colors whitespace-nowrap shrink-0"
          >
            Guardar plantilla
          </button>
        </div>
      </form>
    </dialog>
  );
}
