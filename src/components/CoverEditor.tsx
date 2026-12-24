import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BookmarkPlus,
  CornerDownLeft,
  CornerDownRight,
  CornerUpLeft,
  CornerUpRight,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  CoverConfig,
  CoverExtraText,
  CoverExtraTextPosition,
  CoverLogo,
  CoverStyle,
  CoverTextAlign,
  CoverTextFont,
  CoverTextKey,
  CoverTextStyle,
  LogoAlign,
  PdfDesignConfig,
  Template,
} from '../types/exam';
import {
  computeLogoBoxMm,
  COVER_EXTRA_TEXT_POSITIONS,
  COVER_FONT_GROUPS,
  COVER_FONT_OPTIONS,
  COVER_TEXT_META,
  createDefaultExtraTextStyle,
  fontFamilyCssFor,
  isCornerLogoAlign,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from '../lib/coverStyle';
import { buildCoverPreviewPdfBytes } from '../lib/pdfExport';
import { getWrappableSingleLogo } from './CoverLogoRow';
import { PdfPageCanvas } from './PdfPageCanvas';

interface CoverEditorProps {
  cover: CoverConfig;
  questionCount: number;
  totalPoints: number;
  previewCode?: string;
  paperSize?: 'letter' | 'a4';
  pdfDesign?: PdfDesignConfig;
  availableCoverTemplates?: Template[];
  onApplyCoverTemplate?: (template: Template) => void;
  onSaveCoverTemplate?: () => void;
  onChange: (next: CoverConfig) => void;
}

function makeLogoId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `logo_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `logo_${Math.random().toString(36).slice(2, 10)}`;
}

function makeExtraTextId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `extra_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `extra_${Math.random().toString(36).slice(2, 10)}`;
}

const TEXT_KEYS: CoverTextKey[] = ['title', 'subtitle', 'institution', 'instructions'];

export function CoverEditor({
  cover,
  questionCount,
  totalPoints,
  previewCode = 'A7K3M',
  paperSize = 'letter',
  pdfDesign,
  availableCoverTemplates,
  onApplyCoverTemplate,
  onSaveCoverTemplate,
  onChange,
}: CoverEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [activeTextKey, setActiveTextKey] = useState<CoverTextKey>('title');
  const [previewPdfBytes, setPreviewPdfBytes] = useState<Uint8Array | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const hasGeneratedRef = useRef(false);

  const typography = mergeCoverTypography(cover.typography);
  const extraTexts = normalizeCoverExtraTexts(cover.extraTexts);

  useEffect(() => {
    let cancelled = false;
    const delayMs = hasGeneratedRef.current ? 220 : 0;
    const timer = window.setTimeout(() => {
      setGeneratingPdf(true);
      buildCoverPreviewPdfBytes(cover, previewCode, questionCount, totalPoints, paperSize, pdfDesign)
        .then((bytes) => {
          if (!cancelled) {
            hasGeneratedRef.current = true;
            setPreviewPdfBytes(bytes);
          }
        })
        .catch(() => {
          // Keep last valid rendered preview on transient errors
        })
        .finally(() => {
          if (!cancelled) setGeneratingPdf(false);
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cover, previewCode, questionCount, totalPoints, paperSize, pdfDesign]);

  const update = <K extends keyof CoverConfig>(key: K, value: CoverConfig[K]) => {
    onChange({ ...cover, [key]: value });
  };

  const updateTextStyle = (key: CoverTextKey, patch: Partial<CoverTextStyle>) => {
    update('typography', {
      ...typography,
      [key]: { ...typography[key], ...patch },
    });
  };

  const addExtraText = () => {
    const next: CoverExtraText = {
      id: makeExtraTextId(),
      text: '',
      style: createDefaultExtraTextStyle(),
      position: 'after-institution',
    };
    update('extraTexts', [...extraTexts, next]);
  };

  const updateExtraText = (id: string, patch: Partial<CoverExtraText>) => {
    update(
      'extraTexts',
      extraTexts.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const updateExtraTextStyle = (id: string, patch: Partial<CoverTextStyle>) => {
    update(
      'extraTexts',
      extraTexts.map((item) =>
        item.id === id ? { ...item, style: { ...item.style, ...patch } } : item
      )
    );
  };

  const removeExtraText = (id: string) => {
    update(
      'extraTexts',
      extraTexts.filter((item) => item.id !== id)
    );
  };

  const handleLogosUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    Promise.all(
      files.map(
        (file) =>
          new Promise<CoverLogo | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                const dataUrl = reader.result;
                const img = new Image();
                img.onload = () => {
                  const ratio =
                    img.naturalWidth && img.naturalHeight
                      ? img.naturalWidth / img.naturalHeight
                      : 1;
                  resolve({
                    id: makeLogoId(),
                    dataUrl,
                    name: file.name.replace(/\.[^.]+$/, ''),
                    sizeMm: 18,
                    align: 'left',
                    aspectRatio: ratio,
                  });
                };
                img.onerror = () => {
                  resolve({
                    id: makeLogoId(),
                    dataUrl,
                    name: file.name.replace(/\.[^.]+$/, ''),
                    sizeMm: 18,
                    align: 'left',
                  });
                };
                img.src = dataUrl;
              } else {
                resolve(null);
              }
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    ).then((loaded) => {
      const valid = loaded.filter((x): x is CoverLogo => x !== null);
      if (valid.length > 0) {
        update('logos', [...cover.logos, ...valid]);
      }
      if (fileRef.current) fileRef.current.value = '';
    });
  };

  const updateLogo = (id: string, patch: Partial<CoverLogo>) => {
    update(
      'logos',
      cover.logos.map((l) => (l.id === id ? { ...l, ...patch } : l))
    );
  };

  const removeLogo = (id: string) => {
    update(
      'logos',
      cover.logos.filter((l) => l.id !== id)
    );
  };

  const activeLogoGroups =
    (cover.logos.some((l) => l.align === 'left') ? 1 : 0) +
    (cover.logos.some((l) => l.align === 'center') ? 1 : 0) +
    (cover.logos.some((l) => l.align === 'right') ? 1 : 0);

  const isA4 = paperSize === 'a4';
  const aspectClass = isA4 ? 'aspect-[210/297]' : 'aspect-[8.5/11]';
  const paperLabel = isA4 ? 'A4' : 'Tamaño Carta';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      {/* Left: Cover configuration form */}
      <div className="lg:col-span-6 space-y-6 app-card p-6">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#18181B] dark:text-white">
            Carátula del examen
          </h2>
          <p className="mt-1 text-sm text-[#52525B] dark:text-zinc-300">
            Aparecerá en la página 1. La hoja de alveolos se coloca siempre en la página 2.
          </p>
        </div>

        {(onApplyCoverTemplate || onSaveCoverTemplate) && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 app-panel">
            {onApplyCoverTemplate && availableCoverTemplates && availableCoverTemplates.length > 0 && (
              <div className="flex-1 min-w-0">
                <label htmlFor="cover-tpl-picker" className="sr-only">
                  Aplicar plantilla de carátula
                </label>
                <select
                  id="cover-tpl-picker"
                  defaultValue=""
                  onChange={(e) => {
                    const tpl = availableCoverTemplates.find((t) => t.id === e.target.value);
                    if (tpl) {
                      onApplyCoverTemplate(tpl);
                    }
                    e.target.value = '';
                  }}
                  className="w-full h-9 app-input px-2.5 text-xs"
                >
                  <option value="" disabled>
                    Aplicar diseño de carátula…
                  </option>
                  {availableCoverTemplates.some((t) => !t.builtIn) && (
                    <optgroup label="Mis plantillas">
                      {availableCoverTemplates
                        .filter((t) => !t.builtIn)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  <optgroup label="Plantillas prediseñadas">
                    {availableCoverTemplates
                      .filter((t) => t.builtIn)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>
            )}

            {onSaveCoverTemplate && (
              <button
                type="button"
                onClick={onSaveCoverTemplate}
                className="h-9 px-3 rounded-lg app-card text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Guardar carátula</span>
              </button>
            )}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="cover-title" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
              Título del examen
            </label>
            <input
              id="cover-title"
              type="text"
              value={cover.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="Ej. Evaluación parcial multidisciplinaria"
              className="w-full h-10 app-input px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cover-sub" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                Materia / Subtítulo
              </label>
              <input
                id="cover-sub"
                type="text"
                value={cover.subtitle}
                onChange={(e) => update('subtitle', e.target.value)}
                placeholder="Ej. Ciencias, Lectura y Matemáticas"
                className="w-full h-10 app-input px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cover-inst" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                Institución / Facultad
              </label>
              <input
                id="cover-inst"
                type="text"
                value={cover.institution}
                onChange={(e) => update('institution', e.target.value)}
                placeholder="Ej. Colegio / Facultad de Humanidades"
                className="w-full h-10 app-input px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="cover-author" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                Docente
              </label>
              <input
                id="cover-author"
                type="text"
                value={cover.author}
                onChange={(e) => update('author', e.target.value)}
                placeholder="Nombre del docente"
                className="w-full h-10 app-input px-3 text-sm"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="cover-dur" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                Duración
              </label>
              <input
                id="cover-dur"
                type="text"
                value={cover.duration}
                onChange={(e) => update('duration', e.target.value)}
                placeholder="60 min"
                className="w-full h-10 app-input px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="cover-score" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                Etiqueta de puntaje (opcional)
              </label>
              <input
                id="cover-score"
                type="text"
                value={cover.totalScoreLabel}
                onChange={(e) => update('totalScoreLabel', e.target.value)}
                placeholder={`Automático: ${totalPoints} ${totalPoints === 1 ? 'pt' : 'pts'}`}
                className="w-full min-w-0 h-10 app-input px-3 text-sm"
              />
            </div>

            <div className="min-w-0">
              <span className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                Estilo de carátula
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg app-panel">
                {(
                  [
                    ['minimal', 'Minimal'],
                    ['academic', 'Académico'],
                    ['editorial', 'Editorial'],
                  ] as Array<[CoverStyle, string]>
                ).map(([styleId, label]) => (
                  <button
                    key={styleId}
                    type="button"
                    onClick={() => update('style', styleId)}
                    className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      cover.style === styleId
                        ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                        : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Typography, size & alignment controls for cover texts */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div>
              <span className="block text-xs font-medium text-[#52525B] dark:text-zinc-300">
                Tipografía, tamaño y posición de los textos
              </span>
              <span className="text-xs text-[#52525B] dark:text-zinc-400">
                Selecciona un elemento de la carátula para personalizarlo
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg app-panel">
              {TEXT_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTextKey(key)}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTextKey === key
                      ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  {COVER_TEXT_META[key].label}
                </button>
              ))}
            </div>

            {(() => {
              const meta = COVER_TEXT_META[activeTextKey];
              const current = typography[activeTextKey];
              return (
                <div className="app-panel p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`text-font-${activeTextKey}`}
                        className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1.5"
                      >
                        Tipografía ({COVER_FONT_OPTIONS.length} fuentes)
                      </label>
                      <select
                        id={`text-font-${activeTextKey}`}
                        value={current.font}
                        onChange={(e) =>
                          updateTextStyle(activeTextKey, {
                            font: e.target.value as CoverTextFont,
                          })
                        }
                        style={{ fontFamily: fontFamilyCssFor(current.font) }}
                        className="w-full h-9 app-input px-2.5 text-sm"
                      >
                        {COVER_FONT_GROUPS.map((group) => (
                          <optgroup key={group} label={group}>
                            {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map((opt) => (
                              <option
                                key={opt.id}
                                value={opt.id}
                                style={{ fontFamily: opt.cssFamily }}
                              >
                                {opt.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
                        Posición y estilo
                      </span>
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 flex items-center gap-1 p-0.5 rounded-lg app-card h-9">
                          {(
                            [
                              ['left', 'Izq.', AlignLeft],
                              ['center', 'Centro', AlignCenter],
                              ['right', 'Der.', AlignRight],
                            ] as Array<[CoverTextAlign, string, typeof AlignLeft]>
                          ).map(([alignId, label, Icon]) => (
                            <button
                              key={alignId}
                              type="button"
                              onClick={() => updateTextStyle(activeTextKey, { align: alignId })}
                              className={`flex-1 h-full rounded-md inline-flex items-center justify-center gap-1 text-xs font-medium transition-colors ${
                                current.align === alignId
                                  ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                                  : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateTextStyle(activeTextKey, { bold: !current.bold })
                          }
                          aria-pressed={Boolean(current.bold)}
                          aria-label={`Negrita para ${meta.label.toLowerCase()}`}
                          title="Negrita"
                          className={`h-9 w-9 rounded-lg shrink-0 inline-flex items-center justify-center border transition-colors ${
                            current.bold
                              ? 'bg-[#1D3557] dark:bg-[#27272A] text-white border-[#1D3557] dark:border-zinc-500'
                              : 'app-card text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white'
                          }`}
                        >
                          <Bold className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                      <label
                        htmlFor={`text-size-${activeTextKey}`}
                        className="font-medium text-[#52525B] dark:text-zinc-300"
                      >
                        Tamaño de {meta.label.toLowerCase()} (máx. 100 pt)
                      </label>
                      <div className="inline-flex items-center gap-1">
                        <input
                          id={`text-size-num-${activeTextKey}`}
                          type="number"
                          min={meta.minPt}
                          max={meta.maxPt}
                          step={0.5}
                          value={current.sizePt}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (Number.isFinite(raw)) {
                              updateTextStyle(activeTextKey, {
                                sizePt: Math.max(meta.minPt, Math.min(meta.maxPt, raw)),
                              });
                            }
                          }}
                          className="w-16 h-7 app-input px-1.5 text-xs font-mono tabular-nums text-right"
                        />
                        <span className="font-mono text-[#52525B] dark:text-zinc-400">pt</span>
                      </div>
                    </div>
                    <input
                      id={`text-size-${activeTextKey}`}
                      type="range"
                      min={meta.minPt}
                      max={meta.maxPt}
                      step={0.5}
                      value={current.sizePt}
                      onChange={(e) =>
                        updateTextStyle(activeTextKey, { sizePt: Number(e.target.value) })
                      }
                      className="w-full accent-[#1D3557] dark:accent-zinc-300"
                    />
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Extra custom texts on the cover */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="block text-xs font-medium text-[#52525B] dark:text-zinc-300">
                  Textos extra en la portada ({extraTexts.length})
                </span>
                <span className="text-xs text-[#52525B] dark:text-zinc-400">
                  Agrega notas, ciclo escolar, avisos o leyendas personalizadas
                </span>
              </div>
              <button
                type="button"
                onClick={addExtraText}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar texto</span>
              </button>
            </div>

            {extraTexts.length > 0 && (
              <div className="space-y-3">
                {extraTexts.map((item, idx) => (
                  <div
                    key={item.id}
                    data-extra-text-card={item.id}
                    className="app-panel p-3.5 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <label
                          htmlFor={`extra-text-${item.id}`}
                          className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1"
                        >
                          Texto extra {idx + 1}
                        </label>
                        <textarea
                          id={`extra-text-${item.id}`}
                          rows={2}
                          value={item.text}
                          onChange={(e) => updateExtraText(item.id, { text: e.target.value })}
                          placeholder="Ej. Ciclo escolar 2026-2 · Turno matutino"
                          className="w-full app-input px-2.5 py-2 text-sm leading-snug"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeExtraText(item.id)}
                        aria-label={`Quitar texto extra ${idx + 1}`}
                        className="mt-5 p-1.5 text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`extra-pos-${item.id}`}
                          className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1"
                        >
                          Ubicación
                        </label>
                        <select
                          id={`extra-pos-${item.id}`}
                          value={item.position}
                          onChange={(e) =>
                            updateExtraText(item.id, {
                              position: e.target.value as CoverExtraTextPosition,
                            })
                          }
                          className="w-full h-9 app-input px-2.5 text-xs"
                        >
                          {COVER_EXTRA_TEXT_POSITIONS.map((pos) => (
                            <option key={pos.id} value={pos.id}>
                              {pos.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`extra-font-${item.id}`}
                          className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1"
                        >
                          Tipografía
                        </label>
                        <select
                          id={`extra-font-${item.id}`}
                          value={item.style.font}
                          onChange={(e) =>
                            updateExtraTextStyle(item.id, {
                              font: e.target.value as CoverTextFont,
                            })
                          }
                          style={{ fontFamily: fontFamilyCssFor(item.style.font) }}
                          className="w-full h-9 app-input px-2.5 text-xs"
                        >
                          {COVER_FONT_GROUPS.map((group) => (
                            <optgroup key={group} label={group}>
                              {COVER_FONT_OPTIONS.filter((opt) => opt.group === group).map(
                                (opt) => (
                                  <option
                                    key={opt.id}
                                    value={opt.id}
                                    style={{ fontFamily: opt.cssFamily }}
                                  >
                                    {opt.label}
                                  </option>
                                )
                              )}
                            </optgroup>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div>
                        <span className="block text-[11px] font-medium text-[#52525B] dark:text-zinc-300 mb-1">
                          Alineación y estilo
                        </span>
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 flex items-center gap-1 p-0.5 rounded-lg app-card h-9">
                            {(
                              [
                                ['left', 'Izq.', AlignLeft],
                                ['center', 'Centro', AlignCenter],
                                ['right', 'Der.', AlignRight],
                              ] as Array<[CoverTextAlign, string, typeof AlignLeft]>
                            ).map(([alignId, label, Icon]) => (
                              <button
                                key={alignId}
                                type="button"
                                onClick={() => updateExtraTextStyle(item.id, { align: alignId })}
                                className={`flex-1 h-full rounded-md inline-flex items-center justify-center gap-1 text-xs font-medium transition-colors ${
                                  item.style.align === alignId
                                    ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                                    : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateExtraTextStyle(item.id, { bold: !item.style.bold })
                            }
                            aria-pressed={Boolean(item.style.bold)}
                            aria-label={`Negrita para texto extra ${idx + 1}`}
                            title="Negrita"
                            className={`h-9 w-9 rounded-lg shrink-0 inline-flex items-center justify-center border transition-colors ${
                              item.style.bold
                                ? 'bg-[#1D3557] dark:bg-[#27272A] text-white border-[#1D3557] dark:border-zinc-500'
                                : 'app-card text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white'
                            }`}
                          >
                            <Bold className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                          <label
                            htmlFor={`extra-size-${item.id}`}
                            className="font-medium text-[#52525B] dark:text-zinc-300"
                          >
                            Tamaño
                          </label>
                          <div className="inline-flex items-center gap-1">
                            <input
                              id={`extra-size-num-${item.id}`}
                              type="number"
                              min={6}
                              max={100}
                              step={0.5}
                              value={item.style.sizePt}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                if (Number.isFinite(raw)) {
                                  updateExtraTextStyle(item.id, {
                                    sizePt: Math.max(6, Math.min(100, raw)),
                                  });
                                }
                              }}
                              className="w-16 h-7 app-input px-1.5 text-xs font-mono tabular-nums text-right"
                            />
                            <span className="font-mono text-[#52525B] dark:text-zinc-400">pt</span>
                          </div>
                        </div>
                        <input
                          id={`extra-size-${item.id}`}
                          type="range"
                          min={6}
                          max={100}
                          step={0.5}
                          value={item.style.sizePt}
                          onChange={(e) =>
                            updateExtraTextStyle(item.id, { sizePt: Number(e.target.value) })
                          }
                          className="w-full accent-[#1D3557] dark:accent-zinc-300"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Multiple Logos Section */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="block text-xs font-medium text-[#52525B] dark:text-zinc-300">
                  Logotipos en la carátula ({cover.logos.length})
                </span>
                <span className="text-xs text-[#52525B] dark:text-zinc-400">
                  Sube uno o varios y ajusta su tamaño y alineación
                </span>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleLogosUpload}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar logotipo</span>
              </button>
            </div>

            {cover.logos.length > 0 && (
              <div className="space-y-3">
                {cover.logos.map((logo) => (
                  <div
                    key={logo.id}
                    className="app-panel p-3 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-white dark:bg-[#0C0C0F] rounded-md border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0 overflow-hidden p-1">
                          <img
                            src={logo.dataUrl}
                            alt={logo.name}
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                        <span className="text-xs font-medium text-[#18181B] dark:text-white truncate">
                          {logo.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLogo(logo.id)}
                        aria-label={`Quitar logotipo ${logo.name}`}
                        className="p-1.5 text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div>
                        {(() => {
                          const isCorner = isCornerLogoAlign(logo.align);
                          const wrappable = !isCorner ? getWrappableSingleLogo(cover.logos) : null;
                          const maxGroupMm = isCorner
                            ? 171.9 * 0.46
                            : wrappable
                              ? Math.min(171.9 * 0.62, 171.9 - 32)
                              : activeLogoGroups <= 1
                                ? 171.9
                                : activeLogoGroups === 2
                                  ? 171.9 * 0.48
                                  : 171.9 * 0.32;
                          const sameZone = cover.logos.filter((l) => l.align === logo.align).length;
                          const maxW =
                            sameZone === 1
                              ? maxGroupMm
                              : Math.max(14, (maxGroupMm - (sameZone - 1) * 3.5) / sameZone);
                          const box = computeLogoBoxMm(logo.sizeMm, logo.aspectRatio, maxW);
                          return (
                            <div className="flex items-center justify-between text-[11px] text-[#52525B] dark:text-zinc-300 mb-1 gap-2">
                              <label htmlFor={`logo-size-${logo.id}`}>Tamaño</label>
                              <span className="font-mono tabular-nums text-right">
                                {Math.round(box.heightMm)} mm
                                {box.clamped ? ' · ancho máx.' : ''}
                              </span>
                            </div>
                          );
                        })()}
                        <input
                          id={`logo-size-${logo.id}`}
                          type="range"
                          min={10}
                          max={48}
                          step={1}
                          value={logo.sizeMm}
                          onChange={(e) =>
                            updateLogo(logo.id, { sizeMm: Number(e.target.value) })
                          }
                          className="w-full accent-[#1D3557] dark:accent-zinc-300"
                        />
                      </div>

                      <div>
                        <span className="block text-[11px] text-[#52525B] dark:text-zinc-300 mb-1">Posición</span>
                        <div className="space-y-1">
                          <div className="flex items-center gap-1 p-0.5 rounded-lg app-card">
                            {(
                              [
                                ['left', 'Izq.', AlignLeft],
                                ['center', 'Centro', AlignCenter],
                                ['right', 'Der.', AlignRight],
                              ] as Array<[LogoAlign, string, typeof AlignLeft]>
                            ).map(([align, label, Icon]) => (
                              <button
                                key={align}
                                type="button"
                                onClick={() => updateLogo(logo.id, { align })}
                                aria-label={`Alinear ${logo.name} a ${label}`}
                                aria-pressed={logo.align === align}
                                className={`flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  logo.align === align
                                    ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                                    : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                                }`}
                              >
                                <Icon className="w-3 h-3" />
                                <span>{label}</span>
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg app-card">
                            {(
                              [
                                ['top-left', 'Sup. izq.', 'Extremo izquierdo superior', CornerUpLeft],
                                ['top-right', 'Sup. der.', 'Extremo derecho superior', CornerUpRight],
                                ['bottom-left', 'Inf. izq.', 'Extremo izquierdo inferior', CornerDownLeft],
                                ['bottom-right', 'Inf. der.', 'Extremo derecho inferior', CornerDownRight],
                              ] as Array<[LogoAlign, string, string, typeof AlignLeft]>
                            ).map(([align, label, ariaDetail, Icon]) => (
                              <button
                                key={align}
                                type="button"
                                onClick={() => updateLogo(logo.id, { align })}
                                aria-label={`Colocar ${logo.name} en ${ariaDetail}`}
                                title={ariaDetail}
                                aria-pressed={logo.align === align}
                                className={`inline-flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  logo.align === align
                                    ? 'bg-[#1D3557]/10 dark:bg-[#27272A] text-[#18181B] dark:text-white'
                                    : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                                }`}
                              >
                                <Icon className="w-3 h-3" />
                                <span>{label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="cover-instr" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
              Instrucciones generales
            </label>
            <textarea
              id="cover-instr"
              rows={3}
              value={cover.instructions}
              onChange={(e) => update('instructions', e.target.value)}
              className="w-full app-input p-3 text-sm leading-relaxed"
            />
          </div>

          <div>
            <label htmlFor="cover-as-instr" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
              Instrucciones para la hoja de alveolos (página 2)
            </label>
            <textarea
              id="cover-as-instr"
              rows={2}
              value={cover.answerSheetInstructions}
              onChange={(e) => update('answerSheetInstructions', e.target.value)}
              className="w-full app-input p-3 text-sm leading-relaxed"
            />
          </div>

          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <span className="block text-xs font-medium text-[#52525B] dark:text-zinc-300">
              Campos a llenar por el estudiante
            </span>
            <div className="flex flex-wrap gap-x-5 gap-y-2.5 text-sm text-[#18181B] dark:text-white">
              {cover.studentFields.map((field) => (
                <label key={field.id} className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={field.enabled}
                    onChange={(e) =>
                      update(
                        'studentFields',
                        cover.studentFields.map((f) =>
                          f.id === field.id ? { ...f, enabled: e.target.checked } : f
                        )
                      )
                    }
                    className="accent-[#1D3557] dark:accent-zinc-300"
                  />
                  <span>{field.label}</span>
                </label>
              ))}
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cover.showVersionCode}
                  onChange={(e) => update('showVersionCode', e.target.checked)}
                  className="accent-[#1D3557] dark:accent-zinc-300"
                />
                <span>Código de versión</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Real jsPDF cover sheet preview (strictly light paper) */}
      <div className="lg:col-span-6 lg:sticky lg:top-24">
        <div className="text-xs text-[#52525B] dark:text-zinc-300 mb-2.5 flex items-center justify-between gap-2">
          <span>Vista previa — Página 1</span>
          <span className="font-mono tabular-nums">
            {generatingPdf && previewPdfBytes ? 'Actualizando PDF…' : paperLabel}
          </span>
        </div>
        <div className="w-full max-w-[460px] mx-auto" data-paper-size={paperSize}>
          <PdfPageCanvas
            pdfBytes={previewPdfBytes}
            pageNumber={1}
            aspectClass={aspectClass}
            maxRenderWidthPx={560}
            label="Vista previa de carátula"
          />
        </div>
      </div>
    </div>
  );
}
