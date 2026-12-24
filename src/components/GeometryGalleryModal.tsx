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
      className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="app-modal w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden text-[#18181B] dark:text-white">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[#18181B] dark:text-white">
              Galería de figuras geométricas
            </h2>
            <p className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-400">
              Inserta diagramas vectoriales 2D o 3D para problemas de áreas, perímetros y volúmenes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar galería de figuras"
            className="p-1.5 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter bar + search */}
        <div className="px-5 sm:px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="Filtrar por dimensión"
            className="inline-flex items-center gap-1 p-1 rounded-lg app-panel overflow-x-auto"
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
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                  filter === id
                    ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                    : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-[#52525B] dark:text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar figura (ej. cilindro, trapecio)..."
              aria-label="Buscar figura geométrica"
              className="w-full h-9 app-input pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-[#52525B] dark:text-zinc-300">
                No se encontraron figuras que coincidan con «{query}».
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
                className="mt-3 text-xs font-medium text-[#1D3557] dark:text-white hover:underline underline-offset-4"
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
                    className={`group text-left app-panel transition-colors flex flex-col overflow-hidden ${
                      isSelected
                        ? 'border-[#1D3557] dark:border-zinc-400 ring-1 ring-[#1D3557] dark:ring-zinc-400'
                        : 'hover:border-[#1D3557] dark:hover:border-zinc-500'
                    }`}
                  >
                    <div className="bg-white dark:bg-[#0C0C0F] border-b border-zinc-200 dark:border-zinc-800 px-2 py-2.5 flex items-center justify-center">
                      <GeometryFigureSvg
                        figure={previewFig}
                        decorative
                        className="w-full max-w-[140px] h-auto aspect-[4/3]"
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-[#18181B] dark:text-white group-hover:text-[#1D3557] dark:group-hover:text-zinc-200 leading-snug">
                            {def.name}
                          </span>
                          <span className="text-[10px] font-mono uppercase text-[#52525B] dark:text-zinc-400 shrink-0">
                            {def.dimension}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-serif italic text-[#52525B] dark:text-zinc-400 truncate">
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
        <div className="px-5 sm:px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <span className="text-[11px] text-[#52525B] dark:text-zinc-400">
            Las etiquetas (base, altura, radio, etc.) se pueden personalizar después de insertar la figura.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[#52525B] dark:text-zinc-300 app-panel hover:text-[#18181B] dark:hover:text-white whitespace-nowrap"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
