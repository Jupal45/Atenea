import type { MathNode, SlotPath } from '../types/exam';

interface MathViewProps {
  nodes: MathNode[];
  interactive?: boolean;
  activePath?: SlotPath | null;
  selectedSlotId?: string | null;
  onSelectPath?: (path: SlotPath | null) => void;
  onSelectSlot?: (slotId: string) => void;
  size?: 'sm' | 'md' | 'lg';
  forceDarkInk?: boolean;
}

export function MathView({
  nodes,
  interactive = false,
  activePath = null,
  selectedSlotId = null,
  onSelectPath,
  onSelectSlot,
  size = 'md',
  forceDarkInk = false,
}: MathViewProps) {
  const sizeClass =
    size === 'lg' ? 'text-[22px]' : size === 'sm' ? 'text-[15px]' : 'text-[18px]';

  const isRootActive = interactive && activePath === null;

  return (
    <span
      className={`math-serif inline-flex flex-wrap items-center gap-y-2 gap-x-0.5 leading-none ${
        forceDarkInk ? 'text-[#18181B]' : 'text-[#18181B] dark:text-white'
      } ${sizeClass} ${
        isRootActive ? 'ring-1 ring-[#1E40AF]/40 dark:ring-zinc-500/60 bg-[#EFF6FF]/40 dark:bg-white/[0.04] rounded px-1.5 py-1' : ''
      }`}
      onClick={(e) => {
        if (interactive && onSelectPath) {
          e.stopPropagation();
          onSelectPath(null);
        }
      }}
    >
      {nodes.length === 0 ? (
        interactive ? (
          <span className="text-xs font-sans text-[#52525B] dark:text-zinc-400 px-2 py-1">
            Selecciona una estructura o variable aleatoria abajo
          </span>
        ) : null
      ) : (
        nodes.map((node) => (
          <MathNodeView
            key={node.id}
            node={node}
            interactive={interactive}
            activePath={activePath}
            selectedSlotId={selectedSlotId}
            onSelectPath={onSelectPath}
            onSelectSlot={onSelectSlot}
            forceDarkInk={forceDarkInk}
          />
        ))
      )}
    </span>
  );
}

interface ZoneProps {
  nodeId: string;
  containerKey: string;
  nodes: MathNode[];
  placeholder?: string;
  interactive: boolean;
  activePath: SlotPath | null;
  selectedSlotId: string | null;
  onSelectPath?: (path: SlotPath | null) => void;
  onSelectSlot?: (slotId: string) => void;
  className?: string;
  forceDarkInk?: boolean;
}

function MathZone({
  nodeId,
  containerKey,
  nodes,
  placeholder = '□',
  interactive,
  activePath,
  selectedSlotId,
  onSelectPath,
  onSelectSlot,
  className = '',
  forceDarkInk = false,
}: ZoneProps) {
  const isActive =
    interactive && activePath?.nodeId === nodeId && activePath?.containerKey === containerKey;

  return (
    <span
      data-math-zone={interactive ? containerKey : undefined}
      onClick={(e) => {
        if (!interactive || !onSelectPath) return;
        e.stopPropagation();
        onSelectPath({ nodeId, containerKey });
      }}
      className={`inline-flex items-center justify-center gap-0.5 transition-colors ${
        interactive
          ? isActive
            ? 'min-w-[1.2em] min-h-[1.15em] bg-[#EFF6FF] dark:bg-white/10 ring-1 ring-[#1E40AF] dark:ring-zinc-400 rounded px-1 py-0.5 cursor-pointer'
            : nodes.length === 0
              ? 'min-w-[1.2em] min-h-[1.15em] border border-dashed border-[#A1A1AA] dark:border-zinc-600 rounded px-1 py-0.5 cursor-pointer hover:border-[#1E40AF] dark:hover:border-zinc-400'
              : 'min-w-[1.2em] min-h-[1.15em] px-0.5 rounded cursor-pointer hover:bg-[#F4F4F5] dark:hover:bg-white/10'
          : ''
      } ${className}`}
    >
      {nodes.length === 0 ? (
        <span className="text-[0.7em] text-[#A1A1AA] dark:text-zinc-500 font-sans leading-none">{placeholder}</span>
      ) : (
        nodes.map((child) => (
          <MathNodeView
            key={child.id}
            node={child}
            interactive={interactive}
            activePath={activePath}
            selectedSlotId={selectedSlotId}
            onSelectPath={onSelectPath}
            onSelectSlot={onSelectSlot}
            forceDarkInk={forceDarkInk}
          />
        ))
      )}
    </span>
  );
}

interface NodeViewProps {
  node: MathNode;
  interactive: boolean;
  activePath: SlotPath | null;
  selectedSlotId: string | null;
  onSelectPath?: (path: SlotPath | null) => void;
  onSelectSlot?: (slotId: string) => void;
  forceDarkInk?: boolean;
}

function MathNodeView({
  node,
  interactive,
  activePath,
  selectedSlotId,
  onSelectPath,
  onSelectSlot,
  forceDarkInk = false,
}: NodeViewProps) {
  const zoneProps = (containerKey: string, list: MathNode[], placeholder?: string) => ({
    nodeId: node.id,
    containerKey,
    nodes: list,
    placeholder,
    interactive,
    activePath,
    selectedSlotId,
    onSelectPath,
    onSelectSlot,
    forceDarkInk,
  });

  const barBg = forceDarkInk ? 'bg-[#18181B]' : 'bg-[#18181B] dark:bg-white';
  const lineBorder = forceDarkInk ? 'border-[#18181B]' : 'border-[#18181B] dark:border-white';

  switch (node.type) {
    case 'slot': {
      const isSelected = interactive && selectedSlotId === node.id;
      const hasRel = node.config.relations.length > 0;
      return (
        <button
          type="button"
          onClick={(e) => {
            if (!interactive || !onSelectSlot) return;
            e.stopPropagation();
            onSelectSlot(node.id);
          }}
          title={`Variable aleatoria ${node.label}: [${node.config.min}, ${node.config.max}]`}
          className={`inline-flex items-center justify-center font-serif font-semibold text-[0.92em] px-1.5 py-0.5 leading-none rounded border transition-colors ${
            isSelected
              ? 'bg-[#1E40AF] dark:bg-[#3F3F46] text-white border-[#1E40AF] dark:border-zinc-400'
              : 'bg-[#EFF6FF] dark:bg-[#18181D] text-[#1E40AF] dark:text-zinc-200 border-[#93C5FD] dark:border-zinc-600 hover:border-[#1E40AF] dark:hover:border-zinc-400'
          }`}
        >
          <span>{node.label}</span>
          {hasRel && (
            <span
              className={`ml-0.5 text-[0.55em] align-super ${
                isSelected ? 'text-white/90' : 'text-[#1E40AF]/75 dark:text-zinc-300'
              }`}
              aria-hidden="true"
            >
              *
            </span>
          )}
        </button>
      );
    }
    case 'number':
      return <span className="tabular-nums">{node.value}</span>;
    case 'var': {
      const upright =
        node.symbol === 'π' ||
        node.symbol === '∞' ||
        node.symbol === '¶' ||
        node.symbol === 'Ŧ' ||
        /[\u0300-\u036f]/.test(node.symbol);
      return (
        <span className={upright ? 'not-italic' : 'italic pr-[0.06em]'}>
          {node.symbol}
        </span>
      );
    }
    case 'op':
      return <span className="px-[0.2em]">{node.symbol}</span>;
    case 'text':
      return <span className="px-[0.12em]">{node.text}</span>;
    case 'fraction':
      return (
        <span className="inline-flex flex-col items-center align-middle mx-1">
          <span className="px-1 pb-[0.14em] text-[0.86em] flex items-center">
            <MathZone {...zoneProps('num', node.num)} />
          </span>
          <span className={`w-full h-[1.4px] ${barBg}`} />
          <span className="px-1 pt-[0.16em] text-[0.86em] flex items-center">
            <MathZone {...zoneProps('den', node.den)} />
          </span>
        </span>
      );
    case 'power':
      return (
        <span className="inline-flex items-start align-baseline">
          <MathZone {...zoneProps('base', node.base)} />
          <span className="text-[0.68em] -mt-[0.55em] ml-[0.05em]">
            <MathZone {...zoneProps('exp', node.exp)} />
          </span>
        </span>
      );
    case 'subscript':
      return (
        <span className="inline-flex items-end align-baseline">
          <MathZone {...zoneProps('base', node.base)} />
          <span className="text-[0.68em] mb-[-0.28em] ml-[0.05em]">
            <MathZone {...zoneProps('sub', node.sub)} />
          </span>
        </span>
      );
    case 'sqrt':
      return (
        <span className="inline-flex items-center mx-0.5">
          {node.index !== undefined && (
            <span className="text-[0.58em] -mr-[0.2em] -mt-[0.95em] self-start">
              <MathZone {...zoneProps('index', node.index, 'n')} />
            </span>
          )}
          <span className="inline-flex items-stretch">
            <svg
              viewBox="0 0 12 24"
              className="w-[0.62em] h-[1.35em] shrink-0 self-stretch"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M1 13L3.5 12L6.5 22L11.5 1"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className={`border-t-[1.5px] ${lineBorder} px-1 pt-[0.08em] inline-flex items-center`}>
              <MathZone {...zoneProps('radicand', node.radicand)} />
            </span>
          </span>
        </span>
      );
    case 'parens': {
      const [open, close] =
        node.style === '[]'
          ? ['[', ']']
          : node.style === '{}'
            ? ['{', '}']
            : node.style === '||'
              ? ['|', '|']
              : ['(', ')'];
      return (
        <span className="inline-flex items-center mx-0.5">
          <span className="text-[1.18em] font-light leading-none px-[0.06em]">{open}</span>
          <MathZone {...zoneProps('content', node.content)} />
          <span className="text-[1.18em] font-light leading-none px-[0.06em]">{close}</span>
        </span>
      );
    }
    case 'factorial':
      return (
        <span className="inline-flex items-center">
          <MathZone {...zoneProps('content', node.content)} />
          <span className="pl-[0.05em]">!</span>
        </span>
      );
    case 'integral':
      return (
        <span className="inline-flex items-center gap-0.5 mx-1">
          <span className="inline-flex items-center">
            <span className="text-[1.9em] leading-none font-normal select-none -mt-[0.05em]">∫</span>
            {node.definite && (
              <span className="inline-flex flex-col justify-between text-[0.64em] ml-[0.06em] mr-0.5 leading-none gap-2">
                <MathZone {...zoneProps('upper', node.upper, 'b')} />
                <MathZone {...zoneProps('lower', node.lower, 'a')} />
              </span>
            )}
          </span>
          <MathZone {...zoneProps('integrand', node.integrand)} />
          <span className="italic ml-1">d{node.variable}</span>
        </span>
      );
    case 'derivative':
      return (
        <span className="inline-flex items-center gap-1 mx-0.5">
          <span className="inline-flex flex-col items-center text-[0.78em] leading-none">
            <span className="italic pb-[0.12em]">
              {node.kind === 'second' ? 'd²' : node.kind === 'partial' ? '∂' : 'd'}
            </span>
            <span className={`w-full h-[1.3px] ${barBg}`} />
            <span className="italic pt-[0.12em]">
              {node.kind === 'second'
                ? `d${node.variable}²`
                : node.kind === 'partial'
                  ? `∂${node.variable}`
                  : `d${node.variable}`}
            </span>
          </span>
          <span className="text-[1.12em]">(</span>
          <MathZone {...zoneProps('expr', node.expr)} />
          <span className="text-[1.12em]">)</span>
        </span>
      );
    case 'sum':
    case 'product':
      return (
        <span className="inline-flex items-center gap-1.5 mx-1">
          <span className="inline-flex flex-col items-center leading-none">
            <span className="text-[0.64em] mb-0.5">
              <MathZone {...zoneProps('upper', node.upper, 'n')} />
            </span>
            <span className="text-[1.55em] leading-none select-none">
              {node.type === 'sum' ? '∑' : '∏'}
            </span>
            <span className="text-[0.64em] mt-0.5 inline-flex items-center gap-0.5">
              <span className="italic">{node.indexVar}</span>
              <span>=</span>
              <MathZone {...zoneProps('lower', node.lower, '1')} />
            </span>
          </span>
          <MathZone {...zoneProps('term', node.term)} />
        </span>
      );
    case 'limit':
      return (
        <span className="inline-flex items-center gap-1.5 mx-1">
          <span className="inline-flex flex-col items-center leading-none">
            <span className="text-[0.95em]">lim</span>
            <span className="text-[0.62em] mt-0.5 inline-flex items-center gap-0.5">
              <span className="italic">{node.variable}</span>
              <span>→</span>
              <MathZone {...zoneProps('approach', node.approach, '0')} />
            </span>
          </span>
          <MathZone {...zoneProps('expr', node.expr)} />
        </span>
      );
    case 'log':
      return (
        <span className="inline-flex items-center mx-0.5">
          <span>{node.kind}</span>
          {node.kind === 'log' && node.base !== undefined && (
            <span className="text-[0.62em] self-end mb-[-0.2em] mr-0.5">
              <MathZone {...zoneProps('base', node.base, 'b')} />
            </span>
          )}
          <span className="text-[1.08em]">(</span>
          <MathZone {...zoneProps('arg', node.arg)} />
          <span className="text-[1.08em]">)</span>
        </span>
      );
    case 'trig':
      return (
        <span className="inline-flex items-center mx-0.5">
          <span>{node.fn === 'sin' ? 'sen' : node.fn}</span>
          <span className="text-[1.08em] ml-[0.06em]">(</span>
          <MathZone {...zoneProps('arg', node.arg)} />
          <span className="text-[1.08em]">)</span>
        </span>
      );
    case 'matrix2':
      return (
        <span className="inline-flex items-center mx-1">
          <span className={`border-l-[1.6px] border-t-[1.6px] border-b-[1.6px] ${lineBorder} w-[0.28em] self-stretch`} />
          <span className="inline-grid grid-cols-2 gap-x-2.5 gap-y-1.5 px-1.5 py-1 text-[0.86em]">
            <MathZone {...zoneProps('a', node.a)} />
            <MathZone {...zoneProps('b', node.b)} />
            <MathZone {...zoneProps('c', node.c)} />
            <MathZone {...zoneProps('d', node.d)} />
          </span>
          <span className={`border-r-[1.6px] border-t-[1.6px] border-b-[1.6px] ${lineBorder} w-[0.28em] self-stretch`} />
        </span>
      );
    case 'system': {
      const rows: Array<{ key: 'eq1' | 'eq2' | 'eq3'; nodes: MathNode[]; placeholder: string }> = [
        { key: 'eq1', nodes: node.eq1, placeholder: 'ecuación 1' },
        { key: 'eq2', nodes: node.eq2, placeholder: 'ecuación 2' },
      ];
      if (node.eq3 !== undefined) {
        rows.push({ key: 'eq3', nodes: node.eq3, placeholder: 'ecuación 3' });
      }
      return (
        <span className="inline-flex items-stretch mx-1 align-middle">
          <svg
            viewBox="0 0 12 40"
            preserveAspectRatio="none"
            className="w-[0.55em] self-stretch shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M10.5 1.5C7 1.5 6 4 6 7.5V15.5C6 18 4.5 19.5 1.5 20C4.5 20.5 6 22 6 24.5V32.5C6 36 7 38.5 10.5 38.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="inline-flex flex-col items-start justify-center gap-1.5 pl-1 pr-0.5 py-0.5 text-[0.9em]">
            {rows.map((r) => (
              <MathZone
                key={r.key}
                {...zoneProps(r.key, r.nodes, r.placeholder)}
                className="justify-start"
              />
            ))}
          </span>
        </span>
      );
    }
  }
}
