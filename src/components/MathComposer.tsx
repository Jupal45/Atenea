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

  const allSlots = collectSlots(expression);
  const selectedSlot = allSlots.find((s) => s.id === selectedSlotId) ?? allSlots[0] ?? null;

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
      <div className="border border-[#D4D4D8] bg-white">
        <div className="px-4 py-2 border-b border-[#F0F0F2] flex items-center justify-between gap-3">
          <div className="text-xs text-[#71717A] flex items-center gap-2 min-w-0">
            <span className="truncate">{activeLabel}</span>
            {activePath && (
              <button
                type="button"
                onClick={() => setActivePath(null)}
                className="text-[#1D3557] font-medium hover:underline whitespace-nowrap shrink-0"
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
              className="p-1.5 text-[#52525B] hover:text-[#18181B] disabled:opacity-35 transition-colors"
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
              className="p-1.5 text-[#52525B] hover:text-[#B91C1C] disabled:opacity-35 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className="min-h-[92px] px-5 py-6 flex items-center justify-start overflow-x-auto cursor-text"
          onClick={() => setActivePath(null)}
        >
          <MathView
            nodes={expression}
            interactive
            activePath={activePath}
            selectedSlotId={selectedSlot?.id ?? null}
            onSelectPath={setActivePath}
            onSelectSlot={setSelectedSlotId}
            size="lg"
          />
        </div>
      </div>

      {/* Categorized palette */}
      <div className="border border-[#E4E4E7] bg-[#FAFAFA]">
        <div className="flex items-center justify-between gap-2 border-b border-[#E4E4E7] px-3 pt-2 overflow-x-auto">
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
                    ? 'border-[#1D3557] text-[#18181B]'
                    : 'border-transparent text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 space-y-3">
          {/* Always-visible quick row: random slot + fixed number */}
          <div className="flex flex-wrap items-center gap-2 pb-2.5 border-b border-[#E4E4E7]">
            <button
              type="button"
              onClick={handleAddSlot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#EFF6FF] border border-[#93C5FD] text-[#1E40AF] text-xs font-medium hover:border-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Valor aleatorio</span>
            </button>

            <button
              type="button"
              onClick={() => handleInsertProperFraction(true)}
              className="px-2.5 py-1.5 bg-white border border-[#D4D4D8] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap shrink-0"
            >
              Fracción propia (A &lt; B)
            </button>
            <button
              type="button"
              onClick={() => handleInsertProperFraction(false)}
              className="px-2.5 py-1.5 bg-white border border-[#D4D4D8] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap shrink-0"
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
                className="w-24 h-8 bg-white border border-[#D4D4D8] px-2 text-xs font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={handleInsertFixedNumber}
                className="h-8 px-2.5 bg-white border border-[#D4D4D8] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap shrink-0"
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
                    className="min-w-[34px] h-8 px-2 bg-white border border-[#E4E4E7] math-serif text-sm text-[#18181B] hover:border-[#1D3557] transition-colors"
                  >
                    {sym}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#71717A] mr-1">Incógnitas fijas:</span>
                {LATIN_VARS.slice(0, 8).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insert([{ id: makeNodeId('var'), type: 'var', symbol: v }])}
                    className="min-w-[34px] h-8 px-2 bg-white border border-[#E4E4E7] math-serif italic text-sm text-[#18181B] hover:border-[#1D3557] transition-colors"
                  >
                    {v}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPaletteTab('alphabets')}
                  className="h-8 px-2.5 text-[11px] font-medium text-[#1D3557] hover:underline whitespace-nowrap"
                >
                  Más alfabetos (α, β, א, Ж…)
                </button>
              </div>
            </div>
          )}

          {paletteTab === 'alphabets' && (
            <div className="space-y-3">
              <div>
                <div className="text-[11px] text-[#71717A] mb-1.5">
                  Alfabeto latino (incógnitas fijas, nunca aleatorias)
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {LATIN_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insert([{ id: makeNodeId('var'), type: 'var', symbol: v }])}
                      className="min-w-[34px] h-8 px-2 bg-white border border-[#E4E4E7] math-serif italic text-sm text-[#18181B] hover:border-[#1D3557] transition-colors"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#71717A] mb-1.5">
                  Alfabeto griego
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {GREEK_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insert([{ id: makeNodeId('var'), type: 'var', symbol: v }])}
                      className="min-w-[34px] h-8 px-2 bg-white border border-[#E4E4E7] math-serif italic text-sm text-[#18181B] hover:border-[#1D3557] transition-colors"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#71717A] mb-1.5">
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
                      className="min-w-[34px] h-8 px-2 bg-white border border-[#E4E4E7] math-serif text-sm text-[#18181B] hover:border-[#1D3557] transition-colors"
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
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
              >
                Fracción a/b
              </button>
              <button
                type="button"
                onClick={() => insert([createPowerNode()])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
              >
                Potencia xⁿ
              </button>
              <button
                type="button"
                onClick={() => insert([createSubscriptNode()])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
              >
                Subíndice xₙ
              </button>
              <button
                type="button"
                onClick={() => insert([createSqrtNode(false)])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
              >
                Raíz √□
              </button>
              <button
                type="button"
                onClick={() => insert([createSqrtNode(true)])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] transition-colors whitespace-nowrap"
              >
                Raíz ⁿ√□
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('()')])}
                className="h-8 px-2.5 bg-white border border-[#E4E4E7] math-serif text-sm text-[#18181B] hover:border-[#1D3557]"
              >
                ( )
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('[]')])}
                className="h-8 px-2.5 bg-white border border-[#E4E4E7] math-serif text-sm text-[#18181B] hover:border-[#1D3557]"
              >
                [ ]
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('{}')])}
                className="h-8 px-2.5 bg-white border border-[#E4E4E7] math-serif text-sm text-[#18181B] hover:border-[#1D3557]"
              >
                {'{ }'}
              </button>
              <button
                type="button"
                onClick={() => insert([createParensNode('||')])}
                className="h-8 px-2.5 bg-white border border-[#E4E4E7] math-serif text-sm text-[#18181B] hover:border-[#1D3557]"
              >
                | |
              </button>
              <button
                type="button"
                onClick={() => insert([createFactorialNode()])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                Factorial !
              </button>
              <button
                type="button"
                onClick={() => insert([createMatrix2Node()])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                Matriz 2×2
              </button>
              <button
                type="button"
                onClick={() => insert([createSystemNode(2, expression, true)])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                Sistema 2×2
              </button>
              <button
                type="button"
                onClick={() => insert([createSystemNode(3, expression, true)])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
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
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                ∫ Indefinida
              </button>
              <button
                type="button"
                onClick={() => insert([createIntegralNode(true, expression)])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                ∫ Definida
              </button>
              <button
                type="button"
                onClick={() => insert([createDerivativeNode('first')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                d/dx Derivada
              </button>
              <button
                type="button"
                onClick={() => insert([createDerivativeNode('second')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                d²/dx²
              </button>
              <button
                type="button"
                onClick={() => insert([createDerivativeNode('partial')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                ∂/∂x
              </button>
              <button
                type="button"
                onClick={() => insert([createSumNode('sum')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                ∑ Sumatoria
              </button>
              <button
                type="button"
                onClick={() => insert([createSumNode('product')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                ∏ Productoria
              </button>
              <button
                type="button"
                onClick={() => insert([createLimitNode()])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557] whitespace-nowrap"
              >
                lim
              </button>
              <button
                type="button"
                onClick={() => insert([createLogNode('log')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557]"
              >
                log
              </button>
              <button
                type="button"
                onClick={() => insert([createLogNode('ln')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557]"
              >
                ln
              </button>
              <button
                type="button"
                onClick={() => insert([createTrigNode('sin')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557]"
              >
                sen
              </button>
              <button
                type="button"
                onClick={() => insert([createTrigNode('cos')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557]"
              >
                cos
              </button>
              <button
                type="button"
                onClick={() => insert([createTrigNode('tan')])}
                className="h-8 px-3 bg-white border border-[#E4E4E7] text-xs text-[#18181B] hover:border-[#1D3557]"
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
                  className="min-w-[34px] h-8 px-2 bg-white border border-[#E4E4E7] math-serif text-sm text-[#18181B] hover:border-[#1D3557]"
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
        <div className="border-t border-[#E4E4E7] pt-4">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-xs font-medium text-[#52525B]">Reglas de valores aleatorios:</span>
            {allSlots.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => setSelectedSlotId(slot.id)}
                className={`px-2.5 py-1 text-xs font-mono border transition-colors ${
                  selectedSlot?.id === slot.id
                    ? 'bg-[#1E40AF] text-white border-[#1E40AF]'
                    : 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE] hover:border-[#1E40AF]'
                }`}
              >
                {slot.label}
              </button>
            ))}
          </div>

          {selectedSlot && (
            <div className="bg-white border border-[#E4E4E7] p-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-[#18181B]">
                  Variable <span className="font-mono text-[#1E40AF]">{selectedSlot.label}</span>
                  <span className="ml-2 text-xs font-normal text-[#71717A]">
                    Intervalo {selectedSlot.config.min} ~ {selectedSlot.config.max} (nunca incluye 1)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteSlotNode(selectedSlot.id)}
                  className="inline-flex items-center gap-1 text-xs text-[#71717A] hover:text-[#B91C1C]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Quitar</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] text-[#71717A] mb-1">Mínimo</label>
                  <input
                    type="number"
                    value={selectedSlot.config.min}
                    onChange={(e) =>
                      handleUpdateSlot(selectedSlot.id, (prev) => ({
                        ...prev,
                        min: Number(e.target.value),
                      }))
                    }
                    className="w-full h-9 border border-[#D4D4D8] px-2.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71717A] mb-1">Máximo</label>
                  <input
                    type="number"
                    value={selectedSlot.config.max}
                    onChange={(e) =>
                      handleUpdateSlot(selectedSlot.id, (prev) => ({
                        ...prev,
                        max: Number(e.target.value),
                      }))
                    }
                    className="w-full h-9 border border-[#D4D4D8] px-2.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71717A] mb-1">Paridad</label>
                  <select
                    value={selectedSlot.config.parity}
                    onChange={(e) =>
                      handleUpdateSlot(selectedSlot.id, (prev) => ({
                        ...prev,
                        parity: e.target.value as SlotConfig['parity'],
                      }))
                    }
                    className="w-full h-9 border border-[#D4D4D8] px-2 text-xs bg-white"
                  >
                    <option value="any">Cualquiera</option>
                    <option value="even">Solo pares</option>
                    <option value="odd">Solo impares</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end gap-1.5 text-xs text-[#52525B] pb-0.5">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedSlot.config.allowNegative}
                      onChange={(e) =>
                        handleUpdateSlot(selectedSlot.id, (prev) => ({
                          ...prev,
                          allowNegative: e.target.checked,
                        }))
                      }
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
                          allowZero: e.target.checked,
                        }))
                      }
                    />
                    <span>Incluir 0</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-[#F0F0F2] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#52525B]">
                    Restricciones (comparar con otra variable o con un número como 1)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAddRelation(selectedSlot.id)}
                    className="text-xs font-medium text-[#1D3557] hover:underline whitespace-nowrap"
                  >
                    + Agregar regla
                  </button>
                </div>

                {selectedSlot.config.relations.map((rel, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-medium text-[#1E40AF]">{selectedSlot.label}</span>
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
                      className="h-8 border border-[#D4D4D8] px-2 bg-white font-mono"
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
                      className="h-8 border border-[#D4D4D8] px-2 bg-white"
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
                        className="w-20 h-8 border border-[#D4D4D8] px-2 font-mono tabular-nums"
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
                        className="h-8 border border-[#D4D4D8] px-2 bg-white font-mono"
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
                      className="p-1 text-[#71717A] hover:text-[#B91C1C]"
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
