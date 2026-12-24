import { useState } from 'react';
import { Delete, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { MathNode, RelationOp, SlotConfig, SlotPath, SlotRelation } from '../types/exam';
import {
  collectSlots,
  createDerivativeNode,
  createFactorialNode,
  createFractionNode,
  createIntegralNode,
  createLimitNode,
  createLogNode,
  createMatrix2Node,
  createParensNode,
  createPowerNode,
  createSlotNode,
  createSqrtNode,
  createSubscriptNode,
  createSumNode,
  createSystemNode,
  createTrigNode,
  insertNodesAtPath,
  makeNodeId,
  nextSlotLabel,
  removeLastNodeAtPath,
  removeNodeById,
  renameSlotLabel,
  replaceSlotWithNode,
  updateIntegralNode,
  updateSlotConfig,
} from '../lib/mathAst';
import { MathView } from './MathView';

interface MathComposerProps {
  expression: MathNode[];
  onChange: (next: MathNode[]) => void;
}

type PaletteTab = 'basic' | 'alphabets' | 'structures' | 'calculus' | 'symbols';

const BASIC_OPS = ['+', '−', '×', '÷', '=', '≠', '<', '>', '≤', '≥', '±'];
const LATIN_VARS = ['x', 'y', 'z', 'a', 'b', 'c', 'k', 'm', 'n', 't', 'u', 'v', 'w'];
const GREEK_VARS = [
  'α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ',
  'ν', 'ξ', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω',
  'Γ', 'Δ', 'Θ', 'Λ', 'Ξ', 'Π', 'Σ', 'Φ', 'Ψ', 'Ω',
];
const OTHER_ALPHABET_VARS = [
  { sym: 'א', title: 'Alef (hebreo)' },
  { sym: 'ב', title: 'Bet (hebreo)' },
  { sym: 'ג', title: 'Gimel (hebreo)' },
  { sym: 'ד', title: 'Dalet (hebreo)' },
  { sym: 'Ж', title: 'Zhe (cirílico)' },
  { sym: 'Д', title: 'De (cirílico)' },
  { sym: 'Ф', title: 'Ef (cirílico)' },
  { sym: 'Я', title: 'Ya (cirílico)' },
  { sym: 'Б', title: 'Be (cirílico)' },
  { sym: 'Ш', title: 'Sha (cirílico)' },
  { sym: 'ð', title: 'Eth (nórdico)' },
  { sym: 'þ', title: 'Thorn (nórdico)' },
  { sym: 'ħ', title: 'h barra' },
  { sym: 'ℓ', title: 'Ele caligráfica' },
  { sym: '℘', title: 'Weierstrass' },
  { sym: 'ℕ', title: 'Naturales' },
  { sym: 'ℤ', title: 'Enteros' },
  { sym: 'ℚ', title: 'Racionales' },
  { sym: 'ℝ', title: 'Reales' },
  { sym: 'ℂ', title: 'Complejos' },
  { sym: '¶', title: 'Calderón / Párrafo (¶)' },
  { sym: 'T\u0303', title: 'T con virgulilla superior (T~)' },
  { sym: 'Ŧ', title: 'T con raya en la mitad superior (T-)' },
  { sym: 'T\u0305', title: 'T con raya larga superior (T_)' },
];
const EXTRA_SYMBOLS = ['≈', '→', '⇒', '⇔', 'π', 'e', '∞', '°', '%', '∈', '∉', '∪', '∩', '∅', '∀', '∃', ',', ';'];
const REL_OPS: RelationOp[] = ['<', '>', '≤', '≥', '≠'];

export function MathComposer({ expression, onChange }: MathComposerProps) {
  const [activePath, setActivePath] = useState<SlotPath | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [paletteTab, setPaletteTab] = useState<PaletteTab>('basic');
  const [fixedNumInput, setFixedNumInput] = useState('');
  const [slotModeTab, setSlotModeTab] = useState<'range' | 'list' | 'fixed'>('range');
  const [replaceFixedInput, setReplaceFixedInput] = useState('');
  const [replaceFixedError, setReplaceFixedError] = useState<string | null>(null);
  const [listInput, setListInput] = useState('');
  const [listWarning, setListWarning] = useState<string | null>(null);

  const allSlots = collectSlots(expression);
  const selectedSlot = allSlots.find((s) => s.id === selectedSlotId) ?? allSlots[0] ?? null;
  const findEnclosingIntegral = (
    nodes: MathNode[],
    targetNodeId: string,
    enclosing: Extract<MathNode, { type: 'integral' }> | null = null
  ): Extract<MathNode, { type: 'integral' }> | null => {
    for (const n of nodes) {
      const nextEnc = n.type === 'integral' ? n : enclosing;
      if (n.id === targetNodeId) return nextEnc;
      const childrenLists: MathNode[][] = [];
      if (n.type === 'fraction') childrenLists.push(n.num, n.den);
      else if (n.type === 'power') childrenLists.push(n.base, n.exp);
      else if (n.type === 'subscript') childrenLists.push(n.base, n.sub);
      else if (n.type === 'sqrt') {
        if (n.index) childrenLists.push(n.index);
        childrenLists.push(n.radicand);
      } else if (n.type === 'parens' || n.type === 'factorial') childrenLists.push(n.content);
      else if (n.type === 'integral') childrenLists.push(n.lower, n.upper, n.integrand);
      else if (n.type === 'derivative') childrenLists.push(n.expr);
      else if (n.type === 'sum' || n.type === 'product') childrenLists.push(n.lower, n.upper, n.term);
      else if (n.type === 'limit') childrenLists.push(n.approach, n.expr);
      else if (n.type === 'log') {
        if (n.base) childrenLists.push(n.base);
        childrenLists.push(n.arg);
      } else if (n.type === 'trig') childrenLists.push(n.arg);
      else if (n.type === 'matrix2') childrenLists.push(n.a, n.b, n.c, n.d);
      else if (n.type === 'system') {
        childrenLists.push(n.eq1, n.eq2);
        if (n.eq3) childrenLists.push(n.eq3);
      }
      for (const list of childrenLists) {
        const found = findEnclosingIntegral(list, targetNodeId, nextEnc);
        if (found) return found;
      }
    }
    return null;
  };
  const activeIntegral = activePath ? findEnclosingIntegral(expression, activePath.nodeId) : null;

  const selectSlot = (slotId: string) => {
    setSelectedSlotId(slotId);
    const slot = allSlots.find((s) => s.id === slotId);
    if (slot) {
      if (slot.config.allowedValues && slot.config.allowedValues.length > 0) {
        setListInput(slot.config.allowedValues.join(', '));
        setSlotModeTab('list');
      } else {
        setListInput('');
        if (slotModeTab === 'list') setSlotModeTab('range');
      }
    }
    setReplaceFixedError(null);
    setListWarning(null);
  };

  const insert = (nodes: MathNode[]) => {
    const next = insertNodesAtPath(expression, activePath, nodes);
    onChange(next);
  };

  const handleAddSlot = () => {
    const label = nextSlotLabel(expression);
    const slot = createSlotNode(label, { min: 2, max: 9, allowZero: false });
    insert([slot]);
    setSelectedSlotId(slot.id);
  };

  const handleInsertFixedNumber = () => {
    const cleaned = fixedNumInput.trim();
    if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return;
    insert([{ id: makeNodeId('num'), type: 'number', value: cleaned }]);
    setFixedNumInput('');
  };

  const handleInsertProperFraction = (proper: boolean) => {
    const numLabel = nextSlotLabel(expression);
    const numSlot = createSlotNode(numLabel, { min: 2, max: 11, allowZero: false });
    const denLabel = nextSlotLabel([...expression, numSlot]);
    const denSlot = createSlotNode(denLabel, { min: 3, max: 12, allowZero: false });
    if (numSlot.type === 'slot') {
      numSlot.config.relations.push({
        op: proper ? '<' : '>',
        targetType: 'slot',
        targetSlotId: denSlot.id,
      });
    }
    const frac: MathNode = {
      id: makeNodeId('frac'),
      type: 'fraction',
      num: [numSlot],
      den: [denSlot],
    };
    insert([frac]);
    setSelectedSlotId(numSlot.id);
  };

  const handleUpdateSlot = (slotId: string, updater: (prev: SlotConfig) => SlotConfig) => {
    onChange(updateSlotConfig(expression, slotId, updater));
  };

  const handleAddRelation = (slotId: string) => {
    const other = allSlots.find((s) => s.id !== slotId);
    const rel: SlotRelation = other
      ? { op: '<', targetType: 'slot', targetSlotId: other.id }
      : { op: '>', targetType: 'number', targetValue: 1 };
    handleUpdateSlot(slotId, (prev) => ({
      ...prev,
      relations: [...prev.relations, rel],
    }));
  };

  const handleDeleteSlotNode = (slotId: string) => {
    onChange(removeNodeById(expression, slotId));
    if (selectedSlotId === slotId) setSelectedSlotId(null);
  };

  const handleApplyAllowedList = (slotId: string, raw: string) => {
    const tokens = raw
      .split(/[,;\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const parsed: number[] = [];
    let skippedOne = false;
    let hadInvalid = false;
    for (const tok of tokens) {
      if (!/^-?\d+(\.\d+)?$/.test(tok)) {
        hadInvalid = true;
        continue;
      }
      const num = Number(tok);
      if (num === 1) {
        skippedOne = true;
        continue;
      }
      if (!parsed.includes(num)) parsed.push(num);
    }
    if (parsed.length === 0) {
      setListWarning(
        skippedOne
          ? 'Los valores aleatorios nunca pueden ser 1. Usa la pestaña «Fijo» si necesitas exactamente 1.'
          : 'Escribe al menos un número válido (ej. 2, 4, 6, 8).'
      );
      return;
    }
    setListWarning(
      skippedOne
        ? 'Se omitió el 1 (ningún valor aleatorio puede ser 1).'
        : hadInvalid
          ? 'Se ignoraron elementos no numéricos.'
          : null
    );
    handleUpdateSlot(slotId, (prev) => ({
      ...prev,
      allowedValues: parsed,
    }));
  };

  const handleReplaceSlotWithFixedNumber = (slotId: string) => {
    const cleaned = replaceFixedInput.trim().replace(',', '.');
    if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) {
      setReplaceFixedError('Escribe un número válido (ej. 0, 1, -3 o 2.5).');
      return;
    }
    const next = replaceSlotWithNode(expression, slotId, {
      id: makeNodeId('num'),
      type: 'number',
      value: cleaned,
    });
    onChange(next);
    setReplaceFixedInput('');
    setReplaceFixedError(null);
    setSlotModeTab('range');
    setSelectedSlotId(null);
  };

  const handleReplaceSlotWithSymbol = (slotId: string, symbol: string) => {
    const next = replaceSlotWithNode(expression, slotId, {
      id: makeNodeId('var'),
      type: 'var',
      symbol,
    });
    onChange(next);
    setReplaceFixedError(null);
    setSlotModeTab('range');
    setSelectedSlotId(null);
  };

  const handleApplyRangePreset = (
    slotId: string,
    preset: Partial<SlotConfig>
  ) => {
    handleUpdateSlot(slotId, (prev) => ({
      ...prev,
      allowedValues: undefined,
      ...preset,
    }));
    setListInput('');
    setListWarning(null);
  };

  const handleBackspace = () => {
    onChange(removeLastNodeAtPath(expression, activePath));
  };

  const containerLabels: Record<string, string> = {
    num: 'Numerador',
    den: 'Denominador',
    base: 'Base',
    exp: 'Exponente',
    sub: 'Subíndice',
    index: 'Índice',
    radicand: 'Radicando',
    content: 'Interior',
    lower: 'Límite inferior',
    upper: 'Límite superior',
    integrand: 'Integrando',
    expr: 'Expresión',
    term: 'Término',
    approach: 'Tendencia',
    arg: 'Argumento',
    a: 'Fila 1, Col. 1',
    b: 'Fila 1, Col. 2',
    c: 'Fila 2, Col. 1',
    d: 'Fila 2, Col. 2',
    eq1: 'Ecuación 1',
    eq2: 'Ecuación 2',
    eq3: 'Ecuación 3',
  };
  const activeLabel = activePath
    ? `Editando ${containerLabels[activePath.containerKey] ?? activePath.containerKey}`
    : 'Editando expresión principal';

  return (
    <div className="space-y-4">
      {/* Live interactive formula canvas */}
      <div className="app-panel overflow-hidden">
        <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="text-xs text-[#71717A] dark:text-zinc-400 flex items-center gap-2 min-w-0">
            <span className="truncate">{activeLabel}</span>
            {activePath && (
              <button
                type="button"
                onClick={() => setActivePath(null)}
                className="text-[#1D3557] dark:text-zinc-200 font-medium hover:underline whitespace-nowrap shrink-0"
              >
                Volver a raíz
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleBackspace}
              disabled={expression.length === 0}
              aria-label="Borrar último elemento"
              className="p-1.5 text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white disabled:opacity-35 transition-colors"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onChange([]);
                setActivePath(null);
                setSelectedSlotId(null);
              }}
              disabled={expression.length === 0}
              aria-label="Limpiar estructura"
              className="p-1.5 text-[#52525B] dark:text-zinc-300 hover:text-[#B91C1C] dark:hover:text-red-400 disabled:opacity-35 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className="min-h-[92px] bg-white dark:bg-[#0C0C0F] px-5 py-6 flex items-center justify-start overflow-x-auto cursor-text"
          onClick={() => setActivePath(null)}
        >
          <MathView
            nodes={expression}
            interactive
            activePath={activePath}
            selectedSlotId={selectedSlot?.id ?? null}
            onSelectPath={setActivePath}
            onSelectSlot={selectSlot}
            size="lg"
          />
        </div>

        {activeIntegral && (
          <div className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-[#121216] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#52525B] dark:text-zinc-300 font-medium">Ajustes de la integral</span>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-md bg-white dark:bg-[#18181D] border border-zinc-200 dark:border-zinc-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    onChange(updateIntegralNode(expression, activeIntegral.id, { definite: false }));
                    if (
                      activePath?.nodeId === activeIntegral.id &&
                      (activePath.containerKey === 'lower' || activePath.containerKey === 'upper')
                    ) {
                      setActivePath({ nodeId: activeIntegral.id, containerKey: 'integrand' });
                    }
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    !activeIntegral.definite
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  Indefinida
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange(updateIntegralNode(expression, activeIntegral.id, { definite: true }))
                  }
                  className={`px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    activeIntegral.definite
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  Definida
                </button>
              </div>
              <div className="inline-flex items-center gap-1">
                <span className="text-[11px] text-[#71717A] dark:text-zinc-400">Diferencial:</span>
                {(['x', 'y', 't'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() =>
                      onChange(updateIntegralNode(expression, activeIntegral.id, { variable: v }))
                    }
                    className={`w-8 h-6 rounded-md border math-serif italic text-xs transition-colors ${
                      activeIntegral.variable === v
                        ? 'bg-[#1D3557] dark:bg-[#27272A] text-white border-[#1D3557] dark:border-zinc-500'
                        : 'bg-white dark:bg-[#18181D] border-zinc-200 dark:border-zinc-700 text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500'
                    }`}
                  >
                    d{v}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Categorized palette */}
      <div className="app-panel overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 px-3 pt-2 overflow-x-auto">
          <div className="flex items-center gap-4">
            {(
              [
                ['basic', 'Básico'],
                ['alphabets', 'Incógnitas y alfabetos'],
                ['structures', 'Fracciones y álgebra'],
                ['calculus', 'Cálculo y funciones'],
                ['symbols', 'Símbolos'],
              ] as Array<[PaletteTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPaletteTab(id)}
                className={`pb-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  paletteTab === id
                    ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white'
                    : 'border-transparent text-[#71717A] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 space-y-3">
          {/* Always-visible quick row: random slot + fixed number */}
          <div className="flex flex-wrap items-center gap-2 pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={handleAddSlot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF6FF] dark:bg-[#27272A] border border-[#93C5FD] dark:border-zinc-600 text-[#1E40AF] dark:text-white text-xs font-medium hover:border-[#1E40AF] dark:hover:border-zinc-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Valor aleatorio</span>
            </button>

            <button
              type="button"
              onClick={() => handleInsertProperFraction(true)}
              className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0"
            >
              Fracción propia (A &lt; B)
            </button>
            <button
              type="button"
              onClick={() => handleInsertProperFraction(false)}
              className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0"
            >
              Fracción impropia (A &gt; B)
            </button>

            <div className="flex items-center gap-1 ml-auto">
              <input
                type="text"
                inputMode="decimal"
                value={fixedNumInput}
                onChange={(e) => setFixedNumInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleInsertFixedNumber();
                  }
                }}
                placeholder="Constante"
                aria-label="Insertar número fijo"
                className="w-24 h-8 app-input px-2 text-xs font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={handleInsertFixedNumber}
                className="h-8 px-2.5 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0"
              >
                Fijar
              </button>
            </div>
          </div>

          {paletteTab === 'basic' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {BASIC_OPS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => insert([{ id: makeNodeId('op'), type: 'op', symbol: sym }])}
                    className="min-w-[34px] h-8 px-2 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors"
                  >
                    {sym}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#71717A] dark:text-zinc-400 mr-1">Incógnitas fijas:</span>
                {LATIN_VARS.slice(0, 8).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insert([{ id: makeNodeId('var'), type: 'var', symbol: v }])}
                    className="min-w-[34px] h-8 px-2 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif italic text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors"
                  >
                    {v}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPaletteTab('alphabets')}
                  className="h-8 px-2.5 text-[11px] font-medium text-[#1D3557] dark:text-zinc-200 hover:underline whitespace-nowrap"
                >
                  Más alfabetos (α, β, א, Ж…)
                </button>
              </div>
            </div>
          )}

          {paletteTab === 'alphabets' && (
            <div className="space-y-3">
              <div>
                <div className="text-[11px] text-[#71717A] dark:text-zinc-400 mb-1.5">
                  Alfabeto latino (incógnitas fijas, nunca aleatorias)
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {LATIN_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insert([{ id: makeNodeId('var'), type: 'var', symbol: v }])}
                      className="min-w-[34px] h-8 px-2 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif italic text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#71717A] dark:text-zinc-400 mb-1.5">
                  Alfabeto griego
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {GREEK_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insert([{ id: makeNodeId('var'), type: 'var', symbol: v }])}
                      className="min-w-[34px] h-8 px-2 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif italic text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#71717A] dark:text-zinc-400 mb-1.5">
                  Hebreo, cirílico, nórdico y símbolos matemáticos
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {OTHER_ALPHABET_VARS.map(({ sym, title }) => (
                    <button
                      key={sym}
                      type="button"
                      title={title}
                      aria-label={`${sym} — ${title}`}
                      onClick={() => insert([{ id: makeNodeId('var'), type: 'var', symbol: sym }])}
                      className="min-w-[34px] h-8 px-2 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {paletteTab === 'structures' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => insert([createFractionNode(expression)])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
              >
                Fracción a/b
              </button>
              <button
                type="button"
                onClick={() => insert([createPowerNode()])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
              >
                Potencia xⁿ
              </button>
              <button
                type="button"
                onClick={() => insert([createSubscriptNode()])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
              >
                Subíndice xₙ
              </button>
              <button
                type="button"
                onClick={() => insert([createSqrtNode(false)])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
              >
                Raíz √□
              </button>
              <button
                type="button"
                onClick={() => insert([createSqrtNode(true)])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 transition-colors whitespace-nowrap"
              >
                Raíz ⁿ√□
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('()')])}
                className="h-8 px-2.5 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                ( )
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('[]')])}
                className="h-8 px-2.5 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                [ ]
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('{}')])}
                className="h-8 px-2.5 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                {'{ }'}
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('||')])}
                className="h-8 px-2.5 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                | |
              </button>
              <button
                type="button"
                onClick={() => insert([createFactorialNode()])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                Factorial !
              </button>
              <button
                type="button"
                onClick={() => insert([createMatrix2Node()])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                Matriz 2×2
              </button>
              <button
                type="button"
                onClick={() => insert([createSystemNode(2, expression, true)])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                Sistema 2×2
              </button>
              <button
                type="button"
                onClick={() => insert([createSystemNode(3, expression, true)])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                Sistema 3×3
              </button>
            </div>
          )}

          {paletteTab === 'calculus' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => insert([createIntegralNode(false, expression)])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                ∫ Indefinida
              </button>
              <button
                type="button"
                onClick={() => insert([createIntegralNode(true, expression)])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                ∫ Definida
              </button>
              <button
                type="button"
                onClick={() => insert([createDerivativeNode('first')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                d/dx Derivada
              </button>
              <button
                type="button"
                onClick={() => insert([createDerivativeNode('second')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                d²/dx²
              </button>
              <button
                type="button"
                onClick={() => insert([createDerivativeNode('partial')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                ∂/∂x
              </button>
              <button
                type="button"
                onClick={() => insert([createSumNode('sum')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                ∑ Sumatoria
              </button>
              <button
                type="button"
                onClick={() => insert([createSumNode('product')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                ∏ Productoria
              </button>
              <button
                type="button"
                onClick={() => insert([createLimitNode()])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 whitespace-nowrap"
              >
                lim
              </button>
              <button
                type="button"
                onClick={() => insert([createLogNode('log')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                log
              </button>
              <button
                type="button"
                onClick={() => insert([createLogNode('ln')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                ln
              </button>
              <button
                type="button"
                onClick={() => insert([createTrigNode('sin')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                sen
              </button>
              <button
                type="button"
                onClick={() => insert([createTrigNode('cos')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                cos
              </button>
              <button
                type="button"
                onClick={() => insert([createTrigNode('tan')])}
                className="h-8 px-3 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-xs text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
              >
                tan
              </button>
            </div>
          )}

          {paletteTab === 'symbols' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {EXTRA_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => insert([{ id: makeNodeId('op'), type: 'op', symbol: sym }])}
                  className="min-w-[34px] h-8 px-2 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                >
                  {sym}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Parametric variable rule inspector */}
      {allSlots.length > 0 && (
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-xs font-medium text-[#52525B] dark:text-zinc-300">Reglas de valores aleatorios:</span>
            {allSlots.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => selectSlot(slot.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
                  selectedSlot?.id === slot.id
                    ? 'bg-[#1E40AF] dark:bg-[#3F3F46] text-white border-[#1E40AF] dark:border-zinc-400'
                    : 'bg-[#EFF6FF] dark:bg-[#18181D] text-[#1E40AF] dark:text-zinc-200 border-[#BFDBFE] dark:border-zinc-600 hover:border-[#1E40AF] dark:hover:border-zinc-400'
                }`}
              >
                {slot.label}
                {slot.config.allowedValues && slot.config.allowedValues.length > 0 && (
                  <span className="ml-1 opacity-80">[{slot.config.allowedValues.length}]</span>
                )}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#71717A] dark:text-zinc-400 mb-3">
            Haz clic en cualquier variable para cambiar su rango, usar otra lista aleatoria o reemplazarla por un valor fijo.
          </p>

          {selectedSlot && (
            <div className="app-panel p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 text-sm font-medium text-[#18181B] dark:text-white">
                    <span>Variable</span>
                    <input
                      type="text"
                      value={selectedSlot.label}
                      maxLength={6}
                      onChange={(e) => onChange(renameSlotLabel(expression, selectedSlot.id, e.target.value))}
                      aria-label="Etiqueta de la variable aleatoria"
                      className="w-14 h-7 px-2 rounded-md border border-[#93C5FD] dark:border-zinc-600 bg-[#EFF6FF] dark:bg-[#18181D] font-mono text-xs font-semibold text-[#1E40AF] dark:text-white text-center"
                    />
                  </label>
                  <span className="text-xs font-normal text-[#71717A] dark:text-zinc-400">
                    {selectedSlot.config.allowedValues && selectedSlot.config.allowedValues.length > 0
                      ? `Lista: {${selectedSlot.config.allowedValues.join(', ')}}`
                      : `Intervalo ${selectedSlot.config.min} ~ ${selectedSlot.config.max} (nunca incluye 1)`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSlotNode(selectedSlot.id)}
                  className="inline-flex items-center gap-1 text-xs text-[#71717A] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Quitar</span>
                </button>
              </div>

              {/* Mode switch: range / discrete list / replace with fixed */}
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-800 w-fit">
                <button
                  type="button"
                  onClick={() => {
                    setSlotModeTab('range');
                    if (selectedSlot.config.allowedValues?.length) {
                      handleUpdateSlot(selectedSlot.id, (prev) => ({
                        ...prev,
                        allowedValues: undefined,
                      }));
                    }
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    slotModeTab === 'range'
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  Rango aleatorio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSlotModeTab('list');
                    if (!listInput && selectedSlot.config.allowedValues?.length) {
                      setListInput(selectedSlot.config.allowedValues.join(', '));
                    }
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    slotModeTab === 'list'
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  Lista aleatoria
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSlotModeTab('fixed');
                    setReplaceFixedError(null);
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    slotModeTab === 'fixed'
                      ? 'bg-[#1D3557] dark:bg-[#27272A] text-white'
                      : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  Reemplazar por fijo
                </button>
              </div>

              {slotModeTab === 'range' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#71717A] dark:text-zinc-400 mb-1">Mínimo</label>
                      <input
                        type="number"
                        value={selectedSlot.config.min}
                        onChange={(e) =>
                          handleUpdateSlot(selectedSlot.id, (prev) => ({
                            ...prev,
                            allowedValues: undefined,
                            min: Number(e.target.value),
                          }))
                        }
                        className="w-full h-9 app-input px-2.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#71717A] dark:text-zinc-400 mb-1">Máximo</label>
                      <input
                        type="number"
                        value={selectedSlot.config.max}
                        onChange={(e) =>
                          handleUpdateSlot(selectedSlot.id, (prev) => ({
                            ...prev,
                            allowedValues: undefined,
                            max: Number(e.target.value),
                          }))
                        }
                        className="w-full h-9 app-input px-2.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#71717A] dark:text-zinc-400 mb-1">Paridad</label>
                      <select
                        value={selectedSlot.config.parity}
                        onChange={(e) =>
                          handleUpdateSlot(selectedSlot.id, (prev) => ({
                            ...prev,
                            allowedValues: undefined,
                            parity: e.target.value as SlotConfig['parity'],
                          }))
                        }
                        className="w-full h-9 app-input px-2 text-xs"
                      >
                        <option value="any">Cualquiera</option>
                        <option value="even">Solo pares</option>
                        <option value="odd">Solo impares</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-end gap-1.5 text-xs text-[#52525B] dark:text-zinc-300 pb-0.5">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedSlot.config.allowNegative}
                          onChange={(e) =>
                            handleUpdateSlot(selectedSlot.id, (prev) => ({
                              ...prev,
                              allowedValues: undefined,
                              allowNegative: e.target.checked,
                            }))
                          }
                          className="accent-[#1D3557] dark:accent-zinc-300"
                        />
                        <span>Permitir negativos</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedSlot.config.allowZero}
                          onChange={(e) =>
                            handleUpdateSlot(selectedSlot.id, (prev) => ({
                              ...prev,
                              allowedValues: undefined,
                              allowZero: e.target.checked,
                            }))
                          }
                          className="accent-[#1D3557] dark:accent-zinc-300"
                        />
                        <span>Incluir 0</span>
                      </label>
                    </div>
                  </div>

                  {/* Quick presets to replace with another random range */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-[#71717A] dark:text-zinc-400 mr-1">Cambiar por otro rango:</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyRangePreset(selectedSlot.id, {
                          min: 2,
                          max: 9,
                          allowNegative: false,
                          allowZero: false,
                          parity: 'any',
                        })
                      }
                      className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                    >
                      2–9
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyRangePreset(selectedSlot.id, {
                          min: 10,
                          max: 25,
                          allowNegative: false,
                          allowZero: false,
                          parity: 'any',
                        })
                      }
                      className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                    >
                      10–25
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyRangePreset(selectedSlot.id, {
                          min: -9,
                          max: -2,
                          allowNegative: true,
                          allowZero: false,
                          parity: 'any',
                        })
                      }
                      className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                    >
                      −9 a −2
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyRangePreset(selectedSlot.id, {
                          min: 2,
                          max: 16,
                          allowNegative: false,
                          allowZero: false,
                          parity: 'even',
                        })
                      }
                      className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                    >
                      Pares 2–16
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyRangePreset(selectedSlot.id, {
                          min: 3,
                          max: 15,
                          allowNegative: false,
                          allowZero: false,
                          parity: 'odd',
                        })
                      }
                      className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                    >
                      Impares 3–15
                    </button>
                    {allSlots.length > 1 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const src = allSlots.find((s) => s.id === e.target.value);
                          if (!src) return;
                          handleUpdateSlot(selectedSlot.id, (prev) => ({
                            ...prev,
                            min: src.config.min,
                            max: src.config.max,
                            allowNegative: src.config.allowNegative,
                            allowZero: src.config.allowZero,
                            parity: src.config.parity,
                            allowedValues: src.config.allowedValues
                              ? [...src.config.allowedValues]
                              : undefined,
                          }));
                        }}
                        aria-label="Copiar configuración de otra variable"
                        className="h-6 px-2 text-[11px] app-input ml-1"
                      >
                        <option value="">Copiar de…</option>
                        {allSlots
                          .filter((s) => s.id !== selectedSlot.id)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              Variable {s.label}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              {slotModeTab === 'list' && (
                <div className="space-y-2.5 app-card p-3">
                  <label className="block text-xs text-[#52525B] dark:text-zinc-300">
                    Elige aleatoriamente solo entre estos números (separados por comas):
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={listInput}
                      onChange={(e) => setListInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyAllowedList(selectedSlot.id, listInput);
                        }
                      }}
                      placeholder="Ej. 2, 4, 6, 8, 12"
                      aria-label="Lista de valores aleatorios permitidos"
                      className="flex-1 min-w-[180px] h-9 app-input px-3 text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyAllowedList(selectedSlot.id, listInput)}
                      className="h-9 px-3 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white text-xs font-medium hover:bg-[#142640] dark:hover:bg-[#323238] whitespace-nowrap"
                    >
                      Aplicar lista
                    </button>
                  </div>
                  {listWarning && <p className="text-[11px] text-[#B45309] dark:text-amber-300">{listWarning}</p>}
                  <p className="text-[11px] text-[#71717A] dark:text-zinc-400">
                    El número 1 se omite automáticamente en variables aleatorias. Para usar 1 fijo, cambia a la pestaña «Reemplazar por fijo».
                  </p>
                </div>
              )}

              {slotModeTab === 'fixed' && (
                <div className="space-y-3 app-card p-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs text-[#52525B] dark:text-zinc-300">
                      Sustituir <span className="font-mono font-semibold text-[#1E40AF] dark:text-white">{selectedSlot.label}</span> por un número fijo en todas las versiones:
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={replaceFixedInput}
                        onChange={(e) => {
                          setReplaceFixedInput(e.target.value);
                          setReplaceFixedError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleReplaceSlotWithFixedNumber(selectedSlot.id);
                          }
                        }}
                        placeholder="Ej. 0, 1, -3 o 2.5"
                        aria-label="Valor fijo de reemplazo"
                        className="w-40 h-9 app-input px-3 text-sm font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => handleReplaceSlotWithFixedNumber(selectedSlot.id)}
                        className="h-9 px-3.5 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-600 text-white text-xs font-medium hover:bg-[#142640] dark:hover:bg-[#323238] whitespace-nowrap"
                      >
                        Reemplazar por fijo
                      </button>
                    </div>
                    {replaceFixedError && (
                      <p className="text-[11px] text-[#B91C1C] dark:text-red-400">{replaceFixedError}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <span className="text-[11px] text-[#71717A] dark:text-zinc-400 mr-1">O por símbolo fijo:</span>
                    {['x', 'y', 'z', 'π', 'e', '∞'].map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => handleReplaceSlotWithSymbol(selectedSlot.id, sym)}
                        className="min-w-[32px] h-7 px-2 rounded-md bg-white dark:bg-[#121216] border border-zinc-200 dark:border-zinc-700 math-serif italic text-sm text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#71717A] dark:text-zinc-400">
                    Si otra variable dependía de {selectedSlot.label}, su regla se ajustará automáticamente al nuevo número fijo.
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#52525B] dark:text-zinc-300">
                    Restricciones (comparar con otra variable o con un número como 1)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAddRelation(selectedSlot.id)}
                    className="text-xs font-medium text-[#1D3557] dark:text-zinc-200 hover:underline whitespace-nowrap"
                  >
                    + Agregar regla
                  </button>
                </div>

                {selectedSlot.config.relations.map((rel, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-medium text-[#1E40AF] dark:text-white">{selectedSlot.label}</span>
                    <select
                      value={rel.op}
                      onChange={(e) =>
                        handleUpdateSlot(selectedSlot.id, (prev) => ({
                          ...prev,
                          relations: prev.relations.map((r, ri) =>
                            ri === idx ? { ...r, op: e.target.value as RelationOp } : r
                          ),
                        }))
                      }
                      aria-label="Operador de comparación"
                      className="h-8 app-input px-2 font-mono"
                    >
                      {REL_OPS.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                    <select
                      value={rel.targetType}
                      onChange={(e) => {
                        const targetType = e.target.value as 'slot' | 'number';
                        const fallbackSlot = allSlots.find((s) => s.id !== selectedSlot.id)?.id;
                        handleUpdateSlot(selectedSlot.id, (prev) => ({
                          ...prev,
                          relations: prev.relations.map((r, ri) =>
                            ri === idx
                              ? targetType === 'slot'
                                ? { ...r, targetType: 'slot', targetSlotId: fallbackSlot }
                                : { ...r, targetType: 'number', targetValue: 1 }
                              : r
                          ),
                        }));
                      }}
                      aria-label="Tipo de comparación"
                      className="h-8 app-input px-2"
                    >
                      <option value="number">Número</option>
                      <option value="slot" disabled={allSlots.length < 2}>
                        Variable
                      </option>
                    </select>

                    {rel.targetType === 'number' ? (
                      <input
                        type="number"
                        value={rel.targetValue ?? 1}
                        onChange={(e) =>
                          handleUpdateSlot(selectedSlot.id, (prev) => ({
                            ...prev,
                            relations: prev.relations.map((r, ri) =>
                              ri === idx ? { ...r, targetValue: Number(e.target.value) } : r
                            ),
                          }))
                        }
                        aria-label="Valor numérico de comparación"
                        className="w-20 h-8 app-input px-2 font-mono tabular-nums"
                      />
                    ) : (
                      <select
                        value={rel.targetSlotId ?? ''}
                        onChange={(e) =>
                          handleUpdateSlot(selectedSlot.id, (prev) => ({
                            ...prev,
                            relations: prev.relations.map((r, ri) =>
                              ri === idx ? { ...r, targetSlotId: e.target.value } : r
                            ),
                          }))
                        }
                        aria-label="Variable objetivo"
                        className="h-8 app-input px-2 font-mono"
                      >
                        {allSlots
                          .filter((s) => s.id !== selectedSlot.id)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSlot(selectedSlot.id, (prev) => ({
                          ...prev,
                          relations: prev.relations.filter((_, ri) => ri !== idx),
                        }))
                      }
                      aria-label="Eliminar regla"
                      className="p-1 text-[#71717A] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
