import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { GeometryDimension, GeometryFigureId } from '../types/exam';
import {
  createDefaultQuestionFigure,
  GEOMETRY_CATALOG,
} from '../lib/geometryCatalog';
import { GeometryFigureSvg } from './GeometryFigureSvg';

type GalleryFilter = 'all' | GeometryDimension;

interface GeometryGalleryModalProps {
  open: boolean;
  selectedId?: GeometryFigureId;
  onSelect: (id: GeometryFigureId) => void;
  onClose: () => void;
}

export function GeometryGalleryModal({
  open,
  selectedId,
  onSelect,
  onClose,
}: GeometryGalleryModalProps) {
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const counts = useMemo(() => {
    const c2d = GEOMETRY_CATALOG.filter((f) => f.dimension === '2d').length;
    const c3d = GEOMETRY_CATALOG.filter((f) => f.dimension === '3d').length;
    return { all: GEOMETRY_CATALOG.length, '2d': c2d, '3d': c3d };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return GEOMETRY_CATALOG.filter((def) => {
      if (filter !== 'all' && def.dimension !== filter) return false;
      if (!q) return true;
      const haystack = `${def.name} ${def.description} ${def.formulaHint}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return haystack.includes(q);
    });
  }, [filter, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Galería de figuras geométricas"
      className="fixed inset-0 z-50 bg-[#18181B]/40 flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-[#E4E4E7] paper-sheet w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[#18181B]">
              Galería de figuras geométricas
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Inserta diagramas vectoriales 2D o 3D para problemas de áreas, perímetros y volúmenes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar galería de figuras"
            className="p-1.5 text-[#71717A] hover:text-[#18181B] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter bar + search */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#FAFAFA] border-b border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="Filtrar por dimensión"
            className="inline-flex items-center gap-1 p-1 bg-[#F4F4F5] border border-[#E4E4E7] overflow-x-auto"
          >
            {(
              [
                ['all', `Todas (${counts.all})`],
                ['2d', `2D · Áreas (${counts['2d']})`],
                ['3d', `3D · Volúmenes (${counts['3d']})`],
              ] as Array<[GalleryFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={filter === id}
                onClick={() => setFilter(id)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                  filter === id
                    ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar figura (ej. cilindro, trapecio)..."
              aria-label="Buscar figura geométrica"
              className="w-full h-9 bg-white border border-[#D4D4D8] pl-8 pr-3 text-xs text-[#18181B] placeholder:text-[#A1A1AA]"
            />
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-[#52525B]">
                No se encontraron figuras que coincidan con «{query}».
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
                className="mt-3 text-xs font-medium text-[#1D3557] hover:underline underline-offset-4"
              >
                Mostrar todas las figuras
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filtered.map((def) => {
                const isSelected = def.id === selectedId;
                const previewFig = createDefaultQuestionFigure(def.id);
                return (
                  <button
                    key={def.id}
                    type="button"
                    onClick={() => onSelect(def.id)}
                    className={`group text-left bg-white border transition-colors flex flex-col overflow-hidden ${
                      isSelected
                        ? 'border-[#1D3557] ring-1 ring-[#1D3557]'
                        : 'border-[#E4E4E7] hover:border-[#1D3557]'
                    }`}
                  >
                    <div className="bg-[#FAFAFA] border-b border-[#F0F0F2] px-2 py-2.5 flex items-center justify-center">
                      <GeometryFigureSvg
                        figure={previewFig}
                        decorative
                        className="w-full max-w-[140px] h-auto aspect-[4/3]"
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-[#18181B] group-hover:text-[#1D3557] leading-snug">
                            {def.name}
                          </span>
                          <span className="text-[10px] font-mono uppercase text-[#71717A] shrink-0">
                            {def.dimension}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-serif italic text-[#52525B] truncate">
                          {def.formulaHint}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 bg-[#FAFAFA] border-t border-[#E4E4E7] flex items-center justify-between gap-4 shrink-0">
          <span className="text-[11px] text-[#71717A]">
            Las etiquetas (base, altura, radio, etc.) se pueden personalizar después de insertar la figura.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-[#52525B] border border-[#D4D4D8] bg-white hover:text-[#18181B] whitespace-nowrap"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
