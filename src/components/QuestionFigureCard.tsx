import { Box, Trash2 } from 'lucide-react';
import type { FigureAlign, FigureSize, QuestionFigure } from '../types/exam';
import { getFigureDef } from '../lib/geometryCatalog';
import { GeometryFigureSvg } from './GeometryFigureSvg';

interface QuestionFigureCardProps {
  figure: QuestionFigure;
  onChange: (next: QuestionFigure) => void;
  onOpenGallery: () => void;
  onRemove: () => void;
}

export function QuestionFigureCard({
  figure,
  onChange,
  onOpenGallery,
  onRemove,
}: QuestionFigureCardProps) {
  const def = getFigureDef(figure.id);
  if (!def) return null;

  const sizePreviewClass =
    figure.size === 'sm'
      ? 'max-w-[155px]'
      : figure.size === 'lg'
        ? 'max-w-[270px]'
        : 'max-w-[210px]';

  return (
    <div className="bg-[#FAFAFA] border border-[#E4E4E7] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E4E4E7]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#18181B]">{def.name}</span>
            <span className="text-[10px] font-mono uppercase text-[#1D3557]">
              {def.dimension}
            </span>
          </div>
          <p className="text-[11px] font-serif italic text-[#71717A]">{def.formulaHint}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenGallery}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
          >
            <Box className="w-3.5 h-3.5 text-[#1D3557]" />
            <span>Cambiar figura</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label="Quitar figura geométrica"
            title="Quitar figura"
            className="p-1.5 text-[#71717A] hover:text-[#B91C1C] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Live SVG preview mirroring PDF output */}
        <div className="md:col-span-5 bg-white border border-[#E4E4E7] p-3 flex flex-col">
          <div
            className={`w-full flex ${
              figure.align === 'center' ? 'justify-center' : 'justify-start'
            }`}
          >
            <div className={`w-full ${sizePreviewClass}`}>
              <GeometryFigureSvg figure={figure} className="w-full h-auto aspect-[4/3]" />
            </div>
          </div>
          {figure.caption?.trim() && (
            <p
              className={`mt-1 text-[11px] font-serif italic text-[#52525B] ${
                figure.align === 'center' ? 'text-center' : 'text-left'
              }`}
            >
              {figure.caption.trim()}
            </p>
          )}
        </div>

        {/* Editable properties */}
        <div className="md:col-span-7 space-y-3">
          {/* Dimension labels */}
          <div>
            <div className="text-[11px] font-medium text-[#52525B] mb-1.5">
              Medidas o etiquetas (deja vacío para ocultar)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {def.params.map((param) => (
                <label key={param.key} className="block">
                  <span className="block text-[10px] text-[#71717A] mb-0.5">{param.label}</span>
                  <input
                    type="text"
                    value={figure.labels[param.key] ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...figure,
                        labels: { ...figure.labels, [param.key]: e.target.value },
                      })
                    }
                    placeholder={param.placeholder}
                    className="w-full h-8 bg-white border border-[#D4D4D8] px-2.5 text-xs font-serif"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Caption */}
          <label className="block">
            <span className="block text-[11px] font-medium text-[#52525B] mb-1">
              Pie de figura (opcional)
            </span>
            <input
              type="text"
              value={figure.caption ?? ''}
              onChange={(e) => onChange({ ...figure, caption: e.target.value })}
              placeholder="Ej. Figura 1. Calcula el volumen del sólido."
              className="w-full h-8 bg-white border border-[#D4D4D8] px-2.5 text-xs"
            />
          </label>

          {/* Size & alignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <span className="block text-[10px] text-[#71717A] mb-1">Tamaño en PDF</span>
              <div className="inline-flex w-full border border-[#D4D4D8] bg-white divide-x divide-[#D4D4D8]">
                {(
                  [
                    ['sm', 'Pequeño'],
                    ['md', 'Mediano'],
                    ['lg', 'Grande'],
                  ] as Array<[FigureSize, string]>
                ).map(([sz, label]) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChange({ ...figure, size: sz })}
                    className={`flex-1 py-1.5 text-[11px] font-medium transition-colors ${
                      figure.size === sz
                        ? 'bg-[#1D3557] text-white'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[10px] text-[#71717A] mb-1">Alineación</span>
              <div className="inline-flex w-full border border-[#D4D4D8] bg-white divide-x divide-[#D4D4D8]">
                {(
                  [
                    ['left', 'Izquierda'],
                    ['center', 'Centro'],
                  ] as Array<[FigureAlign, string]>
                ).map(([al, label]) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => onChange({ ...figure, align: al })}
                    className={`flex-1 py-1.5 text-[11px] font-medium transition-colors ${
                      figure.align === al
                        ? 'bg-[#1D3557] text-white'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#52525B]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={figure.showLabels !== false}
                onChange={(e) => onChange({ ...figure, showLabels: e.target.checked })}
              />
              <span>Mostrar etiquetas</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
