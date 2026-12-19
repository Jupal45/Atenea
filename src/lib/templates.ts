import type {
  CoverConfig,
  CoverTemplate,
  Exam,
  ExamTemplate,
  Question,
  Template,
  TemplateKind,
} from '../types/exam';
import {
  createDefaultCoverTypography,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from './coverStyle';
import { createBlankCover, createBlankExam, createBlankQuestion } from './storage';
import {
  createDerivativeNode,
  createFractionNode,
  createIntegralNode,
  createSlotNode,
  createSumNode,
} from './mathAst';
import { generateRandomSeed } from './prng';

const TEMPLATES_STORAGE_KEY = 'apeironite.templates.v1';

function makeTplId(prefix = 'tpl'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeCover(cover?: Partial<CoverConfig> | null): CoverConfig {
  const base = createBlankCover();
  const merged: CoverConfig = {
    ...base,
    ...(cover ?? {}),
    logos: Array.isArray(cover?.logos) ? deepClone(cover.logos) : [],
    studentFields: Array.isArray(cover?.studentFields)
      ? deepClone(cover.studentFields)
      : base.studentFields,
    typography: mergeCoverTypography(cover?.typography),
    extraTexts: normalizeCoverExtraTexts(cover?.extraTexts),
  };
  return merged;
}

export function normalizeTemplate(raw: Template): Template {
  const now = new Date().toISOString();
  const cover = normalizeCover(raw.cover);
  if (raw.kind === 'exam') {
    const versionCount = Math.max(1, Math.min(50, raw.exportSettings?.versionCount ?? 5));
    const examsPerFolder = Math.max(
      1,
      Math.min(50, raw.exportSettings?.examsPerFolder ?? versionCount)
    );
    return {
      id: raw.id,
      name: (raw.name ?? '').trim() || 'Plantilla sin nombre',
      description: (raw.description ?? '').trim(),
      kind: 'exam',
      builtIn: Boolean(raw.builtIn),
      createdAt: raw.createdAt || now,
      updatedAt: raw.updatedAt || now,
      cover,
      questions: Array.isArray(raw.questions) ? deepClone(raw.questions) : [],
      exportSettings: {
        versionCount,
        examsPerFolder,
        optionCount: raw.exportSettings?.optionCount === 5 ? 5 : 4,
        paperSize: raw.exportSettings?.paperSize === 'a4' ? 'a4' : 'letter',
        seed: raw.exportSettings?.seed || generateRandomSeed(),
        showOptionsOnExam: raw.exportSettings?.showOptionsOnExam ?? true,
      },
    };
  }
  return {
    id: raw.id,
    name: (raw.name ?? '').trim() || 'Carátula sin nombre',
    description: (raw.description ?? '').trim(),
    kind: 'cover',
    builtIn: Boolean(raw.builtIn),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now,
    cover,
  };
}

export function loadUserTemplates(): Template[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Template[])
      .filter((t) => t && typeof t.id === 'string' && (t.kind === 'exam' || t.kind === 'cover'))
      .map((t) => ({ ...normalizeTemplate(t), builtIn: false }));
  } catch {
    return [];
  }
}

export function saveUserTemplates(templates: Template[]): void {
  const clean = templates.map((t) => ({ ...t, builtIn: false }));
  localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(clean));
}

export function clearAllTemplates(): void {
  localStorage.removeItem(TEMPLATES_STORAGE_KEY);
}

/* -------------------------------------------------------------------------- */
/* Built-in starter templates (separate from user's empty Exams gallery)      */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Helpers to build clean 20-question built-in exam templates                 */
/* -------------------------------------------------------------------------- */

function properFrac(nLabel: string, dLabel: string, minN = 2, maxN = 8, maxD = 12) {
  const num = createSlotNode(nLabel, { min: minN, max: maxN, allowZero: false });
  const den = createSlotNode(dLabel, { min: minN + 1, max: maxD, allowZero: false });
  if (num.type === 'slot') {
    num.config.relations.push({ op: '<', targetType: 'slot', targetSlotId: den.id });
  }
  return { id: makeTplId('fr'), type: 'fraction' as const, num: [num], den: [den] };
}

function mkPresetQ(
  id: string,
  statement: string,
  expression: Question['expression'],
  opts: Partial<Question> = {}
): Question {
  return {
    ...createBlankQuestion(),
    id,
    statement,
    expression,
    points: opts.points ?? 1,
    workSpaceLines: opts.workSpaceLines ?? 2,
    answerMode: opts.answerMode ?? 'auto',
    ...opts,
  };
}

function buildPresetExamAlgebra(): ExamTemplate {
  const baseCover = createBlankCover();
  baseCover.institution = 'Departamento de Matemáticas';
  baseCover.title = 'Parcial de Fracciones y Álgebra';
  baseCover.subtitle = 'Aritmética racional, potencias y ecuaciones lineales';
  baseCover.duration = '90 min';
  baseCover.style = 'academic';
  baseCover.typography = {
    institution: { font: 'garamond', sizePt: 11, align: 'center', bold: true },
    title: { font: 'garamond', sizePt: 30, align: 'center', bold: true },
    subtitle: { font: 'garamond', sizePt: 14, align: 'center', bold: false },
    instructions: { font: 'serif', sizePt: 10.5, align: 'left', bold: false },
  };

  const questions: Question[] = [
    // Sección I: Suma y resta de fracciones propias (6)
    mkPresetQ(
      'preset_alg_q01',
      'Calcula y simplifica la suma de fracciones:',
      [
        properFrac('A', 'B'),
        { id: 'alg_op01', type: 'op', symbol: '+' },
        properFrac('C', 'D', 2, 7, 11),
      ],
      { sectionTitle: 'Sección I — Suma y resta de fracciones', points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q02',
      'Resuelve la suma de fracciones propias:',
      [
        properFrac('A', 'B', 2, 6, 10),
        { id: 'alg_op02', type: 'op', symbol: '+' },
        properFrac('C', 'D', 2, 8, 12),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q03',
      'Efectúa la resta de fracciones y simplifica:',
      [
        createFractionNode([]),
        { id: 'alg_op03', type: 'op', symbol: '−' },
        properFrac('C', 'D', 2, 5, 9),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q04',
      'Calcula el resultado reducido:',
      [
        properFrac('A', 'B', 2, 7, 12),
        { id: 'alg_op04', type: 'op', symbol: '+' },
        properFrac('C', 'D', 2, 6, 10),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q05',
      'Obtén la diferencia simplificada:',
      [
        properFrac('A', 'B', 3, 9, 12),
        { id: 'alg_op05', type: 'op', symbol: '−' },
        properFrac('C', 'D', 2, 5, 10),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q06',
      'Suma las tres fracciones y reduce el resultado:',
      [
        properFrac('A', 'B', 2, 5, 9),
        { id: 'alg_op06a', type: 'op', symbol: '+' },
        properFrac('C', 'D', 2, 5, 8),
        { id: 'alg_op06b', type: 'op', symbol: '+' },
        properFrac('E', 'F', 2, 4, 7),
      ],
      {
        points: 3,
        workSpaceLines: 4,
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Espere la indicación para continuar.',
      }
    ),

    // Sección II: Producto y división de fracciones (5)
    mkPresetQ(
      'preset_alg_q07',
      'Multiplica y reduce a su mínima expresión:',
      [
        properFrac('A', 'B', 2, 9, 11),
        { id: 'alg_op07', type: 'op', symbol: '×' },
        properFrac('C', 'D', 2, 8, 12),
      ],
      { sectionTitle: 'Sección II — Producto y división de fracciones', points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q08',
      'Calcula el cociente entre fracciones:',
      [
        properFrac('A', 'B', 2, 8, 12),
        { id: 'alg_op08', type: 'op', symbol: '÷' },
        properFrac('C', 'D', 2, 7, 10),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q09',
      'Determina el producto simplificado:',
      [
        createSlotNode('K', { min: 2, max: 9, allowZero: false }),
        { id: 'alg_op09', type: 'op', symbol: '×' },
        properFrac('A', 'B', 2, 7, 12),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q10',
      'Divide y expresa el resultado como fracción irreducible:',
      [
        createFractionNode([]),
        { id: 'alg_op10', type: 'op', symbol: '÷' },
        createSlotNode('M', { min: 2, max: 8, allowZero: false }),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q11',
      'Resuelve la operación combinada de fracciones:',
      [
        {
          id: 'alg_p11',
          type: 'parens',
          style: '()',
          content: [
            properFrac('A', 'B', 2, 5, 9),
            { id: 'alg_op11a', type: 'op', symbol: '+' },
            properFrac('C', 'D', 2, 5, 8),
          ],
        },
        { id: 'alg_op11b', type: 'op', symbol: '×' },
        properFrac('E', 'F', 2, 6, 9),
      ],
      {
        points: 3,
        workSpaceLines: 4,
        stopAfter: true,
        stopMessage: 'Fin de la Sección II. Espere la indicación para continuar.',
      }
    ),

    // Sección III: Aritmética y potencias combinadas (4)
    mkPresetQ(
      'preset_alg_q12',
      'Evalúa la operación aritmética:',
      [
        createSlotNode('A', { min: 6, max: 19, allowZero: false }),
        { id: 'alg_op12a', type: 'op', symbol: '×' },
        createSlotNode('B', { min: 2, max: 9, allowZero: false }),
        { id: 'alg_op12b', type: 'op', symbol: '−' },
        createSlotNode('C', { min: 3, max: 15, allowZero: false }),
      ],
      { sectionTitle: 'Sección III — Aritmética y potencias', points: 2, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_alg_q13',
      'Calcula el valor numérico de la potencia:',
      [
        {
          id: 'alg_pw13',
          type: 'power',
          base: [createSlotNode('A', { min: 2, max: 8, allowZero: false })],
          exp: [{ id: 'alg_e13', type: 'number', value: '2' }],
        },
        { id: 'alg_op13', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 4, max: 18, allowZero: false }),
      ],
      { points: 2, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_alg_q14',
      'Resuelve respetando la jerarquía de operaciones:',
      [
        {
          id: 'alg_p14',
          type: 'parens',
          style: '()',
          content: [
            createSlotNode('A', { min: 4, max: 14, allowZero: false }),
            { id: 'alg_op14a', type: 'op', symbol: '+' },
            createSlotNode('B', { min: 3, max: 12, allowZero: false }),
          ],
        },
        { id: 'alg_op14b', type: 'op', symbol: '×' },
        createSlotNode('C', { min: 2, max: 9, allowZero: false }),
      ],
      { points: 2, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_alg_q15',
      'Calcula la diferencia de cuadrados:',
      [
        {
          id: 'alg_pw15a',
          type: 'power',
          base: [createSlotNode('A', { min: 6, max: 12, allowZero: false })],
          exp: [{ id: 'alg_e15a', type: 'number', value: '2' }],
        },
        { id: 'alg_op15', type: 'op', symbol: '−' },
        {
          id: 'alg_pw15b',
          type: 'power',
          base: [createSlotNode('B', { min: 2, max: 5, allowZero: false })],
          exp: [{ id: 'alg_e15b', type: 'number', value: '2' }],
        },
      ],
      {
        points: 2,
        workSpaceLines: 3,
        stopAfter: true,
        stopMessage: 'Fin de la Sección III. Espere la indicación para continuar.',
      }
    ),

    // Sección IV: Ecuaciones lineales con x fija (5)
    mkPresetQ(
      'preset_alg_q16',
      'Despeja el valor exacto de x:',
      [
        createSlotNode('K', { min: 2, max: 9, allowZero: false }),
        { id: 'alg_vx16', type: 'var', symbol: 'x' },
        { id: 'alg_op16', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 2, max: 15, allowZero: false }),
        { id: 'alg_eq16', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 16, max: 40, allowZero: false }),
      ],
      { sectionTitle: 'Sección IV — Ecuaciones lineales', points: 3, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q17',
      'Resuelve la ecuación lineal para x:',
      [
        createSlotNode('A', { min: 2, max: 8, allowZero: false }),
        { id: 'alg_vx17', type: 'var', symbol: 'x' },
        { id: 'alg_op17', type: 'op', symbol: '−' },
        createSlotNode('B', { min: 3, max: 14, allowZero: false }),
        { id: 'alg_eq17', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 15, max: 36, allowZero: false }),
      ],
      { points: 3, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_alg_q18',
      'Encuentra el valor de x en la siguiente igualdad:',
      [
        createSlotNode('A', { min: 5, max: 9, allowZero: false }),
        { id: 'alg_vx18a', type: 'var', symbol: 'x' },
        { id: 'alg_op18', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 2, max: 12, allowZero: false }),
        { id: 'alg_eq18', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 2, max: 4, allowZero: false }),
        { id: 'alg_vx18b', type: 'var', symbol: 'x' },
        { id: 'alg_op18b', type: 'op', symbol: '+' },
        createSlotNode('D', { min: 14, max: 35, allowZero: false }),
      ],
      { points: 3, workSpaceLines: 4 }
    ),
    mkPresetQ(
      'preset_alg_q19',
      'Halla el valor de x:',
      [
        createSlotNode('K', { min: 2, max: 7, allowZero: false }),
        {
          id: 'alg_p19',
          type: 'parens',
          style: '()',
          content: [
            { id: 'alg_vx19', type: 'var', symbol: 'x' },
            { id: 'alg_op19', type: 'op', symbol: '+' },
            createSlotNode('B', { min: 2, max: 9, allowZero: false }),
          ],
        },
        { id: 'alg_eq19', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 20, max: 55, allowZero: false }),
      ],
      { points: 3, workSpaceLines: 4 }
    ),
    mkPresetQ(
      'preset_alg_q20',
      'Despeja la incógnita x y expresa como fracción irreducible si aplica:',
      [
        createSlotNode('A', { min: 3, max: 11, allowZero: false }),
        { id: 'alg_vx20', type: 'var', symbol: 'x' },
        { id: 'alg_op20', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 4, max: 18, allowZero: false }),
        { id: 'alg_eq20', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 22, max: 60, allowZero: false }),
      ],
      { points: 3, workSpaceLines: 4 }
    ),
  ];

  return {
    id: 'builtin_exam_algebra',
    name: 'Parcial de Fracciones y Álgebra',
    description:
      '20 reactivos en 4 secciones con cortes DETÉNGASE: fracciones propias, operaciones combinadas y ecuaciones lineales con x fija.',
    kind: 'exam',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover: baseCover,
    questions,
    exportSettings: {
      versionCount: 10,
      examsPerFolder: 5,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'ALGBRA',
      showOptionsOnExam: true,
    },
  };
}

function makePolyDerivative(
  id: string,
  statement: string,
  terms: Array<{ label: string; min: number; max: number; power: number; op?: '+' | '−' }>,
  opts: Partial<Question> = {}
): Question {
  const expr: Question['expression'] = [];
  terms.forEach((t, idx) => {
    if (idx > 0) {
      expr.push({ id: `${id}_op_${idx}`, type: 'op', symbol: t.op ?? '+' });
    }
    expr.push(createSlotNode(t.label, { min: t.min, max: t.max, allowZero: false }));
    if (t.power === 1) {
      expr.push({ id: `${id}_x_${idx}`, type: 'var', symbol: 'x' });
    } else if (t.power > 1) {
      expr.push({
        id: `${id}_pw_${idx}`,
        type: 'power',
        base: [{ id: `${id}_x_${idx}`, type: 'var', symbol: 'x' }],
        exp: [{ id: `${id}_e_${idx}`, type: 'number', value: String(t.power) }],
      });
    }
  });
  const der = createDerivativeNode('first');
  if (der.type === 'derivative') {
    der.expr = expr;
  }
  return mkPresetQ(id, statement, [der], { points: 2, workSpaceLines: 3, ...opts });
}

function makeDefIntegral(
  id: string,
  statement: string,
  upperMax: number,
  coeffMin: number,
  coeffMax: number,
  power: number,
  opts: Partial<Question> = {}
): Question {
  const defInt = createIntegralNode(true, []);
  if (defInt.type === 'integral') {
    defInt.lower = [{ id: `${id}_lo`, type: 'number', value: '0' }];
    defInt.upper = [createSlotNode('U', { min: 2, max: upperMax, allowZero: false })];
    defInt.integrand = [
      createSlotNode('K', { min: coeffMin, max: coeffMax, allowZero: false }),
      ...(power === 1
        ? [{ id: `${id}_x`, type: 'var' as const, symbol: 'x' }]
        : [
            {
              id: `${id}_pw`,
              type: 'power' as const,
              base: [{ id: `${id}_x`, type: 'var' as const, symbol: 'x' }],
              exp: [{ id: `${id}_e`, type: 'number' as const, value: String(power) }],
            },
          ]),
    ];
  }
  return mkPresetQ(id, statement, [defInt], { points: 3, workSpaceLines: 4, ...opts });
}

function makeIndefIntegral(
  id: string,
  statement: string,
  coeffMin: number,
  coeffMax: number,
  power: number,
  opts: Partial<Question> = {}
): Question {
  const intNode = createIntegralNode(false, []);
  if (intNode.type === 'integral') {
    intNode.integrand = [
      createSlotNode('A', { min: coeffMin, max: coeffMax, allowZero: false }),
      ...(power === 1
        ? [{ id: `${id}_x`, type: 'var' as const, symbol: 'x' }]
        : [
            {
              id: `${id}_pw`,
              type: 'power' as const,
              base: [{ id: `${id}_x`, type: 'var' as const, symbol: 'x' }],
              exp: [{ id: `${id}_e`, type: 'number' as const, value: String(power) }],
            },
          ]),
    ];
  }
  return mkPresetQ(id, statement, [intNode], { points: 3, workSpaceLines: 3, ...opts });
}

function makeSumQuestion(
  id: string,
  statement: string,
  upperMin: number,
  upperMax: number,
  coeffMin: number,
  coeffMax: number,
  opts: Partial<Question> = {}
): Question {
  const sum = createSumNode('sum');
  if (sum.type === 'sum') {
    sum.lower = [{ id: `${id}_lo`, type: 'number', value: '1' }];
    sum.upper = [createSlotNode('N', { min: upperMin, max: upperMax, allowZero: false })];
    sum.term = [
      createSlotNode('M', { min: coeffMin, max: coeffMax, allowZero: false }),
      { id: `${id}_i`, type: 'var', symbol: 'i' },
    ];
  }
  return mkPresetQ(id, statement, [sum], { points: 3, workSpaceLines: 3, ...opts });
}

function buildPresetExamCalculus(): ExamTemplate {
  const baseCover = createBlankCover();
  baseCover.institution = 'Facultad de Ciencias';
  baseCover.title = 'Evaluación de Cálculo I';
  baseCover.subtitle = 'Derivadas, integrales, sumatorias y factoriales';
  baseCover.duration = '100 min';
  baseCover.style = 'editorial';
  baseCover.typography = {
    institution: { font: 'montserrat', sizePt: 10, align: 'left', bold: true },
    title: { font: 'playfair', sizePt: 30, align: 'left', bold: true },
    subtitle: { font: 'inter', sizePt: 13.5, align: 'left', bold: false },
    instructions: { font: 'serif', sizePt: 10, align: 'left', bold: false },
  };

  const questions: Question[] = [
    // Sección I: Derivación simbólica (6)
    makePolyDerivative(
      'preset_calc_q01',
      'Obtén la primera derivada respecto a x:',
      [
        { label: 'A', min: 2, max: 7, power: 2 },
        { label: 'B', min: 2, max: 9, power: 1 },
      ],
      { sectionTitle: 'Sección I — Derivación' }
    ),
    makePolyDerivative('preset_calc_q02', 'Deriva la función polinómica respecto a x:', [
      { label: 'A', min: 2, max: 6, power: 3 },
      { label: 'B', min: 2, max: 8, power: 1, op: '−' },
    ]),
    makePolyDerivative('preset_calc_q03', 'Determina f′(x) para la siguiente expresión:', [
      { label: 'A', min: 2, max: 5, power: 4 },
      { label: 'B', min: 2, max: 9, power: 2 },
    ]),
    makePolyDerivative('preset_calc_q04', 'Calcula la primera derivada:', [
      { label: 'A', min: 2, max: 8, power: 3 },
      { label: 'B', min: 2, max: 7, power: 2 },
      { label: 'C', min: 2, max: 12, power: 0, op: '−' },
    ]),
    makePolyDerivative('preset_calc_q05', 'Deriva término a término respecto a x:', [
      { label: 'A', min: 2, max: 9, power: 2 },
      { label: 'B', min: 2, max: 11, power: 1, op: '−' },
      { label: 'C', min: 2, max: 15, power: 0 },
    ]),
    makePolyDerivative(
      'preset_calc_q06',
      'Halla la derivada de cuarto grado respecto a x:',
      [
        { label: 'A', min: 2, max: 5, power: 4 },
        { label: 'B', min: 2, max: 6, power: 3, op: '−' },
        { label: 'C', min: 2, max: 9, power: 1 },
      ],
      {
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Espere la indicación para continuar.',
      }
    ),

    // Sección II: Integrales definidas (6)
    makeDefIntegral(
      'preset_calc_q07',
      'Evalúa la integral definida:',
      5,
      2,
      6,
      2,
      { sectionTitle: 'Sección II — Integrales definidas' }
    ),
    makeDefIntegral('preset_calc_q08', 'Calcula el valor exacto de la integral:', 6, 2, 8, 1),
    makeDefIntegral('preset_calc_q09', 'Determina el área bajo la curva:', 4, 2, 5, 3),
    makeDefIntegral('preset_calc_q10', 'Resuelve la integral definida en el intervalo indicado:', 7, 2, 6, 1),
    makeDefIntegral('preset_calc_q11', 'Evalúa numéricamente la integral:', 5, 3, 9, 2),
    makeDefIntegral(
      'preset_calc_q12',
      'Calcula el valor exacto de la integral cúbica:',
      3,
      2,
      6,
      3,
      {
        stopAfter: true,
        stopMessage: 'Fin de la Sección II. Espere la indicación para continuar.',
      }
    ),

    // Sección III: Integrales indefinidas (4)
    makeIndefIntegral(
      'preset_calc_q13',
      'Encuentra la integral indefinida (omite + C al elegir opción):',
      2,
      8,
      2,
      { sectionTitle: 'Sección III — Integrales indefinidas' }
    ),
    makeIndefIntegral('preset_calc_q14', 'Obtén una antiderivada respecto a x:', 2, 10, 1),
    makeIndefIntegral('preset_calc_q15', 'Calcula la integral indefinida:', 2, 6, 3),
    makeIndefIntegral(
      'preset_calc_q16',
      'Determina la primitiva del término polinómico:',
      2,
      7,
      4,
      {
        stopAfter: true,
        stopMessage: 'Fin de la Sección III. Espere la indicación para continuar.',
      }
    ),

    // Sección IV: Sumatorias y factoriales (4)
    makeSumQuestion(
      'preset_calc_q17',
      'Calcula el valor de la sumatoria:',
      4,
      9,
      2,
      5,
      { sectionTitle: 'Sección IV — Notación sigma y factoriales' }
    ),
    makeSumQuestion('preset_calc_q18', 'Evalúa la siguiente suma aritmética:', 5, 10, 2, 6),
    mkPresetQ(
      'preset_calc_q19',
      'Calcula el valor del factorial indicado:',
      [
        {
          id: 'calc_fac19',
          type: 'factorial',
          content: [createSlotNode('N', { min: 3, max: 6, allowZero: false })],
        },
      ],
      { points: 2, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_calc_q20',
      'Evalúa la suma de un término lineal y un factorial:',
      [
        {
          id: 'calc_fac20',
          type: 'factorial',
          content: [createSlotNode('N', { min: 3, max: 5, allowZero: false })],
        },
        { id: 'calc_op20', type: 'op', symbol: '+' },
        createSlotNode('K', { min: 6, max: 19, allowZero: false }),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
  ];

  return {
    id: 'builtin_exam_calculus',
    name: 'Evaluación de Cálculo I',
    description:
      '20 reactivos en 4 secciones con cortes DETÉNGASE: derivadas, integrales definidas e indefinidas, sumatorias y factoriales.',
    kind: 'exam',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover: baseCover,
    questions,
    exportSettings: {
      versionCount: 8,
      examsPerFolder: 4,
      optionCount: 5,
      paperSize: 'letter',
      seed: 'CALCU1',
      showOptionsOnExam: true,
    },
  };
}

function buildPresetExamMixedOpen(): ExamTemplate {
  const baseCover = createBlankCover();
  baseCover.institution = 'Academia de Ciencias Exactas';
  baseCover.title = 'Examen Diagnóstico Mixto';
  baseCover.subtitle = 'Opción múltiple y preguntas abiertas de desarrollo';
  baseCover.duration = '90 min';
  baseCover.style = 'minimal';
  baseCover.typography = {
    institution: { font: 'americantypewriter', sizePt: 10, align: 'left', bold: true },
    title: { font: 'americantypewriter', sizePt: 25, align: 'left', bold: true },
    subtitle: { font: 'serif', sizePt: 13, align: 'left', bold: false },
    instructions: { font: 'serif', sizePt: 10, align: 'left', bold: false },
  };

  const questions: Question[] = [
    // Sección I: Aritmética en rango 6–19 (6)
    mkPresetQ(
      'preset_mix_q01',
      'Resuelve la operación aritmética:',
      [
        createSlotNode('A', { min: 6, max: 19, allowZero: false }),
        { id: 'mix_op01a', type: 'op', symbol: '×' },
        createSlotNode('B', { min: 2, max: 12, allowZero: false }),
        { id: 'mix_op01b', type: 'op', symbol: '−' },
        createSlotNode('C', { min: 3, max: 14, allowZero: false }),
      ],
      { sectionTitle: 'Sección I — Cálculo aritmético', points: 1, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_mix_q02',
      'Calcula el resultado de la suma y multiplicación:',
      [
        createSlotNode('A', { min: 6, max: 19, allowZero: false }),
        { id: 'mix_op02a', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 6, max: 19, allowZero: false }),
        { id: 'mix_op02b', type: 'op', symbol: '×' },
        createSlotNode('C', { min: 2, max: 7, allowZero: false }),
      ],
      { points: 1, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_mix_q03',
      'Evalúa la siguiente expresión con paréntesis:',
      [
        {
          id: 'mix_p03',
          type: 'parens',
          style: '()',
          content: [
            createSlotNode('A', { min: 6, max: 19, allowZero: false }),
            { id: 'mix_op03a', type: 'op', symbol: '−' },
            createSlotNode('B', { min: 2, max: 5, allowZero: false }),
          ],
        },
        { id: 'mix_op03b', type: 'op', symbol: '×' },
        createSlotNode('C', { min: 2, max: 9, allowZero: false }),
      ],
      { points: 1, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_mix_q04',
      'Calcula la suma de tres números:',
      [
        createSlotNode('A', { min: 6, max: 19, allowZero: false }),
        { id: 'mix_op04a', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 6, max: 19, allowZero: false }),
        { id: 'mix_op04b', type: 'op', symbol: '+' },
        createSlotNode('C', { min: 6, max: 19, allowZero: false }),
      ],
      { points: 1, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_mix_q05',
      'Determina el producto:',
      [
        createSlotNode('A', { min: 6, max: 19, allowZero: false }),
        { id: 'mix_op05', type: 'op', symbol: '×' },
        createSlotNode('B', { min: 6, max: 14, allowZero: false }),
      ],
      { points: 1, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_mix_q06',
      'Resuelve la combinación de resta y potencia:',
      [
        {
          id: 'mix_pw06',
          type: 'power',
          base: [createSlotNode('A', { min: 4, max: 11, allowZero: false })],
          exp: [{ id: 'mix_e06', type: 'number', value: '2' }],
        },
        { id: 'mix_op06', type: 'op', symbol: '−' },
        createSlotNode('B', { min: 6, max: 19, allowZero: false }),
      ],
      {
        points: 2,
        workSpaceLines: 2,
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Espere la indicación para continuar.',
      }
    ),

    // Sección II: Fracciones y raíces (6)
    mkPresetQ(
      'preset_mix_q07',
      'Suma las fracciones propias y simplifica:',
      [
        properFrac('A', 'B', 2, 7, 11),
        { id: 'mix_op07', type: 'op', symbol: '+' },
        properFrac('C', 'D', 2, 6, 10),
      ],
      { sectionTitle: 'Sección II — Fracciones y potencias', points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_mix_q08',
      'Resta las fracciones y reduce a su mínima expresión:',
      [
        properFrac('A', 'B', 3, 8, 12),
        { id: 'mix_op08', type: 'op', symbol: '−' },
        properFrac('C', 'D', 2, 5, 9),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_mix_q09',
      'Multiplica las fracciones propias:',
      [
        properFrac('A', 'B', 2, 8, 11),
        { id: 'mix_op09', type: 'op', symbol: '×' },
        properFrac('C', 'D', 2, 7, 10),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_mix_q10',
      'Divide las fracciones y simplifica:',
      [
        properFrac('A', 'B', 2, 6, 9),
        { id: 'mix_op10', type: 'op', symbol: '÷' },
        properFrac('C', 'D', 2, 5, 8),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_mix_q11',
      'Calcula el cubo de un entero:',
      [
        {
          id: 'mix_pw11',
          type: 'power',
          base: [createSlotNode('A', { min: 2, max: 6, allowZero: false })],
          exp: [{ id: 'mix_e11', type: 'number', value: '3' }],
        },
      ],
      { points: 2, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'preset_mix_q12',
      'Calcula el factorial indicado:',
      [
        {
          id: 'mix_fac12',
          type: 'factorial',
          content: [createSlotNode('N', { min: 3, max: 5, allowZero: false })],
        },
      ],
      {
        points: 2,
        workSpaceLines: 2,
        stopAfter: true,
        stopMessage: 'Fin de la Sección II. Espere la indicación para continuar.',
      }
    ),

    // Sección III: Ecuaciones y sumatorias (4)
    mkPresetQ(
      'preset_mix_q13',
      'Despeja el valor de x:',
      [
        createSlotNode('A', { min: 2, max: 8, allowZero: false }),
        { id: 'mix_vx13', type: 'var', symbol: 'x' },
        { id: 'mix_op13', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 2, max: 12, allowZero: false }),
        { id: 'mix_eq13', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 15, max: 40, allowZero: false }),
      ],
      { sectionTitle: 'Sección III — Álgebra y sumatorias', points: 2, workSpaceLines: 3 }
    ),
    mkPresetQ(
      'preset_mix_q14',
      'Resuelve para x:',
      [
        createSlotNode('A', { min: 2, max: 9, allowZero: false }),
        { id: 'mix_vx14', type: 'var', symbol: 'x' },
        { id: 'mix_op14', type: 'op', symbol: '−' },
        createSlotNode('B', { min: 3, max: 12, allowZero: false }),
        { id: 'mix_eq14', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 16, max: 45, allowZero: false }),
      ],
      { points: 2, workSpaceLines: 3 }
    ),
    makeSumQuestion('preset_mix_q15', 'Calcula la siguiente sumatoria:', 4, 8, 2, 5, {
      points: 2,
      workSpaceLines: 3,
    }),
    makePolyDerivative(
      'preset_mix_q16',
      'Obtén la primera derivada respecto a x:',
      [
        { label: 'A', min: 2, max: 6, power: 2 },
        { label: 'B', min: 2, max: 9, power: 1 },
      ],
      {
        points: 2,
        workSpaceLines: 3,
        stopAfter: true,
        stopMessage: 'Fin de la Sección III. Espere la indicación para continuar.',
      }
    ),

    // Sección IV: Preguntas abiertas para revisión manual (4)
    mkPresetQ(
      'preset_mix_q17',
      'Explica con tus palabras la relación geométrica entre x e y en la siguiente ecuación y propone un par ordenado válido:',
      [
        createSlotNode('A', { min: 2, max: 8, allowZero: false }),
        { id: 'mix_vx17', type: 'var', symbol: 'x' },
        { id: 'mix_op17', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 2, max: 8, allowZero: false }),
        { id: 'mix_vy17', type: 'var', symbol: 'y' },
        { id: 'mix_eq17', type: 'op', symbol: '=' },
        createSlotNode('K', { min: 12, max: 30, allowZero: false }),
      ],
      {
        sectionTitle: 'Sección IV — Preguntas abiertas',
        points: 3,
        workSpaceLines: 5,
        answerMode: 'open',
        teacherNote:
          'Verificar que el par ordenado (x, y) satisfaga la ecuación y que describa una recta en el plano.',
      }
    ),
    mkPresetQ(
      'preset_mix_q18',
      'Describe un problema cotidiano que se pueda modelar con la siguiente ecuación lineal e indica qué representa x:',
      [
        createSlotNode('A', { min: 2, max: 7, allowZero: false }),
        { id: 'mix_vx18', type: 'var', symbol: 'x' },
        { id: 'mix_op18', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 6, max: 19, allowZero: false }),
        { id: 'mix_eq18', type: 'op', symbol: '=' },
        createSlotNode('C', { min: 25, max: 60, allowZero: false }),
      ],
      {
        points: 3,
        workSpaceLines: 5,
        answerMode: 'open',
        teacherNote: 'Validar coherencia entre el enunciado propuesto y los coeficientes de la ecuación.',
      }
    ),
    mkPresetQ(
      'preset_mix_q19',
      'Justifica paso a paso por qué al sumar dos fracciones con distinto denominador no se suman los denominadores:',
      [
        properFrac('A', 'B', 2, 6, 9),
        { id: 'mix_op19', type: 'op', symbol: '+' },
        properFrac('C', 'D', 2, 6, 10),
      ],
      {
        points: 3,
        workSpaceLines: 5,
        answerMode: 'open',
        teacherNote: 'Debe mencionar denominador común o fracciones equivalentes con un ejemplo correcto.',
      }
    ),
    mkPresetQ(
      'preset_mix_q20',
      'Interpreta el significado del símbolo de derivada en el contexto de la razón de cambio de una magnitud física:',
      [
        createSlotNode('A', { min: 2, max: 6, allowZero: false }),
        {
          id: 'mix_pw20',
          type: 'power',
          base: [{ id: 'mix_vt20', type: 'var', symbol: 't' }],
          exp: [{ id: 'mix_e20', type: 'number', value: '2' }],
        },
        { id: 'mix_op20', type: 'op', symbol: '+' },
        createSlotNode('B', { min: 3, max: 9, allowZero: false }),
        { id: 'mix_vt20b', type: 'var', symbol: 't' },
      ],
      {
        points: 3,
        workSpaceLines: 5,
        answerMode: 'open',
        teacherNote: 'Buscar mención a velocidad instantánea o pendiente de la recta tangente.',
      }
    ),
  ];

  return {
    id: 'builtin_exam_mixed',
    name: 'Diagnóstico Mixto (con Abierta)',
    description:
      '20 reactivos (16 automáticos con rangos 6–19 y 4 preguntas abiertas) ideales para probar la barra de progreso en revisión manual.',
    kind: 'exam',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover: baseCover,
    questions,
    exportSettings: {
      versionCount: 5,
      examsPerFolder: 5,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'DIAG26',
      showOptionsOnExam: true,
    },
  };
}

function buildPresetCovers(): CoverTemplate[] {
  const mk = (
    id: string,
    name: string,
    description: string,
    coverPatch: Partial<CoverConfig>
  ): CoverTemplate => ({
    id,
    name,
    description,
    kind: 'cover',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover: normalizeCover(coverPatch),
  });

  return [
    mk(
      'builtin_cover_academic',
      'Clásica Académica',
      'Marco doble formal con tipografía EB Garamond centrada, ideal para exámenes finales.',
      {
        institution: 'Instituto Superior de Ciencias',
        title: 'Examen Final',
        subtitle: 'Evaluación integral del semestre',
        duration: '90 min',
        style: 'academic',
        typography: {
          institution: { font: 'cinzel', sizePt: 11, align: 'center', bold: true },
          title: { font: 'garamond', sizePt: 34, align: 'center', bold: true },
          subtitle: { font: 'garamond', sizePt: 15, align: 'center', bold: false },
          instructions: { font: 'serif', sizePt: 10.5, align: 'left', bold: false },
        },
      }
    ),
    mk(
      'builtin_cover_editorial',
      'Editorial Moderna',
      'Franja lateral azul marino con contraste entre Montserrat y Playfair Display.',
      {
        institution: 'Facultad de Ingeniería',
        title: 'Evaluación Parcial',
        subtitle: 'Resolución analítica y modelado',
        duration: '60 min',
        style: 'editorial',
        typography: {
          institution: { font: 'montserrat', sizePt: 9.5, align: 'left', bold: true },
          title: { font: 'playfair', sizePt: 32, align: 'left', bold: true },
          subtitle: { font: 'inter', sizePt: 14, align: 'left', bold: false },
          instructions: { font: 'inter', sizePt: 10, align: 'left', bold: false },
        },
      }
    ),
    mk(
      'builtin_cover_typewriter',
      'Máquina de Escribir',
      'Estilo clásico de taller con American Typewriter y línea minimalista superior.',
      {
        institution: 'Laboratorio de Matemáticas',
        title: 'Prueba de Práctica',
        subtitle: 'Ejercicios estructurados',
        duration: '50 min',
        style: 'minimal',
        typography: {
          institution: { font: 'americantypewriter', sizePt: 10, align: 'left', bold: false },
          title: { font: 'americantypewriter', sizePt: 26, align: 'left', bold: true },
          subtitle: { font: 'spacemono', sizePt: 12, align: 'left', bold: false },
          instructions: { font: 'americantypewriter', sizePt: 9.5, align: 'left', bold: false },
        },
      }
    ),
    mk(
      'builtin_cover_swiss',
      'Minimalista Suiza',
      'Jerarquía limpia sin ornamentos con Plus Jakarta Sans alineada a la izquierda.',
      {
        institution: 'Centro Educativo Atenea',
        title: 'Control Semanal',
        subtitle: 'Pensamiento cuantitativo',
        duration: '40 min',
        style: 'minimal',
        typography: {
          institution: { font: 'sans', sizePt: 9.5, align: 'left', bold: true },
          title: { font: 'sans', sizePt: 30, align: 'left', bold: true },
          subtitle: { font: 'sans', sizePt: 13.5, align: 'left', bold: false },
          instructions: { font: 'sans', sizePt: 10, align: 'left', bold: false },
        },
      }
    ),
  ];
}

export const BUILT_IN_TEMPLATES: Template[] = [
  buildPresetExamAlgebra(),
  buildPresetExamCalculus(),
  buildPresetExamMixedOpen(),
  ...buildPresetCovers(),
];

/* -------------------------------------------------------------------------- */
/* Pure template builders & instantiation                                     */
/* -------------------------------------------------------------------------- */

export function createBlankTemplate(kind: TemplateKind, name?: string): Template {
  const now = new Date().toISOString();
  const baseCover = createBlankCover();
  baseCover.title = kind === 'cover' ? 'Diseño de carátula' : 'Examen desde plantilla';
  baseCover.typography = createDefaultCoverTypography();

  if (kind === 'exam') {
    return {
      id: makeTplId('tpl'),
      name: (name ?? '').trim() || 'Nueva plantilla de examen',
      description: '',
      kind: 'exam',
      builtIn: false,
      createdAt: now,
      updatedAt: now,
      cover: baseCover,
      questions: [],
      exportSettings: {
        versionCount: 5,
        examsPerFolder: 5,
        optionCount: 4,
        paperSize: 'letter',
        seed: generateRandomSeed(),
        showOptionsOnExam: true,
      },
    };
  }
  return {
    id: makeTplId('tpl'),
    name: (name ?? '').trim() || 'Nuevo diseño de carátula',
    description: '',
    kind: 'cover',
    builtIn: false,
    createdAt: now,
    updatedAt: now,
    cover: baseCover,
  };
}

export function createTemplateFromExam(
  exam: Exam,
  name: string,
  description: string,
  kind: TemplateKind
): Template {
  const now = new Date().toISOString();
  const coverClone = deepClone(normalizeCover(exam.cover));
  if (kind === 'exam') {
    return {
      id: makeTplId('tpl'),
      name: name.trim() || exam.cover.title.trim() || 'Plantilla de examen',
      description: description.trim(),
      kind: 'exam',
      builtIn: false,
      createdAt: now,
      updatedAt: now,
      cover: coverClone,
      questions: deepClone(exam.questions),
      exportSettings: deepClone(exam.exportSettings),
    };
  }
  return {
    id: makeTplId('tpl'),
    name: name.trim() || exam.cover.title.trim() || 'Diseño de carátula',
    description: description.trim(),
    kind: 'cover',
    builtIn: false,
    createdAt: now,
    updatedAt: now,
    cover: coverClone,
  };
}

export function duplicateTemplate(source: Template): Template {
  const now = new Date().toISOString();
  const cloned = deepClone(source);
  cloned.id = makeTplId('tpl');
  cloned.builtIn = false;
  cloned.name = `${source.name} (copia)`;
  cloned.createdAt = now;
  cloned.updatedAt = now;
  return cloned;
}

/**
 * Instantiates a fresh Exam from any ExamTemplate or CoverTemplate without
 * ever mutating the original template. Always assigns a new exam ID and seed.
 */
export function instantiateExamFromTemplate(template: Template): Exam {
  const fresh = createBlankExam();
  fresh.cover = deepClone(normalizeCover(template.cover));
  fresh.exportSettings.seed = generateRandomSeed();

  if (template.kind === 'exam') {
    fresh.questions = deepClone(template.questions);
    fresh.exportSettings = {
      ...deepClone(template.exportSettings),
      seed: generateRandomSeed(),
    };
  }

  return fresh;
}

/**
 * Applies a CoverTemplate's visual layout, typography, logos, instructions, and
 * student fields onto an existing exam while preserving all its questions and seed.
 */
export function applyCoverTemplateToExam(exam: Exam, template: Template): Exam {
  const tplCover = deepClone(normalizeCover(template.cover));
  const keepTitle =
    exam.cover.title.trim().length > 0 && exam.cover.title.trim() !== 'Nuevo examen'
      ? exam.cover.title
      : tplCover.title;
  const keepAuthor = exam.cover.author.trim().length > 0 ? exam.cover.author : tplCover.author;
  const keepSubtitle =
    exam.cover.subtitle.trim().length > 0 ? exam.cover.subtitle : tplCover.subtitle;
  const keepInstitution =
    exam.cover.institution.trim().length > 0 ? exam.cover.institution : tplCover.institution;

  return {
    ...exam,
    updatedAt: new Date().toISOString(),
    cover: {
      ...tplCover,
      title: keepTitle,
      subtitle: keepSubtitle,
      institution: keepInstitution,
      author: keepAuthor,
      duration: exam.cover.duration || tplCover.duration,
      totalScoreLabel: exam.cover.totalScoreLabel || tplCover.totalScoreLabel,
    },
  };
}
