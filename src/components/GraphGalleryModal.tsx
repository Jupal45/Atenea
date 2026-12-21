import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { QuestionGraph } from '../types/exam';
import {
  createBlankGraph,
  createGraphFromPreset,
  GRAPH_PRESETS,
  type GraphPresetCategory,
} from '../lib/graphEngine';
import { QuestionGraphSvg } from './QuestionGraphSvg';

type GraphFilter = 'all' | GraphPresetCategory;

interface GraphGalleryModalProps {
  open: boolean;
  onSelect: (graph: QuestionGraph) => void;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<GraphPresetCategory, string> = {
  algebra: 'Álgebra',
  calculo: 'Cálculo',
  funciones: 'Funciones',
};

export function GraphGalleryModal({ open, onSelect, onClose }: GraphGalleryModalProps) {
  const [filter, setFilter] = useState<GraphFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const counts = useMemo(
    () => ({
      all: GRAPH_PRESETS.length,
      algebra: GRAPH_PRESETS.filter((p) => p.category === 'algebra').length,
      calculo: GRAPH_PRESETS.filter((p) => p.category === 'calculo').length,
      funciones: GRAPH_PRESETS.filter((p) => p.category === 'funciones').length,
    }),
    []
  );

  const filtered = useMemo(() => {
    const q = query
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return GRAPH_PRESETS.filter((preset) => {
      if (filter !== 'all' && preset.category !== filter) return false;
      if (!q) return true;
      const haystack = `${preset.name} ${preset.description} ${preset.graph.curves.map((c) => c.expression).join(' ')}`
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
      aria-label="Galería de gráficas cartesianas"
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
              Galería de gráficas cartesianas
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Elige una plantilla para ejercicios de ecuaciones, funciones, derivadas o integrales definidas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar galería de gráficas"
            className="p-1.5 text-[#71717A] hover:text-[#18181B] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter bar + search */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#FAFAFA] border-b border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="Filtrar por categoría"
            className="inline-flex items-center gap-1 p-1 bg-[#F4F4F5] border border-[#E4E4E7] overflow-x-auto"
          >
            {(
              [
                ['all', `Todas (${counts.all})`],
                ['algebra', `Álgebra y rectas (${counts.algebra})`],
                ['calculo', `Cálculo (${counts.calculo})`],
                ['funciones', `Funciones (${counts.funciones})`],
              ] as Array<[GraphFilter, string]>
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
              placeholder="Buscar gráfica..."
              aria-label="Buscar gráfica cartesiana"
              className="w-full h-9 bg-white border border-[#D4D4D8] pl-8 pr-3 text-xs text-[#18181B] placeholder:text-[#A1A1AA]"
            />
          </div>
        </div>

        {/* Preset Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-[#52525B]">
                No se encontraron gráficas que coincidan con «{query}».
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
                className="mt-3 text-xs font-medium text-[#1D3557] hover:underline underline-offset-4"
              >
                Mostrar todas las plantillas
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelect(createGraphFromPreset(preset.id))}
                  className="group text-left bg-white border border-[#E4E4E7] hover:border-[#1D3557] transition-colors flex flex-col overflow-hidden"
                >
                  <div className="bg-[#FAFAFA] border-b border-[#F0F0F2] px-3 py-2.5 flex items-center justify-center">
                    <QuestionGraphSvg
                      graph={preset.graph}
                      decorative
                      className="w-full max-w-[210px] h-auto aspect-[4/3]"
                    />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#18181B] group-hover:text-[#1D3557] leading-snug">
                        {preset.name}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#71717A] shrink-0">
                        {CATEGORY_LABELS[preset.category]}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#52525B] leading-snug">
                      {preset.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 bg-[#FAFAFA] border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onSelect(createBlankGraph())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D3557] bg-white border border-[#D4D4D8] hover:border-[#1D3557] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Gráfica en blanco</span>
          </button>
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
