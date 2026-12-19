import { useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Bold, BookmarkPlus, Plus, Trash2 } from 'lucide-react';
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
  Template,
} from '../types/exam';
import {
  alignClassFor,
  computeLogoBoxMm,
  COVER_EXTRA_TEXT_POSITIONS,
  COVER_FONT_GROUPS,
  COVER_FONT_OPTIONS,
  COVER_TEXT_META,
  createDefaultExtraTextStyle,
  fontFamilyCssFor,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from '../lib/coverStyle';
import { CoverFloatLogo, CoverLogoRow, getWrappableSingleLogo } from './CoverLogoRow';

interface CoverEditorProps {
  cover: CoverConfig;
  questionCount: number;
  totalPoints: number;
  previewCode?: string;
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
  availableCoverTemplates,
  onApplyCoverTemplate,
  onSaveCoverTemplate,
  onChange,
}: CoverEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [activeTextKey, setActiveTextKey] = useState<CoverTextKey>('title');

  const typography = mergeCoverTypography(cover.typography);
  const extraTexts = normalizeCoverExtraTexts(cover.extraTexts);
  const headerExtraTexts = extraTexts.filter((t) => t.position === 'header' && t.text.trim());
  const afterInstExtraTexts = extraTexts.filter(
    (t) => t.position === 'after-institution' && t.text.trim()
  );
  const footerExtraTexts = extraTexts.filter((t) => t.position === 'footer' && t.text.trim());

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

  const activeFields = cover.studentFields.filter((f) => f.enabled);
  const activeLogoGroups =
    (cover.logos.some((l) => l.align === 'left') ? 1 : 0) +
    (cover.logos.some((l) => l.align === 'center') ? 1 : 0) +
    (cover.logos.some((l) => l.align === 'right') ? 1 : 0);

  // Scale mm -> miniature preview px (~460px wide with p-9 represents 215.9mm Letter => ~1.8 px/mm)
  const mmToPx = (mm: number) => Math.round(mm * 1.8);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      {/* Left: Cover configuration form */}
      <div className="lg:col-span-6 space-y-6">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#18181B]">
            Carátula del examen
          </h2>
          <p className="mt-1 text-sm text-[#52525B]">
            Aparecerá en la página 1. La hoja de alveolos se coloca siempre en la página 2.
          </p>
        </div>

        {(onApplyCoverTemplate || onSaveCoverTemplate) && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 bg-white border border-[#E4E4E7]">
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
                  className="w-full h-9 bg-white border border-[#D4D4D8] px-2.5 text-xs text-[#18181B]"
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
                className="h-9 px-3 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] hover:text-[#1D3557] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Guardar carátula</span>
              </button>
            )}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="cover-title" className="block text-xs font-medium text-[#52525B] mb-1.5">
              Título del examen
            </label>
            <input
              id="cover-title"
              type="text"
              value={cover.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="Ej. Parcial de Cálculo I"
              className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cover-sub" className="block text-xs font-medium text-[#52525B] mb-1.5">
                Materia / Subtítulo
              </label>
              <input
                id="cover-sub"
                type="text"
                value={cover.subtitle}
                onChange={(e) => update('subtitle', e.target.value)}
                placeholder="Ej. Álgebra y fracciones"
                className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cover-inst" className="block text-xs font-medium text-[#52525B] mb-1.5">
                Institución / Facultad
              </label>
              <input
                id="cover-inst"
                type="text"
                value={cover.institution}
                onChange={(e) => update('institution', e.target.value)}
                placeholder="Ej. Facultad de Ciencias"
                className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="cover-author" className="block text-xs font-medium text-[#52525B] mb-1.5">
                Docente
              </label>
              <input
                id="cover-author"
                type="text"
                value={cover.author}
                onChange={(e) => update('author', e.target.value)}
                placeholder="Nombre del docente"
                className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="cover-dur" className="block text-xs font-medium text-[#52525B] mb-1.5">
                Duración
              </label>
              <input
                id="cover-dur"
                type="text"
                value={cover.duration}
                onChange={(e) => update('duration', e.target.value)}
                placeholder="60 min"
                className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="cover-score" className="block text-xs font-medium text-[#52525B] mb-1.5">
                Etiqueta de puntaje (opcional)
              </label>
              <input
                id="cover-score"
                type="text"
                value={cover.totalScoreLabel}
                onChange={(e) => update('totalScoreLabel', e.target.value)}
                placeholder={`Automático: ${totalPoints} ${totalPoints === 1 ? 'pt' : 'pts'}`}
                className="w-full min-w-0 h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
              />
            </div>

            <div className="min-w-0">
              <span className="block text-xs font-medium text-[#52525B] mb-1.5">
                Estilo de carátula
              </span>
              <div className="flex items-center gap-1 p-1 bg-[#F4F4F5] border border-[#E4E4E7]">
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
                    className={`flex-1 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      cover.style === styleId
                        ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Typography, size & alignment controls for cover texts */}
          <div className="pt-4 border-t border-[#E4E4E7] space-y-3">
            <div>
              <span className="block text-xs font-medium text-[#52525B]">
                Tipografía, tamaño y posición de los textos
              </span>
              <span className="text-xs text-[#71717A]">
                Selecciona un elemento de la carátula para personalizarlo
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#F4F4F5] border border-[#E4E4E7]">
              {TEXT_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTextKey(key)}
                  className={`py-1.5 px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTextKey === key
                      ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                      : 'text-[#52525B] hover:text-[#18181B]'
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
                <div className="bg-white border border-[#E4E4E7] p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`text-font-${activeTextKey}`}
                        className="block text-[11px] font-medium text-[#52525B] mb-1.5"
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
                        className="w-full h-9 bg-white border border-[#D4D4D8] px-2.5 text-sm text-[#18181B]"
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
                      <span className="block text-[11px] font-medium text-[#52525B] mb-1.5">
                        Posición y estilo
                      </span>
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 flex items-center gap-1 p-0.5 bg-[#F4F4F5] border border-[#E4E4E7] h-9">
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
                              className={`flex-1 h-full inline-flex items-center justify-center gap-1 text-xs font-medium transition-colors ${
                                current.align === alignId
                                  ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                                  : 'text-[#52525B] hover:text-[#18181B]'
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
                          className={`h-9 w-9 shrink-0 inline-flex items-center justify-center border transition-colors ${
                            current.bold
                              ? 'bg-[#1D3557] text-white border-[#1D3557]'
                              : 'bg-white text-[#52525B] border-[#D4D4D8] hover:text-[#18181B]'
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
                        className="font-medium text-[#52525B]"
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
                          className="w-16 h-7 bg-white border border-[#D4D4D8] px-1.5 text-xs font-mono tabular-nums text-right text-[#18181B]"
                        />
                        <span className="font-mono text-[#71717A]">pt</span>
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
                      className="w-full accent-[#1D3557]"
                    />
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Extra custom texts on the cover */}
          <div className="pt-4 border-t border-[#E4E4E7] space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="block text-xs font-medium text-[#52525B]">
                  Textos extra en la portada ({extraTexts.length})
                </span>
                <span className="text-xs text-[#71717A]">
                  Agrega notas, ciclo escolar, avisos o leyendas personalizadas
                </span>
              </div>
              <button
                type="button"
                onClick={addExtraText}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] whitespace-nowrap shrink-0"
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
                    className="bg-white border border-[#E4E4E7] p-3.5 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <label
                          htmlFor={`extra-text-${item.id}`}
                          className="block text-[11px] font-medium text-[#52525B] mb-1"
                        >
                          Texto extra {idx + 1}
                        </label>
                        <textarea
                          id={`extra-text-${item.id}`}
                          rows={2}
                          value={item.text}
                          onChange={(e) => updateExtraText(item.id, { text: e.target.value })}
                          placeholder="Ej. Ciclo escolar 2026-2 · Turno matutino"
                          className="w-full bg-white border border-[#D4D4D8] px-2.5 py-2 text-sm leading-snug"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeExtraText(item.id)}
                        aria-label={`Quitar texto extra ${idx + 1}`}
                        className="mt-5 p-1.5 text-[#71717A] hover:text-[#B91C1C] shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`extra-pos-${item.id}`}
                          className="block text-[11px] font-medium text-[#52525B] mb-1"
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
                          className="w-full h-9 bg-white border border-[#D4D4D8] px-2.5 text-xs text-[#18181B]"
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
                          className="block text-[11px] font-medium text-[#52525B] mb-1"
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
                          className="w-full h-9 bg-white border border-[#D4D4D8] px-2.5 text-xs text-[#18181B]"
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
                        <span className="block text-[11px] font-medium text-[#52525B] mb-1">
                          Alineación y estilo
                        </span>
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 flex items-center gap-1 p-0.5 bg-[#F4F4F5] border border-[#E4E4E7] h-9">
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
                                className={`flex-1 h-full inline-flex items-center justify-center gap-1 text-xs font-medium transition-colors ${
                                  item.style.align === alignId
                                    ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                                    : 'text-[#52525B] hover:text-[#18181B]'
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
                            className={`h-9 w-9 shrink-0 inline-flex items-center justify-center border transition-colors ${
                              item.style.bold
                                ? 'bg-[#1D3557] text-white border-[#1D3557]'
                                : 'bg-white text-[#52525B] border-[#D4D4D8] hover:text-[#18181B]'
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
                            className="font-medium text-[#52525B]"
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
                              className="w-16 h-7 bg-white border border-[#D4D4D8] px-1.5 text-xs font-mono tabular-nums text-right text-[#18181B]"
                            />
                            <span className="font-mono text-[#71717A]">pt</span>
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
                          className="w-full accent-[#1D3557]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Multiple Logos Section */}
          <div className="pt-4 border-t border-[#E4E4E7] space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="block text-xs font-medium text-[#52525B]">
                  Logotipos en la carátula ({cover.logos.length})
                </span>
                <span className="text-xs text-[#71717A]">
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
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] whitespace-nowrap shrink-0"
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
                    className="bg-white border border-[#E4E4E7] p-3 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-[#FAFAFA] border border-[#F0F0F2] flex items-center justify-center shrink-0 overflow-hidden p-1">
                          <img
                            src={logo.dataUrl}
                            alt={logo.name}
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                        <span className="text-xs font-medium text-[#18181B] truncate">
                          {logo.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLogo(logo.id)}
                        aria-label={`Quitar logotipo ${logo.name}`}
                        className="p-1.5 text-[#71717A] hover:text-[#B91C1C] shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div>
                        {(() => {
                          const wrappable = getWrappableSingleLogo(cover.logos);
                          const maxGroupMm = wrappable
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
                            <div className="flex items-center justify-between text-[11px] text-[#52525B] mb-1 gap-2">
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
                          className="w-full accent-[#1D3557]"
                        />
                      </div>

                      <div>
                        <span className="block text-[11px] text-[#52525B] mb-1">Posición</span>
                        <div className="flex items-center gap-1 p-0.5 bg-[#F4F4F5] border border-[#E4E4E7]">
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
                              className={`flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                logo.align === align
                                  ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                                  : 'text-[#52525B] hover:text-[#18181B]'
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
                ))}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="cover-instr" className="block text-xs font-medium text-[#52525B] mb-1.5">
              Instrucciones generales
            </label>
            <textarea
              id="cover-instr"
              rows={3}
              value={cover.instructions}
              onChange={(e) => update('instructions', e.target.value)}
              className="w-full bg-white border border-[#D4D4D8] p-3 text-sm leading-relaxed"
            />
          </div>

          <div>
            <label htmlFor="cover-as-instr" className="block text-xs font-medium text-[#52525B] mb-1.5">
              Instrucciones para la hoja de alveolos (página 2)
            </label>
            <textarea
              id="cover-as-instr"
              rows={2}
              value={cover.answerSheetInstructions}
              onChange={(e) => update('answerSheetInstructions', e.target.value)}
              className="w-full bg-white border border-[#D4D4D8] p-3 text-sm leading-relaxed"
            />
          </div>

          <div className="pt-2 border-t border-[#E4E4E7] space-y-3">
            <span className="block text-xs font-medium text-[#52525B]">
              Campos a llenar por el estudiante
            </span>
            <div className="flex flex-wrap gap-x-5 gap-y-2.5 text-sm text-[#18181B]">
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
                  />
                  <span>{field.label}</span>
                </label>
              ))}
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cover.showVersionCode}
                  onChange={(e) => update('showVersionCode', e.target.checked)}
                />
                <span>Código de versión</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Live printable cover sheet preview (full Letter proportion) */}
      <div className="lg:col-span-6 lg:sticky lg:top-8">
        <div className="text-xs text-[#71717A] mb-2.5 flex items-center justify-between">
          <span>Vista previa — Página 1</span>
          <span className="font-mono tabular-nums">Tamaño Carta</span>
        </div>
        <div
          className={`relative bg-white aspect-[8.5/11] w-full max-w-[460px] mx-auto paper-sheet overflow-hidden flex flex-col justify-between p-9 ${
            cover.style === 'academic'
              ? 'border border-[#18181B] ring-4 ring-inset ring-white outline outline-1 outline-[#18181B] -outline-offset-8'
              : 'border border-[#E4E4E7]'
          }`}
        >
          {cover.style === 'editorial' && (
            <div className="absolute left-0 top-0 bottom-0 w-3 bg-[#1D3557]" aria-hidden="true" />
          )}

          <div className={cover.style === 'editorial' ? 'pl-2' : ''}>
            {(() => {
              const wrappableLogo = getWrappableSingleLogo(cover.logos);
              return (
                <>
                  {!wrappableLogo && cover.logos.length > 0 && (
                    <CoverLogoRow
                      logos={cover.logos}
                      mmToPx={mmToPx}
                      innerWidthMm={171.9}
                      className="mb-2.5"
                    />
                  )}

                  {cover.showVersionCode && !wrappableLogo && (
                    <div className="flex justify-end mb-2">
                      <div className="border border-[#18181B] px-2.5 py-0.5 text-center shrink-0">
                        <div className="text-[7px] text-[#71717A] tracking-wider uppercase">
                          Versión
                        </div>
                        <div className="text-xs font-mono font-semibold text-[#18181B]">V-01</div>
                      </div>
                    </div>
                  )}

                  <div className="flow-root">
                    {wrappableLogo && (
                      <CoverFloatLogo
                        logo={wrappableLogo}
                        mmToPx={mmToPx}
                        innerWidthMm={171.9}
                      />
                    )}

                    {cover.showVersionCode && wrappableLogo && (
                      <div
                        className={`border border-[#18181B] px-2 py-0.5 text-center shrink-0 mb-1.5 ${
                          wrappableLogo.align === 'right'
                            ? 'float-left mr-3'
                            : 'float-right ml-3'
                        }`}
                      >
                        <div className="text-[6px] text-[#71717A] tracking-wider uppercase">
                          Versión
                        </div>
                        <div className="text-[11px] font-mono font-semibold text-[#18181B] leading-tight">
                          V-01
                        </div>
                      </div>
                    )}

                    {headerExtraTexts.map((item) => (
                      <p
                        key={item.id}
                        data-cover-extra="header"
                        style={{
                          fontSize: `${(item.style.sizePt * 0.76).toFixed(1)}px`,
                          fontFamily: fontFamilyCssFor(item.style.font),
                        }}
                        className={`${
                          item.style.bold ? 'font-bold' : 'font-normal'
                        } leading-snug text-[#3F3F46] whitespace-pre-wrap break-words mb-1.5 ${alignClassFor(
                          item.style.align
                        )}`}
                      >
                        {item.text}
                      </p>
                    ))}

                    <h3
                      data-cover-role="title"
                      style={{
                        fontSize: `${(typography.title.sizePt * 0.76).toFixed(1)}px`,
                        fontFamily: fontFamilyCssFor(typography.title.font),
                      }}
                      className={`${
                        typography.title.bold ? 'font-bold' : 'font-normal'
                      } leading-tight text-[#18181B] break-words ${alignClassFor(
                        typography.title.align
                      )}`}
                    >
                      {cover.title.trim() || 'Examen de matemáticas'}
                    </h3>
                    {cover.subtitle.trim() && (
                      <p
                        data-cover-role="subtitle"
                        style={{
                          fontSize: `${(typography.subtitle.sizePt * 0.76).toFixed(1)}px`,
                          fontFamily: fontFamilyCssFor(typography.subtitle.font),
                        }}
                        className={`mt-1 ${
                          typography.subtitle.bold ? 'font-bold' : 'font-normal'
                        } italic text-[#52525B] break-words ${alignClassFor(
                          typography.subtitle.align
                        )}`}
                      >
                        {cover.subtitle}
                      </p>
                    )}

                    {cover.institution.trim() && (
                      <p
                        data-cover-role="institution"
                        style={{
                          fontSize: `${(typography.institution.sizePt * 0.72).toFixed(1)}px`,
                          fontFamily: fontFamilyCssFor(typography.institution.font),
                        }}
                        className={`mt-1.5 ${
                          typography.institution.bold ? 'font-bold' : 'font-normal'
                        } tracking-[0.08em] text-[#52525B] uppercase break-words ${alignClassFor(
                          typography.institution.align
                        )}`}
                      >
                        {cover.institution}
                      </p>
                    )}

                    {afterInstExtraTexts.map((item) => (
                      <p
                        key={item.id}
                        data-cover-extra="after-institution"
                        style={{
                          fontSize: `${(item.style.sizePt * 0.76).toFixed(1)}px`,
                          fontFamily: fontFamilyCssFor(item.style.font),
                        }}
                        className={`mt-1.5 ${
                          item.style.bold ? 'font-bold' : 'font-normal'
                        } leading-snug text-[#3F3F46] whitespace-pre-wrap break-words ${alignClassFor(
                          item.style.align
                        )}`}
                      >
                        {item.text}
                      </p>
                    ))}
                  </div>
                </>
              );
            })()}

            <div className="mt-6 grid grid-cols-2 gap-y-3 gap-x-4 text-[11px]">
              {cover.author.trim() && (
                <div>
                  <div className="text-[9px] text-[#71717A]">Docente</div>
                  <div className="font-medium text-[#18181B] truncate">{cover.author}</div>
                </div>
              )}
              {cover.duration.trim() && (
                <div>
                  <div className="text-[9px] text-[#71717A]">Duración</div>
                  <div className="font-medium text-[#18181B]">{cover.duration}</div>
                </div>
              )}
              <div>
                <div className="text-[9px] text-[#71717A]">Puntaje total</div>
                <div className="font-medium text-[#18181B] tabular-nums">
                  {cover.totalScoreLabel.trim() ||
                    `${totalPoints} ${totalPoints === 1 ? 'pt' : 'pts'}`}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#71717A]">Reactivos</div>
                <div className="font-medium text-[#18181B] tabular-nums">{questionCount}</div>
              </div>
            </div>

            {activeFields.length > 0 && (
              <div className="mt-6 border border-[#E4E4E7] p-3.5 space-y-2.5">
                <div className="text-[8px] font-semibold tracking-wider text-[#52525B] uppercase">
                  Datos del estudiante
                </div>
                {activeFields.map((f) => (
                  <div key={f.id} className="flex items-end gap-2 text-[10px] text-[#52525B]">
                    <span className="whitespace-nowrap">{f.label}:</span>
                    <span className="flex-1 border-b border-[#A1A1AA]" />
                  </div>
                ))}
              </div>
            )}

            {cover.instructions.trim() && (
              <div className="mt-5">
                <div
                  className={`text-[8px] font-semibold tracking-wider text-[#18181B] uppercase ${alignClassFor(
                    typography.instructions.align
                  )}`}
                >
                  Instrucciones generales
                </div>
                <p
                  style={{
                    fontSize: `${(typography.instructions.sizePt * 0.85).toFixed(1)}px`,
                    fontFamily: fontFamilyCssFor(typography.instructions.font),
                  }}
                  className={`mt-1.5 ${
                    typography.instructions.bold ? 'font-bold' : 'font-normal'
                  } leading-relaxed text-[#3F3F46] break-words ${alignClassFor(
                    typography.instructions.align
                  )}`}
                >
                  {cover.instructions}
                </p>
              </div>
            )}
          </div>

          <div className={`pt-4 space-y-2 ${cover.style === 'editorial' ? 'pl-2' : ''}`}>
            {footerExtraTexts.length > 0 && (
              <div className="space-y-1">
                {footerExtraTexts.map((item) => (
                  <p
                    key={item.id}
                    data-cover-extra="footer"
                    style={{
                      fontSize: `${(item.style.sizePt * 0.76).toFixed(1)}px`,
                      fontFamily: fontFamilyCssFor(item.style.font),
                    }}
                    className={`${
                      item.style.bold ? 'font-bold' : 'font-normal'
                    } leading-snug text-[#3F3F46] whitespace-pre-wrap break-words ${alignClassFor(
                      item.style.align
                    )}`}
                  >
                    {item.text}
                  </p>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 text-[8px] text-[#A1A1AA]">
              <span>La hoja de respuestas (alveolos) está en la página 2.</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                ID: {previewCode} · Atenea
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
