import type { MathNode, SlotConfig, SlotPath } from '../types/exam';

let nodeSeq = 1;

export function makeNodeId(prefix = 'n'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  nodeSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${nodeSeq}`;
}

export function defaultSlotConfig(overrides?: Partial<SlotConfig>): SlotConfig {
  return {
    min: 2,
    max: 9,
    allowNegative: false,
    allowZero: false,
    parity: 'any',
    relations: [],
    ...overrides,
  };
}

export function nextSlotLabel(existingNodes: MathNode[]): string {
  const existing = collectSlots(existingNodes).map((s) => s.label);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < alphabet.length; i += 1) {
    if (!existing.includes(alphabet[i])) return alphabet[i];
  }
  return `V${existing.length + 1}`;
}

export function createSlotNode(label: string, overrides?: Partial<SlotConfig>): MathNode {
  return {
    id: makeNodeId('slot'),
    type: 'slot',
    label,
    config: defaultSlotConfig(overrides),
  };
}

export function createFractionNode(rootNodes: MathNode[]): MathNode {
  const numLabel = nextSlotLabel(rootNodes);
  const numSlot = createSlotNode(numLabel, { min: 2, max: 9, allowZero: false });
  const denLabel = nextSlotLabel([...rootNodes, numSlot]);
  const denSlot = createSlotNode(denLabel, { min: 3, max: 12, allowZero: false });
  return {
    id: makeNodeId('frac'),
    type: 'fraction',
    num: [numSlot],
    den: [denSlot],
  };
}

export function createPowerNode(base: MathNode[] = [], exp: MathNode[] = []): MathNode {
  return {
    id: makeNodeId('pow'),
    type: 'power',
    base,
    exp,
  };
}

export function createSubscriptNode(base: MathNode[] = [], sub: MathNode[] = []): MathNode {
  return {
    id: makeNodeId('sub'),
    type: 'subscript',
    base,
    sub,
  };
}

export function createSqrtNode(withIndex = false): MathNode {
  return {
    id: makeNodeId('sqrt'),
    type: 'sqrt',
    index: withIndex ? [{ id: makeNodeId('num'), type: 'number', value: '3' }] : undefined,
    radicand: [],
  };
}

export function createParensNode(style: '()' | '[]' | '{}' | '||' = '()'): MathNode {
  return {
    id: makeNodeId('par'),
    type: 'parens',
    style,
    content: [],
  };
}

export function createFactorialNode(): MathNode {
  return {
    id: makeNodeId('fac'),
    type: 'factorial',
    content: [],
  };
}

export function createIntegralNode(definite: boolean, rootNodes: MathNode[]): MathNode {
  if (!definite) {
    return {
      id: makeNodeId('int'),
      type: 'integral',
      definite: false,
      lower: [],
      upper: [],
      integrand: [],
      variable: 'x',
    };
  }
  const aLabel = nextSlotLabel(rootNodes);
  const aSlot = createSlotNode(aLabel, { min: 0, max: 4, allowZero: true });
  const bLabel = nextSlotLabel([...rootNodes, aSlot]);
  const bSlot = createSlotNode(bLabel, {
    min: 2,
    max: 8,
    allowZero: false,
    relations: [{ op: '>', targetType: 'slot', targetSlotId: aSlot.id }],
  });
  return {
    id: makeNodeId('int'),
    type: 'integral',
    definite: true,
    lower: [aSlot],
    upper: [bSlot],
    integrand: [],
    variable: 'x',
  };
}

export function createDerivativeNode(kind: 'first' | 'second' | 'partial' = 'first'): MathNode {
  return {
    id: makeNodeId('der'),
    type: 'derivative',
    kind,
    variable: 'x',
    expr: [],
  };
}

export function createSumNode(kind: 'sum' | 'product' = 'sum'): MathNode {
  return {
    id: makeNodeId(kind),
    type: kind,
    indexVar: 'i',
    lower: [{ id: makeNodeId('num'), type: 'number', value: '1' }],
    upper: [],
    term: [],
  };
}

export function createLimitNode(): MathNode {
  return {
    id: makeNodeId('lim'),
    type: 'limit',
    variable: 'x',
    approach: [{ id: makeNodeId('num'), type: 'number', value: '0' }],
    expr: [],
  };
}

export function createLogNode(kind: 'log' | 'ln'): MathNode {
  return {
    id: makeNodeId('log'),
    type: 'log',
    kind,
    base: kind === 'log' ? [{ id: makeNodeId('num'), type: 'number', value: '10' }] : undefined,
    arg: [],
  };
}

export function createTrigNode(fn: 'sin' | 'cos' | 'tan' | 'csc' | 'sec' | 'cot'): MathNode {
  return {
    id: makeNodeId('trig'),
    type: 'trig',
    fn,
    arg: [],
  };
}

export function createMatrix2Node(): MathNode {
  return {
    id: makeNodeId('mat'),
    type: 'matrix2',
    a: [],
    b: [],
    c: [],
    d: [],
  };
}

export function createSystemNode(
  rows: 2 | 3 = 2,
  rootNodes: MathNode[] = [],
  prefillLinear = true
): MathNode {
  if (!prefillLinear) {
    return rows === 3
      ? { id: makeNodeId('sys'), type: 'system', eq1: [], eq2: [], eq3: [] }
      : { id: makeNodeId('sys'), type: 'system', eq1: [], eq2: [] };
  }

  const acc: MathNode[] = [...rootNodes];
  const takeSlot = (maxVal: number): MathNode => {
    const label = nextSlotLabel(acc);
    const slot = createSlotNode(label, { min: 2, max: maxVal, allowZero: false });
    acc.push(slot);
    return slot;
  };

  const makeVar = (symbol: string): MathNode => ({ id: makeNodeId('var'), type: 'var', symbol });
  const makeOp = (symbol: string): MathNode => ({ id: makeNodeId('op'), type: 'op', symbol });

  const buildRow = (vars: string[], rhsMax: number): MathNode[] => {
    const row: MathNode[] = [];
    vars.forEach((v, idx) => {
      if (idx > 0) row.push(makeOp('+'));
      row.push(takeSlot(9), makeVar(v));
    });
    row.push(makeOp('='), takeSlot(rhsMax));
    return row;
  };

  if (rows === 3) {
    const vars = ['x', 'y', 'z'];
    return {
      id: makeNodeId('sys'),
      type: 'system',
      eq1: buildRow(vars, 15),
      eq2: buildRow(vars, 15),
      eq3: buildRow(vars, 15),
    };
  }

  const vars = ['x', 'y'];
  return {
    id: makeNodeId('sys'),
    type: 'system',
    eq1: buildRow(vars, 12),
    eq2: buildRow(vars, 12),
  };
}

export function getChildContainerKeys(node: MathNode): string[] {
  switch (node.type) {
    case 'fraction':
      return ['num', 'den'];
    case 'power':
      return ['base', 'exp'];
    case 'subscript':
      return ['base', 'sub'];
    case 'sqrt':
      return node.index !== undefined ? ['index', 'radicand'] : ['radicand'];
    case 'parens':
    case 'factorial':
      return ['content'];
    case 'integral':
      return node.definite ? ['lower', 'upper', 'integrand'] : ['integrand'];
    case 'derivative':
    case 'limit':
      return node.type === 'limit' ? ['approach', 'expr'] : ['expr'];
    case 'sum':
    case 'product':
      return ['lower', 'upper', 'term'];
    case 'log':
      return node.kind === 'log' ? ['base', 'arg'] : ['arg'];
    case 'trig':
      return ['arg'];
    case 'matrix2':
      return ['a', 'b', 'c', 'd'];
    case 'system':
      return node.eq3 !== undefined ? ['eq1', 'eq2', 'eq3'] : ['eq1', 'eq2'];
    default:
      return [];
  }
}

export function getContainerList(node: MathNode, key: string): MathNode[] | null {
  const rec = node as Record<string, unknown>;
  const val = rec[key];
  return Array.isArray(val) ? (val as MathNode[]) : null;
}

export function collectSlots(nodes: MathNode[]): Array<Extract<MathNode, { type: 'slot' }>> {
  const out: Array<Extract<MathNode, { type: 'slot' }>> = [];
  const visit = (list: MathNode[]) => {
    for (const n of list) {
      if (n.type === 'slot') {
        out.push(n);
      } else {
        for (const key of getChildContainerKeys(n)) {
          const children = getContainerList(n, key);
          if (children) visit(children);
        }
      }
    }
  };
  visit(nodes);
  return out;
}

export function findNodeById(nodes: MathNode[], id: string): MathNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    for (const key of getChildContainerKeys(n)) {
      const children = getContainerList(n, key);
      if (children) {
        const found = findNodeById(children, id);
        if (found) return found;
      }
    }
  }
  return null;
}

export function insertNodesAtPath(
  nodes: MathNode[],
  target: SlotPath | null,
  toInsert: MathNode[],
  insertIndex?: number
): MathNode[] {
  if (!target) {
    if (insertIndex === undefined || insertIndex >= nodes.length) {
      return [...nodes, ...toInsert];
    }
    return [...nodes.slice(0, insertIndex), ...toInsert, ...nodes.slice(insertIndex)];
  }
  return nodes.map((n) => {
    if (n.id === target.nodeId) {
      const current = getContainerList(n, target.containerKey);
      if (current) {
        const nextList =
          insertIndex === undefined || insertIndex >= current.length
            ? [...current, ...toInsert]
            : [...current.slice(0, insertIndex), ...toInsert, ...current.slice(insertIndex)];
        return { ...n, [target.containerKey]: nextList } as MathNode;
      }
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    let changed = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = insertNodesAtPath(children, target, toInsert, insertIndex);
        if (next !== children) {
          updated[key] = next;
          changed = true;
        }
      }
    }
    return changed ? (updated as MathNode) : n;
  });
}

export function removeLastNodeAtPath(nodes: MathNode[], target: SlotPath | null): MathNode[] {
  if (!target) {
    return nodes.slice(0, -1);
  }
  return nodes.map((n) => {
    if (n.id === target.nodeId) {
      const current = getContainerList(n, target.containerKey);
      if (current && current.length > 0) {
        return { ...n, [target.containerKey]: current.slice(0, -1) } as MathNode;
      }
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    let changed = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = removeLastNodeAtPath(children, target);
        if (next !== children) {
          updated[key] = next;
          changed = true;
        }
      }
    }
    return changed ? (updated as MathNode) : n;
  });
}

export function removeNodeById(nodes: MathNode[], targetId: string): MathNode[] {
  const filtered = nodes.filter((n) => n.id !== targetId);
  return filtered.map((n) => {
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    let changed = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = removeNodeById(children, targetId);
        if (next !== children) {
          updated[key] = next;
          changed = true;
        }
      }
    }
    return changed ? (updated as MathNode) : n;
  });
}

export function updateSlotConfig(
  nodes: MathNode[],
  slotId: string,
  updater: (prev: SlotConfig) => SlotConfig
): MathNode[] {
  return nodes.map((n) => {
    if (n.type === 'slot' && n.id === slotId) {
      return { ...n, config: updater(n.config) };
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    let changed = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = updateSlotConfig(children, slotId, updater);
        if (next !== children) {
          updated[key] = next;
          changed = true;
        }
      }
    }
    return changed ? (updated as MathNode) : n;
  });
}

export function renameSlotLabel(nodes: MathNode[], slotId: string, rawLabel: string): MathNode[] {
  const label = rawLabel.trim().slice(0, 6);
  if (!label) return nodes;
  return nodes.map((n) => {
    if (n.type === 'slot' && n.id === slotId) {
      return { ...n, label };
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    let changed = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = renameSlotLabel(children, slotId, label);
        if (next !== children) {
          updated[key] = next;
          changed = true;
        }
      }
    }
    return changed ? (updated as MathNode) : n;
  });
}

function migrateRelationsForReplacedSlot(
  nodes: MathNode[],
  replacedSlotId: string,
  numericValue: number | null
): MathNode[] {
  return nodes.map((n) => {
    if (n.type === 'slot') {
      const hasRef = n.config.relations.some(
        (r) => r.targetType === 'slot' && r.targetSlotId === replacedSlotId
      );
      if (!hasRef) return n;
      const relations = n.config.relations.flatMap((r) => {
        if (r.targetType !== 'slot' || r.targetSlotId !== replacedSlotId) return [r];
        if (numericValue !== null && Number.isFinite(numericValue)) {
          return [{ op: r.op, targetType: 'number' as const, targetValue: numericValue }];
        }
        return [];
      });
      return { ...n, config: { ...n.config, relations } };
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    let changed = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = migrateRelationsForReplacedSlot(children, replacedSlotId, numericValue);
        if (next !== children) {
          updated[key] = next;
          changed = true;
        }
      }
    }
    return changed ? (updated as MathNode) : n;
  });
}

export function replaceNodeById(
  nodes: MathNode[],
  targetId: string,
  replacements: MathNode[]
): MathNode[] {
  const out: MathNode[] = [];
  let changed = false;
  for (const n of nodes) {
    if (n.id === targetId) {
      out.push(...replacements);
      changed = true;
      continue;
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) {
      out.push(n);
      continue;
    }
    const updated: Record<string, unknown> = { ...n };
    let childChanged = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = replaceNodeById(children, targetId, replacements);
        if (next !== children) {
          updated[key] = next;
          childChanged = true;
        }
      }
    }
    if (childChanged) {
      out.push(updated as MathNode);
      changed = true;
    } else {
      out.push(n);
    }
  }
  return changed ? out : nodes;
}

/**
 * Replaces a random slot node anywhere in the AST with a fixed number, symbol,
 * or another MathNode, automatically updating any remaining SlotRelations that
 * referenced the removed slot.
 */
export function replaceSlotWithNode(
  nodes: MathNode[],
  slotId: string,
  replacement: MathNode
): MathNode[] {
  const replaced = replaceNodeById(nodes, slotId, [replacement]);
  if (replaced === nodes) return nodes;
  const numericValue =
    replacement.type === 'number' && /^-?\d+(\.\d+)?$/.test(replacement.value.trim())
      ? Number(replacement.value.trim())
      : null;
  // If replacing with another slot, retarget relations to that new slot id
  if (replacement.type === 'slot' && replacement.id !== slotId) {
    const retarget = (list: MathNode[]): MathNode[] =>
      list.map((n) => {
        if (n.type === 'slot') {
          const hasRef = n.config.relations.some(
            (r) => r.targetType === 'slot' && r.targetSlotId === slotId
          );
          if (!hasRef) return n;
          return {
            ...n,
            config: {
              ...n.config,
              relations: n.config.relations.map((r) =>
                r.targetType === 'slot' && r.targetSlotId === slotId
                  ? { ...r, targetSlotId: replacement.id }
                  : r
              ),
            },
          };
        }
        const keys = getChildContainerKeys(n);
        if (keys.length === 0) return n;
        const updated: Record<string, unknown> = { ...n };
        let ch = false;
        for (const key of keys) {
          const children = getContainerList(n, key);
          if (children) {
            const next = retarget(children);
            if (next !== children) {
              updated[key] = next;
              ch = true;
            }
          }
        }
        return ch ? (updated as MathNode) : n;
      });
    return retarget(replaced);
  }
  return migrateRelationsForReplacedSlot(replaced, slotId, numericValue);
}

export function updateIntegralNode(
  nodes: MathNode[],
  integralId: string,
  patch: Partial<Pick<Extract<MathNode, { type: 'integral' }>, 'definite' | 'variable'>>
): MathNode[] {
  return nodes.map((n) => {
    if (n.type === 'integral' && n.id === integralId) {
      return { ...n, ...patch };
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    let changed = false;
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        const next = updateIntegralNode(children, integralId, patch);
        if (next !== children) {
          updated[key] = next;
          changed = true;
        }
      }
    }
    return changed ? (updated as MathNode) : n;
  });
}

export function substituteSlots(nodes: MathNode[], values: Record<string, number>): MathNode[] {
  return nodes.map((n) => {
    if (n.type === 'slot') {
      const v = values[n.id];
      return {
        id: n.id,
        type: 'number',
        value: v !== undefined ? String(v) : n.label,
      };
    }
    const keys = getChildContainerKeys(n);
    if (keys.length === 0) return n;
    const updated: Record<string, unknown> = { ...n };
    for (const key of keys) {
      const children = getContainerList(n, key);
      if (children) {
        updated[key] = substituteSlots(children, values);
      }
    }
    return updated as MathNode;
  });
}

export function astToPlainText(nodes: MathNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'slot':
          return `[${n.label}]`;
        case 'number':
          return n.value;
        case 'var':
          return n.symbol;
        case 'op':
          return ` ${n.symbol} `;
        case 'text':
          return n.text;
        case 'fraction': {
          const numTxt = astToPlainText(n.num);
          const denTxt = astToPlainText(n.den);
          const wrapNum = n.num.length > 1 ? `(${numTxt})` : numTxt;
          const wrapDen = n.den.length > 1 ? `(${denTxt})` : denTxt;
          return `${wrapNum}/${wrapDen}`;
        }
        case 'power':
          return `${astToPlainText(n.base)}^(${astToPlainText(n.exp)})`;
        case 'subscript':
          return `${astToPlainText(n.base)}_(${astToPlainText(n.sub)})`;
        case 'sqrt':
          return n.index && n.index.length > 0
            ? `${astToPlainText(n.index)}√(${astToPlainText(n.radicand)})`
            : `√(${astToPlainText(n.radicand)})`;
        case 'parens': {
          const [open, close] =
            n.style === '[]'
              ? ['[', ']']
              : n.style === '{}'
                ? ['{', '}']
                : n.style === '||'
                  ? ['|', '|']
                  : ['(', ')'];
          return `${open}${astToPlainText(n.content)}${close}`;
        }
        case 'factorial':
          return `(${astToPlainText(n.content)})!`;
        case 'integral':
          return n.definite
            ? `∫[${astToPlainText(n.lower)}..${astToPlainText(n.upper)}] (${astToPlainText(n.integrand)}) d${n.variable}`
            : `∫ (${astToPlainText(n.integrand)}) d${n.variable}`;
        case 'derivative':
          if (n.kind === 'second') return `d²/d${n.variable}²(${astToPlainText(n.expr)})`;
          if (n.kind === 'partial') return `∂/∂${n.variable}(${astToPlainText(n.expr)})`;
          return `d/d${n.variable}(${astToPlainText(n.expr)})`;
        case 'sum':
          return `∑[${n.indexVar}=${astToPlainText(n.lower)}..${astToPlainText(n.upper)}] (${astToPlainText(n.term)})`;
        case 'product':
          return `∏[${n.indexVar}=${astToPlainText(n.lower)}..${astToPlainText(n.upper)}] (${astToPlainText(n.term)})`;
        case 'limit':
          return `lim[${n.variable}→${astToPlainText(n.approach)}] (${astToPlainText(n.expr)})`;
        case 'log':
          return n.kind === 'ln'
            ? `ln(${astToPlainText(n.arg)})`
            : `log_${astToPlainText(n.base ?? [])}(${astToPlainText(n.arg)})`;
        case 'trig':
          return `${n.fn}(${astToPlainText(n.arg)})`;
        case 'matrix2':
          return `[${astToPlainText(n.a)}, ${astToPlainText(n.b)}; ${astToPlainText(n.c)}, ${astToPlainText(n.d)}]`;
        case 'system': {
          const rows = n.eq3 !== undefined ? [n.eq1, n.eq2, n.eq3] : [n.eq1, n.eq2];
          return `{ ${rows.map(astToPlainText).join(' ; ')} }`;
        }
      }
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}
