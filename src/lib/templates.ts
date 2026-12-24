import type {
  CoverConfig,
  CoverTemplate,
  Exam,
  ExamSubjectMode,
  ExamTemplate,
  FigureMetricId,
  FigureParamConfig,
  FigureUnit,
  GeometryFigureId,
  Question,
  QuestionGraph,
  Template,
  TemplateKind,
} from '../types/exam';
import {
  createDefaultCoverTypography,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from './coverStyle';
import { createDefaultQuestionFigure } from './geometryCatalog';
import { deriveGraphSyncFromExpression } from './graphLink';
import { createDefaultPdfDesign, normalizePdfDesign } from './pdfDesign';
import {
  createBlankCover,
  createBlankExam,
  createBlankQuestion,
  normalizeQuestion,
  normalizeSubjectMode,
} from './storage';
import {
  createDerivativeNode,
  createFractionNode,
  createIntegralNode,
  createSlotNode,
  createSumNode,
  createSystemNode,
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
    const subjectMode = normalizeSubjectMode(raw.subjectMode);
    const subjectName =
      typeof raw.subjectName === 'string' && raw.subjectName.trim()
        ? raw.subjectName.trim()
        : subjectMode === 'math'
          ? 'Matemáticas'
          : subjectMode === 'other'
            ? 'Materia específica'
            : 'Multidisciplinario';
    return {
      id: raw.id,
      name: (raw.name ?? '').trim() || 'Plantilla sin nombre',
      description: (raw.description ?? '').trim(),
      kind: 'exam',
      subjectMode,
      subjectName,
      builtIn: Boolean(raw.builtIn),
      createdAt: raw.createdAt || now,
      updatedAt: raw.updatedAt || now,
      cover,
      questions: Array.isArray(raw.questions) ? deepClone(raw.questions).map(normalizeQuestion) : [],
      exportSettings: {
        versionCount,
        examsPerFolder,
        optionCount: raw.exportSettings?.optionCount === 5 ? 5 : 4,
        paperSize: raw.exportSettings?.paperSize === 'a4' ? 'a4' : 'letter',
        seed: raw.exportSettings?.seed || generateRandomSeed(),
        showOptionsOnExam: raw.exportSettings?.showOptionsOnExam ?? true,
      },
      pdfDesign: normalizePdfDesign(raw.pdfDesign),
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
    subjectMode: 'math',
    subjectName: 'Matemáticas',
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
    subjectMode: 'math',
    subjectName: 'Matemáticas',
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
    subjectMode: 'math',
    subjectName: 'Matemáticas',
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
    mk(
      'builtin_cover_geometry',
      'Cuaderno de Geometría',
      'Estilo académico en Cinzel y Source Serif pensado para exámenes de áreas, volúmenes y trazos.',
      {
        institution: 'Departamento de Geometría',
        title: 'Evaluación de Geometría',
        subtitle: 'Figuras planas, cuerpos 3D y medidas',
        duration: '80 min',
        style: 'academic',
        typography: {
          institution: { font: 'cinzel', sizePt: 11, align: 'center', bold: true },
          title: { font: 'cinzel', sizePt: 28, align: 'center', bold: true },
          subtitle: { font: 'serif', sizePt: 13.5, align: 'center', bold: false },
          instructions: { font: 'serif', sizePt: 10.5, align: 'left', bold: false },
        },
        extraTexts: [
          {
            id: 'geo_ext_1',
            text: 'Figuras con relleno blanco · Escala ilustrativa · Usa π según se indique',
            position: 'footer',
            style: { font: 'serif', sizePt: 9, align: 'center', bold: false },
          },
        ],
      }
    ),
    mk(
      'builtin_cover_technical',
      'Plano Técnico',
      'Estética limpia en JetBrains Mono e Inter ideal para cálculo gráfico y sistemas lineales.',
      {
        institution: 'Laboratorio de Cálculo y Álgebra',
        title: 'Taller Gráfico Evaluado',
        subtitle: 'Gráficas cartesianas, derivadas e integrales',
        duration: '90 min',
        style: 'minimal',
        typography: {
          institution: { font: 'jetbrains', sizePt: 9.5, align: 'left', bold: true },
          title: { font: 'inter', sizePt: 30, align: 'left', bold: true },
          subtitle: { font: 'jetbrains', sizePt: 12, align: 'left', bold: false },
          instructions: { font: 'inter', sizePt: 10, align: 'left', bold: false },
        },
        extraTexts: [
          {
            id: 'tech_ext_1',
            text: 'Cada gráfica está vinculada a los datos de su operación',
            position: 'footer',
            style: { font: 'jetbrains', sizePt: 8.5, align: 'left', bold: false },
          },
        ],
      }
    ),
    mk(
      'builtin_cover_diploma',
      'Diploma Académico',
      'Marco solemne con rombo central y tipografía Cinzel y Playfair para evaluaciones generales.',
      {
        institution: 'Colegio Humanístico y Científico',
        title: 'Evaluación General',
        subtitle: 'Comprensión lectora, humanidades y razonamiento',
        duration: '90 min',
        style: 'academic',
        typography: {
          institution: { font: 'cinzel', sizePt: 10.5, align: 'center', bold: true },
          title: { font: 'playfair', sizePt: 33, align: 'center', bold: true },
          subtitle: { font: 'serif', sizePt: 13.5, align: 'center', bold: false },
          instructions: { font: 'serif', sizePt: 10, align: 'left', bold: false },
        },
      }
    ),
    mk(
      'builtin_cover_magazine',
      'Revista Editorial',
      'Franja doble moderna con titular Serif contrastado y diseño ideal para exámenes mixtos.',
      {
        institution: 'Coordinación Académica',
        title: 'Examen Multidisciplinario',
        subtitle: 'Lectura crítica, ciencias y resolución de problemas',
        duration: '75 min',
        style: 'editorial',
        typography: {
          institution: { font: 'raleway', sizePt: 10, align: 'left', bold: true },
          title: { font: 'serifa', sizePt: 30, align: 'left', bold: true },
          subtitle: { font: 'inter', sizePt: 13.5, align: 'left', bold: false },
          instructions: { font: 'inter', sizePt: 10, align: 'left', bold: false },
        },
      }
    ),
  ];
}

/* -------------------------------------------------------------------------- */
/* New built-in exam presets showcasing figures, linked graphs & systems      */
/* -------------------------------------------------------------------------- */

function makeFigureQuestion(
  id: string,
  statement: string,
  figureId: GeometryFigureId,
  evaluateMetric: FigureMetricId,
  unit: FigureUnit,
  paramConfigs: Record<string, FigureParamConfig>,
  opts: Partial<Question> & { piMode?: 'decimal' | 'exactPi'; caption?: string; size?: 'sm' | 'md' | 'lg' } = {}
): Question {
  const { piMode, caption, size, ...qOpts } = opts;
  const fig = createDefaultQuestionFigure(figureId, {
    size: size ?? 'md',
    align: 'center',
    caption: caption ?? '',
    showLabels: true,
    shaded: false,
  });
  fig.evaluateMetric = evaluateMetric;
  fig.unit = unit;
  fig.paramConfigs = paramConfigs;
  if (piMode) fig.piMode = piMode;
  return mkPresetQ(id, statement, [], {
    points: 2,
    workSpaceLines: 3,
    answerMode: 'auto',
    figure: fig,
    ...qOpts,
  });
}

function attachLinkedGraph(
  q: Question,
  overrides: Partial<Pick<QuestionGraph, 'size' | 'align' | 'caption'>> & {
    tangentX0?: number;
  } = {}
): Question {
  const synced = deriveGraphSyncFromExpression(q.expression);
  if (!synced) return q;
  const graph: QuestionGraph = {
    ...synced.graph,
    size: overrides.size ?? 'sm',
    align: overrides.align ?? 'center',
    ...(overrides.caption ? { caption: overrides.caption } : {}),
    ...(overrides.tangentX0 !== undefined && synced.graph.tangentLine
      ? { tangentLine: { ...synced.graph.tangentLine, x0: overrides.tangentX0 } }
      : {}),
  };
  return { ...q, graph };
}

function makeBoundedDefIntegral(
  id: string,
  statement: string,
  opts: {
    fixedLower?: number;
    lowerMin?: number;
    lowerMax?: number;
    upperMin?: number;
    upperMax?: number;
    coeffMin?: number;
    coeffMax?: number;
    fixedCoeff?: number;
    power?: number;
    addConstant?: boolean;
  } & Partial<Question> = {}
): Question {
  const {
    fixedLower,
    lowerMin = 0,
    lowerMax = 3,
    upperMin = 2,
    upperMax = 6,
    coeffMin = 2,
    coeffMax = 6,
    fixedCoeff,
    power = 2,
    addConstant = false,
    ...qOpts
  } = opts;
  const defInt = createIntegralNode(true, []);
  if (defInt.type === 'integral') {
    const lowSlot =
      fixedLower !== undefined
        ? null
        : createSlotNode('A', { min: lowerMin, max: lowerMax, allowZero: lowerMin === 0 });
    const upSlot = createSlotNode('B', { min: upperMin, max: upperMax, allowZero: false });
    if (lowSlot && lowSlot.type === 'slot') {
      lowSlot.config.relations.push({ op: '<', targetType: 'slot', targetSlotId: upSlot.id });
    }
    defInt.lower =
      fixedLower !== undefined
        ? [{ id: `${id}_lo`, type: 'number', value: String(fixedLower) }]
        : [lowSlot!];
    defInt.upper = [upSlot];
    const coeffNode =
      fixedCoeff !== undefined
        ? { id: `${id}_k`, type: 'number' as const, value: String(fixedCoeff) }
        : createSlotNode('C', { min: coeffMin, max: coeffMax, allowZero: false });
    const varTerm =
      power === 1
        ? [{ id: `${id}_x`, type: 'var' as const, symbol: 'x' }]
        : [
            {
              id: `${id}_pw`,
              type: 'power' as const,
              base: [{ id: `${id}_x`, type: 'var' as const, symbol: 'x' }],
              exp: [{ id: `${id}_e`, type: 'number' as const, value: String(power) }],
            },
          ];
    defInt.integrand = [
      coeffNode,
      ...varTerm,
      ...(addConstant
        ? [
            { id: `${id}_plus`, type: 'op' as const, symbol: '+' as const },
            createSlotNode('D', { min: 2, max: 6, allowZero: false }),
          ]
        : []),
    ];
  }
  return mkPresetQ(id, statement, [defInt], { points: 3, workSpaceLines: 4, ...qOpts });
}

function makeNonSingularSystem2x2(
  id: string,
  statement: string,
  opts: Partial<Question> = {}
): Question {
  const sys = createSystemNode(2, [], false);
  if (sys.type === 'system') {
    const A = createSlotNode('A', { min: 2, max: 5, allowZero: false });
    const B = createSlotNode('B', { min: 2, max: 5, allowZero: false });
    const C = createSlotNode('C', { min: 6, max: 18, allowZero: false });
    const D = createSlotNode('D', { min: 2, max: 6, allowZero: false });
    const E = createSlotNode('E', { min: 2, max: 5, allowZero: false });
    const F = createSlotNode('F', { min: 2, max: 12, allowZero: false });
    sys.eq1 = [
      A,
      { id: `${id}_x1`, type: 'var', symbol: 'x' },
      { id: `${id}_op1`, type: 'op', symbol: '+' },
      B,
      { id: `${id}_y1`, type: 'var', symbol: 'y' },
      { id: `${id}_eq1`, type: 'op', symbol: '=' },
      C,
    ];
    sys.eq2 = [
      D,
      { id: `${id}_x2`, type: 'var', symbol: 'x' },
      { id: `${id}_op2`, type: 'op', symbol: '−' },
      E,
      { id: `${id}_y2`, type: 'var', symbol: 'y' },
      { id: `${id}_eq2`, type: 'op', symbol: '=' },
      F,
    ];
  }
  return mkPresetQ(id, statement, [sys], { points: 3, workSpaceLines: 4, ...opts });
}

function buildPresetExamGeometry(): ExamTemplate {
  const cover = normalizeCover({
    institution: 'Departamento de Geometría',
    title: 'Geometría 2D y 3D',
    subtitle: 'Áreas, perímetros y volúmenes con figuras aleatorias',
    duration: '80 min',
    style: 'academic',
    typography: {
      institution: { font: 'cinzel', sizePt: 11, align: 'center', bold: true },
      title: { font: 'cinzel', sizePt: 28, align: 'center', bold: true },
      subtitle: { font: 'serif', sizePt: 13.5, align: 'center', bold: false },
      instructions: { font: 'serif', sizePt: 10.5, align: 'left', bold: false },
    },
    extraTexts: [
      {
        id: 'geom_tpl_note',
        text: 'Las figuras tienen relleno blanco y cambian sus medidas automáticamente en cada versión.',
        position: 'footer',
        style: { font: 'serif', sizePt: 8.5, align: 'center', bold: false },
      },
    ],
  });

  const questions: Question[] = [
    // Sección I: Figuras planas (6)
    makeFigureQuestion(
      'preset_geo_q01',
      'Calcula el área del cuadrado mostrado:',
      'square',
      'area',
      'cm',
      { l: { mode: 'random', min: 4, max: 14, parity: 'any' } },
      { sectionTitle: 'Sección I — Figuras planas (áreas y perímetros)' }
    ),
    makeFigureQuestion(
      'preset_geo_q02',
      'Determina el perímetro del rectángulo:',
      'rectangle',
      'perimeter',
      'm',
      {
        b: { mode: 'random', min: 6, max: 18, parity: 'any' },
        h: { mode: 'random', min: 3, max: 12, parity: 'any' },
      }
    ),
    makeFigureQuestion(
      'preset_geo_q03',
      'Calcula el área del triángulo con base y altura indicadas:',
      'triangle',
      'area',
      'cm',
      {
        b: { mode: 'random', min: 4, max: 16, parity: 'even' },
        h: { mode: 'random', min: 3, max: 13, parity: 'any' },
      }
    ),
    makeFigureQuestion(
      'preset_geo_q04',
      'Encuentra el área del paralelogramo:',
      'parallelogram',
      'area',
      'cm',
      {
        b: { mode: 'random', min: 5, max: 15, parity: 'any' },
        h: { mode: 'random', min: 3, max: 10, parity: 'any' },
        a: { mode: 'random', min: 4, max: 12, parity: 'any' },
      }
    ),
    makeFigureQuestion(
      'preset_geo_q05',
      'Halla el área del trapecio mostrado:',
      'trapezoid',
      'area',
      'cm',
      {
        B: { mode: 'random', min: 10, max: 20, parity: 'even' },
        b: { mode: 'random', min: 4, max: 8, parity: 'even' },
        h: { mode: 'random', min: 4, max: 10, parity: 'any' },
      }
    ),
    makeFigureQuestion(
      'preset_geo_q06',
      'Calcula el área del rombo a partir de sus diagonales:',
      'rhombus',
      'area',
      'cm',
      {
        D: { mode: 'random', min: 10, max: 22, parity: 'even' },
        d: { mode: 'random', min: 4, max: 8, parity: 'even' },
      },
      {
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Espera la indicación antes de continuar.',
      }
    ),

    // Sección II: Círculos, Pitágoras y polígonos regulares (5)
    makeFigureQuestion(
      'preset_geo_q07',
      'Calcula la longitud de la hipotenusa c del triángulo rectángulo:',
      'right-triangle',
      'hypotenuse',
      'cm',
      {
        b: { mode: 'random', allowedValues: [3, 6, 9, 12] },
        h: { mode: 'random', allowedValues: [4, 8, 12, 16] },
      },
      { sectionTitle: 'Sección II — Círculos, Pitágoras y polígonos regulares' }
    ),
    makeFigureQuestion(
      'preset_geo_q08',
      'Calcula el área del círculo en términos exactos de π:',
      'circle',
      'area',
      'cm',
      { r: { mode: 'random', min: 3, max: 12, parity: 'any' } },
      { piMode: 'exactPi' }
    ),
    makeFigureQuestion(
      'preset_geo_q09',
      'Determina el perímetro (circunferencia) del círculo:',
      'circle',
      'perimeter',
      'm',
      { r: { mode: 'random', min: 4, max: 15, parity: 'any' } },
      { piMode: 'decimal' }
    ),
    makeFigureQuestion(
      'preset_geo_q10',
      'Calcula el área del sector circular (en términos de π):',
      'sector',
      'area',
      'cm',
      {
        r: { mode: 'random', allowedValues: [6, 8, 10, 12] },
        theta: { mode: 'random', allowedValues: [60, 90, 120, 180] },
      },
      { piMode: 'exactPi' }
    ),
    makeFigureQuestion(
      'preset_geo_q11',
      'Determina el perímetro del hexágono regular mostrado:',
      'regular-hexagon',
      'perimeter',
      'cm',
      {
        l: { mode: 'random', min: 3, max: 12, parity: 'any' },
        a: { mode: 'random', min: 3, max: 10, parity: 'any' },
      },
      {
        stopAfter: true,
        stopMessage: 'Fin de la Sección II. Continúa únicamente cuando se te indique.',
      }
    ),

    // Sección III: Cuerpos 3D — Volúmenes (5)
    makeFigureQuestion(
      'preset_geo_q12',
      'Calcula el volumen del cubo:',
      'cube',
      'volume',
      'cm',
      { a: { mode: 'random', min: 2, max: 9, parity: 'any' } },
      { sectionTitle: 'Sección III — Cuerpos 3D (volúmenes)', points: 3 }
    ),
    makeFigureQuestion(
      'preset_geo_q13',
      'Halla el volumen del prisma rectangular:',
      'rectangular-prism',
      'volume',
      'cm',
      {
        l: { mode: 'random', min: 4, max: 12, parity: 'any' },
        w: { mode: 'random', min: 3, max: 8, parity: 'any' },
        h: { mode: 'random', min: 3, max: 9, parity: 'any' },
      },
      { points: 3 }
    ),
    makeFigureQuestion(
      'preset_geo_q14',
      'Calcula el volumen del prisma triangular:',
      'triangular-prism',
      'volume',
      'cm',
      {
        b: { mode: 'random', min: 4, max: 10, parity: 'even' },
        h: { mode: 'random', min: 3, max: 8, parity: 'any' },
        L: { mode: 'random', min: 5, max: 14, parity: 'any' },
      },
      { points: 3 }
    ),
    makeFigureQuestion(
      'preset_geo_q15',
      'Calcula el volumen del cilindro (en términos de π):',
      'cylinder',
      'volume',
      'cm',
      {
        r: { mode: 'random', min: 2, max: 8, parity: 'any' },
        h: { mode: 'random', min: 4, max: 12, parity: 'any' },
      },
      { points: 3, piMode: 'exactPi' }
    ),
    makeFigureQuestion(
      'preset_geo_q16',
      'Determina el volumen del cono (en términos de π):',
      'cone',
      'volume',
      'cm',
      {
        r: { mode: 'random', allowedValues: [3, 6, 9] },
        h: { mode: 'random', min: 4, max: 12, parity: 'any' },
      },
      {
        points: 3,
        piMode: 'exactPi',
        stopAfter: true,
        stopMessage: 'Fin de la Sección III. Prepárate para la última sección.',
      }
    ),

    // Sección IV: Esferas, pirámides y áreas totales (4)
    makeFigureQuestion(
      'preset_geo_q17',
      'Calcula el área superficial de la esfera (en términos de π):',
      'sphere',
      'surfaceArea',
      'cm',
      { r: { mode: 'random', min: 2, max: 9, parity: 'any' } },
      { sectionTitle: 'Sección IV — Esferas, pirámides y áreas totales', points: 3, piMode: 'exactPi' }
    ),
    makeFigureQuestion(
      'preset_geo_q18',
      'Calcula el volumen de la semiesfera (en términos de π):',
      'hemisphere',
      'volume',
      'cm',
      { r: { mode: 'random', allowedValues: [3, 6, 9] } },
      { points: 3, piMode: 'exactPi' }
    ),
    makeFigureQuestion(
      'preset_geo_q19',
      'Determina el volumen de la pirámide cuadrangular:',
      'square-pyramid',
      'volume',
      'cm',
      {
        b: { mode: 'random', allowedValues: [3, 6, 9, 12] },
        h: { mode: 'random', min: 4, max: 12, parity: 'any' },
      },
      { points: 3 }
    ),
    makeFigureQuestion(
      'preset_geo_q20',
      'Calcula el área total del cubo mostrado:',
      'cube',
      'surfaceArea',
      'm',
      { a: { mode: 'random', min: 3, max: 10, parity: 'any' } },
      { points: 3 }
    ),
  ];

  return {
    id: 'builtin_exam_geometry',
    name: 'Geometría 2D y 3D (Áreas y Volúmenes)',
    description:
      '20 reactivos con figuras simples de relleno blanco, medidas aleatorias en cm/m y evaluación automática por fórmula.',
    kind: 'exam',
    subjectMode: 'math',
    subjectName: 'Matemáticas',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover,
    questions,
    exportSettings: {
      versionCount: 6,
      examsPerFolder: 6,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'GEOM26',
      showOptionsOnExam: true,
    },
  };
}

function buildPresetExamCalculusGraphs(): ExamTemplate {
  const cover = normalizeCover({
    institution: 'Laboratorio de Cálculo y Álgebra',
    title: 'Cálculo Visual con Gráficas',
    subtitle: 'Derivadas, integrales y sistemas con gráficas vinculadas',
    duration: '100 min',
    style: 'minimal',
    typography: {
      institution: { font: 'jetbrains', sizePt: 9.5, align: 'left', bold: true },
      title: { font: 'inter', sizePt: 30, align: 'left', bold: true },
      subtitle: { font: 'jetbrains', sizePt: 12, align: 'left', bold: false },
      instructions: { font: 'inter', sizePt: 10, align: 'left', bold: false },
    },
    extraTexts: [
      {
        id: 'cg_tpl_note',
        text: 'Cada gráfica se genera automáticamente con los valores exactos de la operación a su derecha.',
        position: 'footer',
        style: { font: 'jetbrains', sizePt: 8.5, align: 'left', bold: false },
      },
    ],
  });

  const questions: Question[] = [
    // Sección I: Derivadas con gráfica y tangente vinculada (5)
    attachLinkedGraph(
      makePolyDerivative(
        'preset_cg_q01',
        'Observa la gráfica y obtén la primera derivada respecto a x:',
        [
          { label: 'A', min: 2, max: 5, power: 2 },
          { label: 'B', min: 2, max: 6, power: 1, op: '+' },
        ],
        { sectionTitle: 'Sección I — Derivadas y rectas tangentes' }
      ),
      { tangentX0: 1 }
    ),
    attachLinkedGraph(
      makePolyDerivative(
        'preset_cg_q02',
        'Con apoyo de la curva, deriva f(x) respecto a x:',
        [
          { label: 'A', min: 2, max: 5, power: 2 },
          { label: 'B', min: 2, max: 7, power: 1, op: '−' },
        ]
      ),
      { tangentX0: 1 }
    ),
    attachLinkedGraph(
      makePolyDerivative(
        'preset_cg_q03',
        'Halla la derivada de la función cúbica mostrada:',
        [
          { label: 'A', min: 2, max: 4, power: 3 },
          { label: 'B', min: 2, max: 6, power: 1, op: '−' },
        ]
      ),
      { tangentX0: 1 }
    ),
    attachLinkedGraph(
      makePolyDerivative(
        'preset_cg_q04',
        'Determina f′(x) para la parábola graficada:',
        [
          { label: 'A', min: 2, max: 6, power: 2 },
          { label: 'B', min: 2, max: 5, power: 1, op: '+' },
          { label: 'C', min: 2, max: 8, power: 0, op: '−' },
        ]
      ),
      { tangentX0: 0 }
    ),
    attachLinkedGraph(
      makePolyDerivative(
        'preset_cg_q05',
        'Calcula la primera derivada de la siguiente función:',
        [
          { label: 'A', min: 2, max: 5, power: 3 },
          { label: 'B', min: 2, max: 4, power: 2, op: '+' },
        ],
        {
          stopAfter: true,
          stopMessage: 'Fin de la Sección I. Espera la indicación para continuar.',
        }
      ),
      { tangentX0: 1 }
    ),

    // Sección II: Integrales definidas con área sombreada vinculada (6)
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_cg_q06',
        'Evalúa la integral definida representada por el área sombreada:',
        {
          sectionTitle: 'Sección II — Integrales definidas y área bajo la curva',
          fixedLower: 0,
          upperMin: 2,
          upperMax: 5,
          coeffMin: 2,
          coeffMax: 6,
          power: 2,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_cg_q07',
        'Calcula el área sombreada bajo la recta:',
        {
          fixedLower: 0,
          upperMin: 3,
          upperMax: 7,
          coeffMin: 2,
          coeffMax: 5,
          power: 1,
          addConstant: true,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_cg_q08',
        'Determina el valor exacto de la integral en el intervalo [A, B]:',
        {
          lowerMin: 2,
          lowerMax: 3,
          upperMin: 4,
          upperMax: 6,
          coeffMin: 2,
          coeffMax: 4,
          power: 1,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_cg_q09',
        'Evalúa la integral cúbica indicada en la gráfica:',
        {
          fixedLower: 0,
          upperMin: 2,
          upperMax: 4,
          fixedCoeff: 2,
          power: 3,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_cg_q10',
        'Calcula el área bajo la curva con límite inferior fijo en 2:',
        {
          fixedLower: 2,
          upperMin: 4,
          upperMax: 6,
          coeffMin: 2,
          coeffMax: 5,
          power: 1,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_cg_q11',
        'Obtén el valor exacto de la integral cuadrática sombreada:',
        {
          fixedLower: 0,
          upperMin: 2,
          upperMax: 5,
          fixedCoeff: 3,
          power: 2,
          stopAfter: true,
          stopMessage: 'Fin de la Sección II. Espera la indicación para continuar.',
        }
      ),
      { size: 'md' }
    ),

    // Sección III: Sistemas 2×2 con gráfica de intersección (5)
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_cg_q12',
        'Resuelve el sistema lineal mostrado junto con sus dos rectas:',
        { sectionTitle: 'Sección III — Sistemas 2×2 en el plano cartesiano' }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_cg_q13',
        'Encuentra el punto de intersección (x, y) del sistema:'
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_cg_q14',
        'Determina la solución exacta del siguiente sistema de ecuaciones:'
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_cg_q15',
        'Halla los valores de x e y donde se cruzan L₁ y L₂:'
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_cg_q16',
        'Resuelve gráfica y algebraicamente el sistema lineal:',
        {
          stopAfter: true,
          stopMessage: 'Fin de la Sección III. Continúa cuando se indique.',
        }
      ),
      { size: 'md' }
    ),

    // Sección IV: Integrales indefinidas con gráfica del integrando (4)
    attachLinkedGraph(
      makeIndefIntegral(
        'preset_cg_q17',
        'A partir del integrando graficado, obtén su primitiva (sin + C):',
        2,
        6,
        2,
        { sectionTitle: 'Sección IV — Antiderivadas con apoyo visual' }
      )
    ),
    attachLinkedGraph(
      makeIndefIntegral(
        'preset_cg_q18',
        'Calcula la integral indefinida de la función mostrada:',
        2,
        8,
        1
      )
    ),
    attachLinkedGraph(
      makeIndefIntegral(
        'preset_cg_q19',
        'Determina una antiderivada respecto a x:',
        2,
        5,
        3
      )
    ),
    attachLinkedGraph(
      makeIndefIntegral(
        'preset_cg_q20',
        'Encuentra la integral indefinida correspondiente a la curva:',
        3,
        9,
        2
      )
    ),
  ];

  return {
    id: 'builtin_exam_calculus_graphs',
    name: 'Cálculo Visual con Gráficas Vinculadas',
    description:
      '20 reactivos con gráficas cartesianas vinculadas a la izquierda y la operación a la derecha: derivadas, integrales sombreadas y sistemas 2×2.',
    kind: 'exam',
    subjectMode: 'math',
    subjectName: 'Matemáticas',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover,
    questions,
    exportSettings: {
      versionCount: 6,
      examsPerFolder: 6,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'GRAF26',
      showOptionsOnExam: true,
    },
  };
}

function buildPresetExamSystemsIntegrated(): ExamTemplate {
  const cover = normalizeCover({
    institution: 'Academia de Ciencias Exactas',
    title: 'Evaluación Integradora',
    subtitle: 'Sistemas lineales, geometría 2D/3D y cálculo gráfico',
    duration: '110 min',
    style: 'editorial',
    typography: {
      institution: { font: 'montserrat', sizePt: 9.5, align: 'left', bold: true },
      title: { font: 'playfair', sizePt: 30, align: 'left', bold: true },
      subtitle: { font: 'inter', sizePt: 13.5, align: 'left', bold: false },
      instructions: { font: 'inter', sizePt: 10, align: 'left', bold: false },
    },
  });

  const questions: Question[] = [
    // Sección I: Sistemas 2×2 con gráfica (6)
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_int_q01',
        'Resuelve el sistema 2×2 y verifica en el plano:',
        { sectionTitle: 'Sección I — Sistemas 2×2 con gráfica vinculada' }
      )
    ),
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_int_q02',
        'Encuentra las coordenadas de intersección:'
      )
    ),
    attachLinkedGraph(
      makeNonSingularSystem2x2(
        'preset_int_q03',
        'Determina la solución exacta (x, y):'
      )
    ),
    mkPresetQ(
      'preset_int_q04',
      'Resuelve el sistema lineal de tres ecuaciones (3×3):',
      [createSystemNode(3, [])],
      { points: 4, workSpaceLines: 6 }
    ),
    mkPresetQ(
      'preset_int_q05',
      'Halla el valor exacto de (x, y, z) en el sistema:',
      [createSystemNode(3, [])],
      { points: 4, workSpaceLines: 6 }
    ),
    mkPresetQ(
      'preset_int_q06',
      'Resuelve el siguiente sistema 3×3 y reduce fracciones si aplica:',
      [createSystemNode(3, [])],
      {
        points: 4,
        workSpaceLines: 6,
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Espera la indicación para continuar.',
      }
    ),

    // Sección II: Geometría 2D y 3D aleatoria (5)
    makeFigureQuestion(
      'preset_int_q07',
      'Calcula el área del rectángulo con las medidas indicadas:',
      'rectangle',
      'area',
      'cm',
      {
        b: { mode: 'random', min: 5, max: 16, parity: 'any' },
        h: { mode: 'random', min: 3, max: 11, parity: 'any' },
      },
      { sectionTitle: 'Sección II — Geometría 2D y 3D aplicada' }
    ),
    makeFigureQuestion(
      'preset_int_q08',
      'Halla la hipotenusa del triángulo rectángulo:',
      'right-triangle',
      'hypotenuse',
      'm',
      {
        b: { mode: 'random', allowedValues: [3, 6, 9, 12] },
        h: { mode: 'random', allowedValues: [4, 8, 12, 16] },
      }
    ),
    makeFigureQuestion(
      'preset_int_q09',
      'Calcula el volumen del cilindro (en términos de π):',
      'cylinder',
      'volume',
      'cm',
      {
        r: { mode: 'random', min: 2, max: 8, parity: 'any' },
        h: { mode: 'random', min: 4, max: 12, parity: 'any' },
      },
      { points: 3, piMode: 'exactPi' }
    ),
    makeFigureQuestion(
      'preset_int_q10',
      'Determina el área lateral del cilindro:',
      'cylinder',
      'lateralArea',
      'cm',
      {
        r: { mode: 'random', min: 2, max: 7, parity: 'any' },
        h: { mode: 'random', min: 4, max: 11, parity: 'any' },
      },
      { points: 3, piMode: 'decimal' }
    ),
    makeFigureQuestion(
      'preset_int_q11',
      'Calcula el volumen del prisma rectangular:',
      'rectangular-prism',
      'volume',
      'm',
      {
        l: { mode: 'random', min: 4, max: 12, parity: 'any' },
        w: { mode: 'random', min: 3, max: 9, parity: 'any' },
        h: { mode: 'random', min: 2, max: 8, parity: 'any' },
      },
      {
        points: 3,
        stopAfter: true,
        stopMessage: 'Fin de la Sección II. Espera la indicación para continuar.',
      }
    ),

    // Sección III: Integrales definidas con gráfica vinculada (5)
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_int_q12',
        'Evalúa la integral definida mostrada junto con su área:',
        {
          sectionTitle: 'Sección III — Integrales definidas con gráfica',
          fixedLower: 0,
          upperMin: 2,
          upperMax: 5,
          coeffMin: 2,
          coeffMax: 6,
          power: 2,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_int_q13',
        'Calcula el área sombreada bajo la curva lineal:',
        {
          fixedLower: 0,
          upperMin: 3,
          upperMax: 6,
          coeffMin: 2,
          coeffMax: 5,
          power: 1,
          addConstant: true,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_int_q14',
        'Evalúa la integral en el intervalo [A, B]:',
        {
          lowerMin: 2,
          lowerMax: 3,
          upperMin: 4,
          upperMax: 6,
          coeffMin: 2,
          coeffMax: 4,
          power: 1,
        }
      ),
      { size: 'md' }
    ),
    attachLinkedGraph(
      makePolyDerivative(
        'preset_int_q15',
        'Deriva la función cuya curva se muestra a la izquierda:',
        [
          { label: 'A', min: 2, max: 5, power: 2 },
          { label: 'B', min: 2, max: 6, power: 1, op: '+' },
        ]
      )
    ),
    attachLinkedGraph(
      makePolyDerivative(
        'preset_int_q16',
        'Determina la derivada f′(x) de la función cúbica:',
        [
          { label: 'A', min: 2, max: 4, power: 3 },
          { label: 'B', min: 2, max: 5, power: 1, op: '−' },
        ],
        {
          stopAfter: true,
          stopMessage: 'Fin de la Sección III. Continúa con los retos abiertos.',
        }
      )
    ),

    // Sección IV: Retos mixtos y desarrollo abierto (4)
    makeFigureQuestion(
      'preset_int_q17',
      'Calcula el volumen del cono (en términos de π):',
      'cone',
      'volume',
      'cm',
      {
        r: { mode: 'random', allowedValues: [3, 6, 9] },
        h: { mode: 'random', min: 4, max: 12, parity: 'any' },
      },
      { sectionTitle: 'Sección IV — Retos integradores y desarrollo abierto', points: 3, piMode: 'exactPi' }
    ),
    makeFigureQuestion(
      'preset_int_q18',
      'Calcula el volumen de la esfera (en términos de π):',
      'sphere',
      'volume',
      'cm',
      { r: { mode: 'random', allowedValues: [3, 6, 9] } },
      { points: 3, piMode: 'exactPi' }
    ),
    attachLinkedGraph(
      makeBoundedDefIntegral(
        'preset_int_q19',
        'Pregunta abierta: explica cómo se obtiene el área sombreada y escribe el procedimiento completo:',
        {
          fixedLower: 0,
          upperMin: 2,
          upperMax: 5,
          coeffMin: 2,
          coeffMax: 5,
          power: 2,
          answerMode: 'open',
          points: 4,
          workSpaceLines: 5,
          teacherNote: 'Evaluar correcta antiderivada y evaluación en los límites.',
        }
      ),
      { size: 'md' }
    ),
    makeFigureQuestion(
      'preset_int_q20',
      'Pregunta abierta: describe la fórmula del área total del cilindro y sustituye paso a paso:',
      'cylinder',
      'surfaceArea',
      'cm',
      {
        r: { mode: 'random', min: 2, max: 8, parity: 'any' },
        h: { mode: 'random', min: 4, max: 12, parity: 'any' },
      },
      {
        answerMode: 'open',
        points: 4,
        workSpaceLines: 5,
        teacherNote: 'A_total = 2πr² + 2πrh = 2πr(r + h).',
      }
    ),
  ];

  return {
    id: 'builtin_exam_systems_integrated',
    name: 'Sistemas, Geometría y Cálculo Integrado',
    description:
      '20 reactivos que combinan sistemas 2×2 con gráficas vinculadas, sistemas 3×3, figuras 2D/3D aleatorias, integrales y 2 retos abiertos.',
    kind: 'exam',
    subjectMode: 'math',
    subjectName: 'Matemáticas',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover,
    questions,
    exportSettings: {
      versionCount: 6,
      examsPerFolder: 6,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'INTG26',
      showOptionsOnExam: true,
    },
  };
}

function mkManualQ(
  id: string,
  statement: string,
  options: [string, string, string?, string?],
  correct: 'A' | 'B' | 'C' | 'D',
  opts: Partial<Question> = {}
): Question {
  return mkPresetQ(id, statement, [], {
    answerMode: 'manual',
    manualCorrect: correct,
    manualOptions: [
      { letter: 'A', text: options[0] ?? '' },
      { letter: 'B', text: options[1] ?? '' },
      { letter: 'C', text: options[2] ?? '' },
      { letter: 'D', text: options[3] ?? '' },
      { letter: 'E', text: '' },
    ],
    points: opts.points ?? 1,
    workSpaceLines: opts.workSpaceLines ?? 0,
    ...opts,
  });
}

function buildPresetExamMultidisciplinary(): ExamTemplate {
  const cover = createBlankCover();
  cover.institution = 'Coordinación Académica Multidisciplinaria';
  cover.title = 'Evaluación Multidisciplinaria Mixta';
  cover.subtitle = 'Lectura crítica, historia, ciencias naturales y matemáticas';
  cover.duration = '90 min';
  cover.style = 'editorial';
  cover.typography = {
    institution: { font: 'raleway', sizePt: 10, align: 'left', bold: true },
    title: { font: 'playfair', sizePt: 30, align: 'left', bold: true },
    subtitle: { font: 'inter', sizePt: 13.5, align: 'left', bold: false },
    instructions: { font: 'inter', sizePt: 10, align: 'left', bold: false },
  };
  cover.instructions =
    'Este examen reúne reactivos de distintas materias. Lee los textos base antes de responder y marca tus opciones en la hoja de alveolos; las preguntas abiertas se responden en los renglones correspondientes.';

  const passage1 =
    'Desde mediados del siglo XX, las ciudades comenzaron a diseñar corredores verdes urbanos para conectar parques aislados mediante franjas de vegetación nativa. Además de reducir el efecto de isla de calor hasta en 3 °C durante el verano, estos corredores funcionan como refugios biológicos que permiten el desplazamiento seguro de aves e insectos polinizadores.';

  const passage2 =
    'La imprenta de tipos móviles perfeccionada en Europa hacia 1450 transformó el costo de copiar libros. Al estandarizar textos en lenguas vernáculas, facilitó que tratados científicos, mapas y debates filosóficos circularan rápidamente entre talleres, universidades y lectores ajenos al clero.';

  const questions: Question[] = [
    // Bloque 1: Comprensión Lectora (4)
    mkManualQ(
      'mix_q01',
      'De acuerdo con el texto, ¿cuál es la función ecológica principal de los corredores verdes?',
      [
        'Conectar áreas verdes para facilitar el desplazamiento de especies y polinizadores',
        'Reemplazar por completo los parques metropolitanos existentes',
        'Construir canales hidráulicos subterráneos bajo las avenidas',
        'Incrementar la densidad vehicular en zonas céntricas',
      ],
      'A',
      {
        sectionTitle: 'Sección I — Comprensión Lectora y Español',
        subjectTag: 'Comprensión lectora',
        contextTitle: 'Lectura 1 · Corredores verdes urbanos',
        contextText: passage1,
        teacherNote: 'Idea principal explícita en el fragmento.',
      }
    ),
    mkManualQ(
      'mix_q02',
      'Verdadero o falso: los corredores verdes urbanos contribuyen a disminuir el efecto de isla de calor.',
      ['Verdadero', 'Falso'],
      'A',
      {
        subjectTag: 'Comprensión lectora · V/F',
        teacherNote: 'Verdadero: reducen hasta 3 °C en verano.',
      }
    ),
    mkManualQ(
      'mix_q03',
      '¿Qué relación lógica establece la expresión «Además de» al inicio de la segunda oración del texto?',
      [
        'Introduce un beneficio adicional que complementa al primero',
        'Señala una contradicción inevitable entre dos ideas',
        'Indica la causa histórica del abandono de los parques',
        'Restringe la validez del argumento solo al invierno',
      ],
      'A',
      {
        subjectTag: 'Español · Conectores',
      }
    ),
    mkPresetQ(
      'mix_q04',
      'Pregunta abierta: explica con tus palabras dos razones por las que una ciudad se beneficia al plantar vegetación nativa en lugar de solo pavimento.',
      [],
      {
        subjectTag: 'Redacción argumentativa',
        answerMode: 'open',
        points: 3,
        workSpaceLines: 4,
        teacherNote: 'Aceptar regulación térmica, infiltración de agua y biodiversidad.',
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Continúa cuando el docente lo indique.',
      }
    ),

    // Bloque 2: Historia y Ciencias Sociales (4)
    mkManualQ(
      'mix_q05',
      'Según el fragmento, ¿qué impacto directo tuvo la imprenta de tipos móviles en el siglo XV?',
      [
        'Abarató la reproducción de libros y aceleró la circulación del conocimiento',
        'Limitó el acceso a la lectura exclusivamente a manuscritos en latín',
        'Sustituyó las universidades por gremios de artesanos textiles',
        'Prohibió la publicación de mapas y tratados astronómicos',
      ],
      'A',
      {
        sectionTitle: 'Sección II — Historia y Ciudadanía',
        subjectTag: 'Historia Universal',
        contextTitle: 'Documento histórico · La imprenta moderna',
        contextText: passage2,
      }
    ),
    mkManualQ(
      'mix_q06',
      '¿Cuál de las siguientes fuentes históricas se clasifica como fuente primaria directa?',
      [
        'Una carta original escrita por un testigo de la época',
        'Un libro de texto escolar publicado cien años después',
        'Una enciclopedia digital contemporánea resumida',
        'Un documental televisivo con recreaciones modernas',
      ],
      'A',
      {
        subjectTag: 'Metodología histórica',
      }
    ),
    mkManualQ(
      'mix_q07',
      'Verdadero o falso: el uso de lenguas vernáculas en los impresos amplió el número de lectores fuera de los círculos eclesiásticos.',
      ['Verdadero', 'Falso'],
      'A',
      {
        subjectTag: 'Historia · V/F',
      }
    ),
    mkManualQ(
      'mix_q08',
      '¿Qué principio organiza la división de poderes en un Estado constitucional?',
      [
        'Separar las funciones legislativa, ejecutiva y judicial para evitar abusos',
        'Concentrar todas las decisiones judiciales en el poder ejecutivo',
        'Eliminar los parlamentos locales y tribunales independientes',
        'Asignar el presupuesto público únicamente a fuerzas militares',
      ],
      'A',
      {
        subjectTag: 'Formación Cívica',
      }
    ),

    // Bloque 3: Ciencias Naturales (6)
    mkManualQ(
      'mix_q09',
      '¿Qué organelo celular realiza la respiración aerobia para producir la mayor parte del ATP?',
      [
        'Mitocondria',
        'Aparato de Golgi',
        'Vacuola central',
        'Pared celular',
      ],
      'A',
      {
        sectionTitle: 'Sección III — Ciencias Naturales',
        subjectTag: 'Biología celular',
      }
    ),
    mkManualQ(
      'mix_q10',
      'Durante la fotosíntesis en las plantas verdes, ¿qué gas se absorbe de la atmósfera para sintetizar glucosa?',
      [
        'Dióxido de carbono (CO₂)',
        'Nitrógeno molecular (N₂)',
        'Argón (Ar)',
        'Metano (CH₄)',
      ],
      'A',
      {
        subjectTag: 'Biología',
      }
    ),
    mkManualQ(
      'mix_q11',
      'Si una disolución acuosa registra un pH igual a 3 a 25 °C, se clasifica químicamente como:',
      [
        'Ácida',
        'Neutra',
        'Básica o alcalina',
        'Saturada de sales neutras',
      ],
      'A',
      {
        subjectTag: 'Química',
      }
    ),
    mkManualQ(
      'mix_q12',
      'Verdadero o falso: en un cambio físico (como la fusión del hielo) se conserva la composición química de la sustancia.',
      ['Verdadero', 'Falso'],
      'A',
      {
        subjectTag: 'Química · V/F',
      }
    ),
    mkManualQ(
      'mix_q13',
      'En el Sistema Internacional de Unidades (SI), ¿cuál es la unidad estándar para medir la fuerza?',
      [
        'Newton (N)',
        'Julio (J)',
        'Vatio (W)',
        'Pascal (Pa)',
      ],
      'A',
      {
        subjectTag: 'Física',
      }
    ),
    mkPresetQ(
      'mix_q14',
      'Pregunta abierta: explica la diferencia entre velocidad y aceleración en el movimiento rectilíneo y da un ejemplo cotidiano.',
      [],
      {
        subjectTag: 'Física · Desarrollo',
        answerMode: 'open',
        points: 3,
        workSpaceLines: 4,
        teacherNote: 'Velocidad mide cambio de posición/tiempo; aceleración mide cambio de velocidad/tiempo.',
      }
    ),

    // Bloque 4: Razonamiento Cuantitativo y Matemáticas (6)
    mkPresetQ(
      'mix_q15',
      'Calcula el resultado de la siguiente operación combinada:',
      [
        createSlotNode('A', { min: 4, max: 14, allowZero: false }),
        { id: 'mix_op15a', type: 'op', symbol: '×' },
        createSlotNode('B', { min: 2, max: 9, allowZero: false }),
        { id: 'mix_op15b', type: 'op', symbol: '+' },
        createSlotNode('C', { min: 5, max: 20, allowZero: false }),
      ],
      {
        sectionTitle: 'Sección IV — Razonamiento Matemático',
        subjectTag: 'Aritmética',
        points: 2,
        workSpaceLines: 2,
      }
    ),
    mkPresetQ(
      'mix_q16',
      'Resuelve la suma de fracciones propias y simplifica:',
      [
        properFrac('A', 'B', 2, 6, 10),
        { id: 'mix_op16', type: 'op', symbol: '+' },
        properFrac('C', 'D', 2, 5, 9),
      ],
      {
        subjectTag: 'Fracciones',
        points: 2,
        workSpaceLines: 3,
      }
    ),
    makeFigureQuestion(
      'mix_q17',
      'Determina el área del rectángulo mostrado:',
      'rectangle',
      'area',
      'cm',
      {
        b: { mode: 'random', min: 5, max: 14, parity: 'any' },
        h: { mode: 'random', min: 3, max: 10, parity: 'any' },
      },
      { subjectTag: 'Geometría', points: 2, workSpaceLines: 2 }
    ),
    mkPresetQ(
      'mix_q18',
      'Calcula la derivada respecto a x:',
      [
        {
          id: 'mix_der18',
          type: 'derivative',
          kind: 'first',
          variable: 'x',
          expr: [
            createSlotNode('A', { min: 2, max: 6, allowZero: false }),
            {
              id: 'mix_pw18',
              type: 'power',
              base: [{ id: 'mix_x18a', type: 'var', symbol: 'x' }],
              exp: [{ id: 'mix_e18', type: 'number', value: '2' }],
            },
            { id: 'mix_op18', type: 'op', symbol: '+' },
            createSlotNode('B', { min: 2, max: 9, allowZero: false }),
            { id: 'mix_x18b', type: 'var', symbol: 'x' },
          ],
        },
      ],
      { subjectTag: 'Cálculo', points: 2, workSpaceLines: 2 }
    ),
    mkManualQ(
      'mix_q19',
      'Un estudiante obtuvo 8, 9, 7 y 10 en cuatro evaluaciones parciales. ¿Cuál es su promedio aritmético?',
      ['8.5', '8.0', '9.0', '7.5'],
      'A',
      {
        subjectTag: 'Estadística descriptiva',
        teacherNote: '(8+9+7+10)/4 = 34/4 = 8.5.',
      }
    ),
    mkPresetQ(
      'mix_q20',
      'Pregunta abierta: ¿de qué manera interpretas los resultados de una encuesta donde la mediana difiere mucho de la media?',
      [],
      {
        subjectTag: 'Análisis de datos',
        answerMode: 'open',
        points: 3,
        workSpaceLines: 4,
        teacherNote: 'Presencia de valores atípicos o distribución asimétrica que sesga la media.',
      }
    ),
  ];

  return {
    id: 'builtin_exam_multidisciplinary',
    name: 'Evaluación Multidisciplinaria Mixta',
    description:
      '20 reactivos que combinan lectura crítica, historia, ciencias naturales, Verdadero/Falso, matemáticas aleatorias y desarrollo abierto.',
    kind: 'exam',
    subjectMode: 'mixed',
    subjectName: 'Multidisciplinario',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover,
    questions,
    exportSettings: {
      versionCount: 4,
      examsPerFolder: 4,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'MIXT26',
      showOptionsOnExam: true,
    },
  };
}

function buildPresetExamReadingHumanities(): ExamTemplate {
  const cover = createBlankCover();
  cover.institution = 'Departamento de Lengua y Humanidades';
  cover.title = 'Comprensión Lectora y Redacción';
  cover.subtitle = 'Análisis textual, gramática, argumentación e historia cultural';
  cover.duration = '80 min';
  cover.style = 'academic';
  cover.typography = {
    institution: { font: 'cinzel', sizePt: 10.5, align: 'center', bold: true },
    title: { font: 'playfair', sizePt: 30, align: 'center', bold: true },
    subtitle: { font: 'garamond', sizePt: 14, align: 'center', bold: false },
    instructions: { font: 'serif', sizePt: 10.5, align: 'left', bold: false },
  };
  cover.instructions =
    'Lee cuidadosamente cada texto antes de contestar los reactivos asociados. Marca tu elección en la hoja de alveolos y redacta con claridad las respuestas de desarrollo.';

  const textA =
    'En los relatos de viajes del siglo XIX, la crónica oscilaba entre la observación científica y el asombro literario. Quienes navegaban ríos poco cartografiados registraban temperaturas y altitudes con rigor, pero también describían la niebla, el rumor de las selvas y la hospitalidad de los poblados ribereños como fragmentos de una experiencia irrepetible.';
  const textB =
    'La traducción literaria no consiste en sustituir palabra por palabra como en un inventario mecánico; exige escuchar el ritmo de la voz original para recrear en otra lengua el mismo silencio, la misma ironía o la misma urgencia emotiva.';
  const textC =
    'Aunque el debate público suele resumirse en eslóganes breves, una ciudadanía informada contrasta fuentes verificables, distingue un dato estadístico de una opinión personal y reconoce los matices antes de emitir un juicio definitivo.';

  const questions: Question[] = [
    mkManualQ(
      'lec_q01',
      '¿Cuál es la tesis central del fragmento sobre las crónicas de viaje del siglo XIX?',
      [
        'Combinaban la medición científica con la sensibilidad narrativa',
        'Eran documentos puramente ficticios sin valor geográfico',
        'Excluían cualquier mención a las comunidades locales',
        'Se redactaban únicamente en verso clásico',
      ],
      'A',
      {
        sectionTitle: 'Sección I — Análisis de Texto Literario',
        subjectTag: 'Comprensión lectora',
        contextTitle: 'Texto A · Crónicas entre ciencia y literatura',
        contextText: textA,
      }
    ),
    mkManualQ(
      'lec_q02',
      'Según el Texto A, ¿qué dato medían con precisión los viajeros?',
      ['Temperaturas y altitudes', 'Precios portuarios', 'Horas de teatro', 'Impuestos aduanales'],
      'A',
      { subjectTag: 'Comprensión literal' }
    ),
    mkManualQ(
      'lec_q03',
      'Verdadero o falso: el autor del Texto A afirma que los cronistas evitaban describir paisajes naturales.',
      ['Verdadero', 'Falso'],
      'B',
      { subjectTag: 'Comprensión lectora · V/F' }
    ),
    mkManualQ(
      'lec_q04',
      '¿A qué categoría gramatical pertenece la palabra «poco» en «ríos poco cartografiados»?',
      ['Adverbio de cantidad', 'Sustantivo común', 'Preposición de lugar', 'Pronombre relativo'],
      'A',
      { subjectTag: 'Gramática' }
    ),
    mkPresetQ(
      'lec_q05',
      'Pregunta abierta: ¿por qué consideras valiosa la unión de datos objetivos y descripciones humanas en una crónica?',
      [],
      {
        subjectTag: 'Interpretación escrita',
        answerMode: 'open',
        points: 3,
        workSpaceLines: 4,
        teacherNote: 'Mencionar contexto histórico + sensibilidad testimonial.',
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Continúa con la Lectura B.',
      }
    ),

    mkManualQ(
      'lec_q06',
      'En el Texto B, ¿con qué compara el autor una mala traducción literal?',
      [
        'Con un inventario mecánico palabra por palabra',
        'Con una orquesta sinfónica bien afinada',
        'Con una conversación espontánea entre amigos',
        'Con una pintura al óleo sobre lienzo',
      ],
      'A',
      {
        sectionTitle: 'Sección II — Traducción, Estilo y Semántica',
        subjectTag: 'Lectura inferencial',
        contextTitle: 'Texto B · El oficio de traducir',
        contextText: textB,
      }
    ),
    mkManualQ(
      'lec_q07',
      'De acuerdo con el Texto B, ¿qué elementos debe recrear una buena traducción?',
      [
        'El ritmo, la ironía, los silencios y la carga emotiva',
        'Únicamente las fechas y los nombres propios',
        'La tipografía exacta de la portada original',
        'Un glosario técnico al final de cada página',
      ],
      'A',
      { subjectTag: 'Análisis estilístico' }
    ),
    mkManualQ(
      'lec_q08',
      'En la oración «exige escuchar el ritmo de la voz original», un sinónimo contextual de «exige» es:',
      ['Demanda', 'Evita', 'Ignora', 'Suspende'],
      'A',
      { subjectTag: 'Léxico en contexto' }
    ),
    mkManualQ(
      'lec_q09',
      'Verdadero o falso: el Texto B sostiene que basta conocer un diccionario bilingüe para traducir literatura.',
      ['Verdadero', 'Falso'],
      'B',
      { subjectTag: 'Lectura crítica · V/F' }
    ),
    mkManualQ(
      'lec_q10',
      '¿Qué figura retórica predomina en «recrear en otra lengua el mismo silencio»?',
      ['Metáfora / sinestesia expresiva', 'Onomatopeya directa', 'Hipérbaton forzado', 'Rima consonante'],
      'A',
      { subjectTag: 'Retórica' }
    ),

    mkManualQ(
      'lec_q11',
      'Según el Texto C, ¿qué caracteriza a una ciudadanía informada frente al debate público?',
      [
        'Contrastar fuentes verificables y distinguir hechos de opiniones',
        'Repetir eslóganes breves sin verificar su origen',
        'Rechazar cualquier dato estadístico por principio',
        'Opinar antes de escuchar argumentos contrarios',
      ],
      'A',
      {
        sectionTitle: 'Sección III — Argumentación y Redacción Crítica',
        subjectTag: 'Pensamiento crítico',
        contextTitle: 'Texto C · Información y criterio público',
        contextText: textC,
      }
    ),
    mkManualQ(
      'lec_q12',
      '¿Cuál de los siguientes enunciados expresa un hecho verificable y no una mera valoración subjetiva?',
      [
        'La encuesta entrevistó a 1,200 estudiantes de educación media en marzo',
        'El diseño actual es el más hermoso jamás imaginado',
        'Ese discurso resultó aburrido para todo el público',
        'Ninguna reforma educativa debería aprobarse jamás',
      ],
      'A',
      { subjectTag: 'Argumentación' }
    ),
    mkManualQ(
      'lec_q13',
      '¿Qué signo de puntuación es adecuado para introducir una enumeración explicativa anunciada previamente?',
      ['Dos puntos (:)', 'Comillas angulares solamente', 'Signo de exclamación de cierre', 'Guion de diálogo'],
      'A',
      { subjectTag: 'Ortografía' }
    ),
    mkManualQ(
      'lec_q14',
      'Identifica la oración correctamente acentuada según las reglas generales del español:',
      [
        'El ensayo histórico examinó el tránsito hacia la modernidad',
        'El ensayo historico examino el transito hacia la modernidad',
        'Él ensayo histórico examino el tránsito hacía la modernidad',
        'El ensayó histórico examinó el tránsitó hacia la modernidad',
      ],
      'A',
      { subjectTag: 'Ortografía y acentuación' }
    ),
    mkManualQ(
      'lec_q15',
      'Verdadero o falso: distinguir entre datos comprobables y opiniones fortalece la calidad del debate ciudadano.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Argumentación · V/F' }
    ),

    mkManualQ(
      'lec_q16',
      '¿Qué conector introduce adecuadamente una consecuencia lógica en un párrafo argumentativo?',
      ['Por consiguiente,', 'Sin embargo,', 'No obstante,', 'En contraste,'],
      'A',
      {
        sectionTitle: 'Sección IV — Síntesis y Producción Escrita',
        subjectTag: 'Cohesión textual',
      }
    ),
    mkManualQ(
      'lec_q17',
      'En una reseña académica, la parte donde el autor valora los méritos y limitaciones de la obra corresponde a:',
      ['El comentario crítico', 'La ficha bibliográfica inicial', 'El índice onomástico', 'La dedicatoria'],
      'A',
      { subjectTag: 'Géneros discursivos' }
    ),
    mkManualQ(
      'lec_q18',
      '¿Cuál de las siguientes palabras es esdrújula y siempre lleva tilde?',
      ['Análisis', 'Reloj', 'Camión', 'Pared'],
      'A',
      { subjectTag: 'Ortografía' }
    ),
    mkPresetQ(
      'lec_q19',
      'Pregunta abierta: redacta un párrafo breve (4 a 5 líneas) defendiendo una postura sobre la lectura digital frente al libro impreso usando al menos un conector argumentativo.',
      [],
      {
        subjectTag: 'Redacción',
        answerMode: 'open',
        points: 4,
        workSpaceLines: 5,
        teacherNote: 'Evaluar tesis clara, argumento coherente, conector y ortografía.',
      }
    ),
    mkPresetQ(
      'lec_q20',
      'Pregunta abierta: resume en tres oraciones la idea principal compartida por los Textos A, B y C sobre el valor del lenguaje y la observación.',
      [],
      {
        subjectTag: 'Síntesis integral',
        answerMode: 'open',
        points: 4,
        workSpaceLines: 4,
        teacherNote: 'Integrar rigor, sensibilidad expresiva y verificación crítica.',
      }
    ),
  ];

  return {
    id: 'builtin_exam_reading_humanities',
    name: 'Comprensión Lectora y Redacción',
    description:
      '20 reactivos basados en lecturas extensas, análisis textual, gramática, Verdadero/Falso y ensayos breves de redacción.',
    kind: 'exam',
    subjectMode: 'other',
    subjectName: 'Comprensión Lectora',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover,
    questions,
    exportSettings: {
      versionCount: 3,
      examsPerFolder: 3,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'LECT26',
      showOptionsOnExam: true,
    },
  };
}

function buildPresetExamNaturalSciences(): ExamTemplate {
  const cover = createBlankCover();
  cover.institution = 'Academia de Ciencias Experimentales';
  cover.title = 'Ciencias Naturales Integradas';
  cover.subtitle = 'Biología, química general, física y método científico';
  cover.duration = '85 min';
  cover.style = 'minimal';
  cover.typography = {
    institution: { font: 'montserrat', sizePt: 10, align: 'left', bold: true },
    title: { font: 'inter', sizePt: 30, align: 'left', bold: true },
    subtitle: { font: 'inter', sizePt: 13.5, align: 'left', bold: false },
    instructions: { font: 'inter', sizePt: 10, align: 'left', bold: false },
  };

  const caseEco =
    'En un humedal costero se midió durante seis meses la concentración de oxígeno disuelto tras el aumento de fertilizantes agrícolas arrastrados por la lluvia. Las algas microscópicas crecieron con rapidez en la superficie (eutrofización), bloquearon la luz solar hacia el fondo y disminuyeron el oxígeno disponible para peces y crustáceos.';

  const questions: Question[] = [
    mkManualQ(
      'sci_q01',
      'De acuerdo con el caso del humedal, ¿qué desencadenó inicialmente la proliferación excesiva de algas?',
      [
        'El ingreso de fertilizantes ricos en nutrientes por escorrentía agrícola',
        'La congelación estacional de la superficie marina',
        'Un descenso brusco del nivel de luz solar anual',
        'La introducción de peces depredadores de gran tamaño',
      ],
      'A',
      {
        sectionTitle: 'Sección I — Ecología y Biología',
        subjectTag: 'Ecología · Caso experimental',
        contextTitle: 'Caso de estudio · Eutrofización en humedales',
        contextText: caseEco,
      }
    ),
    mkManualQ(
      'sci_q02',
      '¿Qué consecuencia directa provocó el bloqueo de luz hacia las plantas del fondo?',
      [
        'Menos fotosíntesis y caída del oxígeno disuelto para la fauna acuática',
        'Duplicación inmediata del tamaño de los crustáceos',
        'Evaporación total del humedal en menos de una semana',
        'Desaparición permanente de las lluvias costeras',
      ],
      'A',
      { subjectTag: 'Ecosistemas' }
    ),
    mkManualQ(
      'sci_q03',
      'Verdadero o falso: en una cadena trófica, los organismos autótrofos constituyen el primer nivel productor.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Biología · V/F' }
    ),
    mkManualQ(
      'sci_q04',
      '¿Qué molécula almacena la información genética hereditaria en la mayoría de los seres vivos?',
      ['ADN (ácido desoxirribonucleico)', 'Glucógeno hepático', 'Clorofila A', 'Hemoglobina'],
      'A',
      { subjectTag: 'Genética básica' }
    ),
    mkManualQ(
      'sci_q05',
      '¿Cuál es la diferencia fundamental entre una célula procariota y una eucariota?',
      [
        'La eucariota posee núcleo delimitado por membrana; la procariota carece de él',
        'La procariota siempre mide más de diez centímetros',
        'La eucariota carece por completo de material genético',
        'Solo las procariotas realizan síntesis de proteínas',
      ],
      'A',
      { subjectTag: 'Biología celular' }
    ),

    mkManualQ(
      'sci_q06',
      'Un átomo neutro tiene 11 protones y 12 neutrones. ¿Cuál es su número atómico (Z) y cuántos electrones posee?',
      ['Z = 11 y 11 electrones', 'Z = 12 y 12 electrones', 'Z = 23 y 11 electrones', 'Z = 11 y 23 electrones'],
      'A',
      {
        sectionTitle: 'Sección II — Química General',
        subjectTag: 'Estructura atómica',
      }
    ),
    mkManualQ(
      'sci_q07',
      '¿Qué tipo de enlace químico implica compartición de pares de electrones entre átomos no metálicos?',
      ['Enlace covalente', 'Enlace iónico puro', 'Puente metálico', 'Fuerza nuclear fuerte'],
      'A',
      { subjectTag: 'Enlaces químicos' }
    ),
    mkManualQ(
      'sci_q08',
      'Verdadero o falso: según la ley de conservación de la masa, la masa total de los reactivos es igual a la de los productos en una reacción balanceada.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Estequiometría · V/F' }
    ),
    mkManualQ(
      'sci_q09',
      '¿Qué cambio de estado corresponde al paso directo de sólido a gas sin pasar por líquido?',
      ['Sublimación', 'Condensación', 'Solidificación', 'Decantación'],
      'A',
      { subjectTag: 'Estados de agregación' }
    ),
    mkManualQ(
      'sci_q10',
      'Si una mezcla presenta dos fases visibles (como agua y aceite), se clasifica como:',
      ['Mezcla heterogénea', 'Disolución homogénea', 'Elemento puro', 'Compuesto iónico'],
      'A',
      { subjectTag: 'Materia y mezclas' }
    ),

    mkPresetQ(
      'sci_q11',
      'Calcula la densidad (en g/cm³) usando la razón masa ÷ volumen para una muestra experimental:',
      [
        {
          id: 'sci_fr11',
          type: 'fraction',
          num: [createSlotNode('M', { min: 20, max: 90, parity: 'even', allowZero: false })],
          den: [createSlotNode('V', { min: 2, max: 10, parity: 'any', allowZero: false })],
        },
      ],
      {
        sectionTitle: 'Sección III — Física y Medición Cuantitativa',
        subjectTag: 'Física · Densidad',
        points: 2,
        workSpaceLines: 2,
      }
    ),
    mkManualQ(
      'sci_q12',
      'De acuerdo con la segunda ley de Newton (F = m · a), si duplicas la fuerza neta manteniendo constante la masa, la aceleración:',
      ['Se duplica', 'Se reduce a la mitad', 'Permanece idéntica', 'Se vuelve cero'],
      'A',
      { subjectTag: 'Dinámica' }
    ),
    mkManualQ(
      'sci_q13',
      '¿Qué forma de energía depende directamente de la masa y de la altura de un cuerpo respecto al suelo?',
      [
        'Energía potencial gravitatoria',
        'Energía nuclear de fisión',
        'Energía química de enlace',
        'Energía magnética inducida',
      ],
      'A',
      { subjectTag: 'Energía mecánica' }
    ),
    mkManualQ(
      'sci_q14',
      'Verdadero o falso: en un circuito eléctrico conectado en serie, la corriente eléctrica que atraviesa cada resistencia es la misma.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Electricidad · V/F' }
    ),
    mkPresetQ(
      'sci_q15',
      'Calcula la energía cinética simplificada (½ · m · v²) para los parámetros asignados al móvil:',
      [
        { id: 'sci_k15', type: 'number', value: '0.5' },
        { id: 'sci_op15a', type: 'op', symbol: '×' },
        createSlotNode('M', { min: 2, max: 10, parity: 'even', allowZero: false }),
        { id: 'sci_op15b', type: 'op', symbol: '×' },
        {
          id: 'sci_p15',
          type: 'power',
          base: [createSlotNode('V', { min: 2, max: 8, allowZero: false })],
          exp: [{ id: 'sci_e15', type: 'number', value: '2' }],
        },
      ],
      { subjectTag: 'Física · Energía', points: 2, workSpaceLines: 3 }
    ),

    mkManualQ(
      'sci_q16',
      'En el método científico, ¿qué nombre recibe la suposición fundamentada que se somete a prueba experimental?',
      ['Hipótesis', 'Conclusión final', 'Variable dependiente', 'Anexo bibliográfico'],
      'A',
      {
        sectionTitle: 'Sección IV — Método Científico y Análisis',
        subjectTag: 'Método científico',
      }
    ),
    mkManualQ(
      'sci_q17',
      'En un experimento controlado para probar un medicamento, el grupo que no recibe el principio activo sino una sustancia inocua sirve como:',
      ['Grupo control', 'Error sistemático', 'Muestra contaminada', 'Constante universal'],
      'A',
      { subjectTag: 'Diseño experimental' }
    ),
    mkManualQ(
      'sci_q18',
      '¿Cuál de las siguientes fuentes de energía es renovable y no produce emisiones directas de CO₂ durante su operación?',
      ['Energía solar fotovoltaica', 'Carbón mineral', 'Gasolina refinada', 'Diésel pesado'],
      'A',
      { subjectTag: 'Sustentabilidad' }
    ),
    mkPresetQ(
      'sci_q19',
      'Pregunta abierta: diseña un breve experimento escolar para comprobar si la luz afecta la germinación de semillas (menciona variable manipulada y grupo control).',
      [],
      {
        subjectTag: 'Investigación',
        answerMode: 'open',
        points: 4,
        workSpaceLines: 5,
        teacherNote: 'Luz como variable independiente, agua/temperatura constantes y grupo testigo.',
      }
    ),
    mkPresetQ(
      'sci_q20',
      'Pregunta abierta: explica qué medidas agrícolas podrían reducir la eutrofización descrita en el caso del humedal.',
      [],
      {
        subjectTag: 'Propuesta ambiental',
        answerMode: 'open',
        points: 3,
        workSpaceLines: 4,
        teacherNote: 'Control de dosis de fertilizantes, barreras vegetales ribereñas, abonos orgánicos.',
      }
    ),
  ];

  return {
    id: 'builtin_exam_natural_sciences',
    name: 'Ciencias Naturales (Biología, Química y Física)',
    description:
      '20 reactivos de ciencias experimentales con casos ambientales, preguntas conceptuales, Verdadero/Falso, cálculos aleatorios y diseño experimental.',
    kind: 'exam',
    subjectMode: 'other',
    subjectName: 'Ciencias Naturales',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover,
    questions,
    exportSettings: {
      versionCount: 4,
      examsPerFolder: 4,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'CIEN26',
      showOptionsOnExam: true,
    },
  };
}

function buildPresetExamHistoryGeography(): ExamTemplate {
  const cover = createBlankCover();
  cover.institution = 'Academia de Historia y Geografía';
  cover.title = 'Historia Universal y Geografía';
  cover.subtitle = 'Procesos históricos, cartografía, demografía y análisis documental';
  cover.duration = '75 min';
  cover.style = 'academic';
  cover.typography = {
    institution: { font: 'cinzel', sizePt: 10.5, align: 'center', bold: true },
    title: { font: 'garamond', sizePt: 29, align: 'center', bold: true },
    subtitle: { font: 'serif', sizePt: 13, align: 'center', bold: false },
    instructions: { font: 'serif', sizePt: 10, align: 'left', bold: false },
  };
  cover.instructions =
    'Lee atentamente cada documento histórico o situación geográfica antes de elegir tu respuesta en la hoja de alveolos. En los reactivos abiertos fundamenta con causas y consecuencias.';

  const docRevolucion =
    'Entre 1760 y 1840, la introducción de la máquina de vapor y la mecanización textil transformaron la producción artesanal en manufactura fabril. Este cambio impulsó la migración acelerada del campo hacia las ciudades industriales y redefinió las rutas comerciales globales.';

  const docCartografia =
    'Al representar una superficie esférica sobre un plano bidimensional, toda proyección cartográfica introduce algún grado de deformación en área, forma o distancia. La proyección de Mercator conserva los ángulos y resulta útil para la navegación, aunque exagera el tamaño de las regiones cercanas a los polos.';

  const questions: Question[] = [
    mkManualQ(
      'hist_q01',
      '¿Qué fuente de energía y máquina simbolizaron la Primera Revolución Industrial según el documento?',
      [
        'La máquina de vapor alimentada por carbón mineral',
        'La energía nuclear aplicada al transporte ferroviario',
        'Los paneles fotovoltaicos de uso doméstico',
        'La computación electrónica en fábricas automatizadas',
      ],
      'A',
      {
        sectionTitle: 'Sección I — Edad Moderna y Revolución Industrial',
        subjectTag: 'Historia Universal',
        contextTitle: 'Fuente primaria · Inicios de la industrialización',
        contextText: docRevolucion,
      }
    ),
    mkManualQ(
      'hist_q02',
      'Verdadero o falso: la industrialización favoreció la concentración de población trabajadora en centros urbanos.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Historia · V/F' }
    ),
    mkManualQ(
      'hist_q03',
      '¿En qué país europeo se inició principalmente la Primera Revolución Industrial durante el siglo XVIII?',
      ['Gran Bretaña', 'Portugal', 'Grecia', 'Suiza'],
      'A',
      { subjectTag: 'Historia Universal' }
    ),
    mkManualQ(
      'hist_q04',
      '¿Qué movimiento intelectual del siglo XVIII defendió la razón, la división de poderes y los derechos ciudadanos frente al absolutismo?',
      ['La Ilustración', 'El Feudalismo', 'El Mercantilismo medieval', 'El Manierismo'],
      'A',
      { subjectTag: 'Historia Universal' }
    ),
    mkManualQ(
      'hist_q05',
      '¿Qué pensador ilustrado propuso la separación de poderes en Legislativo, Ejecutivo y Judicial?',
      ['Montesquieu', 'Maquiavelo', 'Marco Polo', 'Ptolomeo'],
      'A',
      {
        subjectTag: 'Pensamiento Político',
        stopAfter: true,
        stopMessage: 'Fin de la Sección I. Espera la indicación del docente para continuar.',
      }
    ),
    mkManualQ(
      'hist_q06',
      '¿Qué acontecimiento de 1789 marcó simbólicamente el inicio de la Revolución Francesa?',
      [
        'La toma de la Bastilla en París',
        'La firma del Tratado de Tordesillas',
        'La caída del Imperio Romano de Oriente',
        'La fundación de la Organización de las Naciones Unidas',
      ],
      'A',
      {
        sectionTitle: 'Sección II — Mundo Contemporáneo',
        subjectTag: 'Historia Contemporánea',
      }
    ),
    mkManualQ(
      'hist_q07',
      'Verdadero o falso: la Declaración de los Derechos del Hombre y del Ciudadano de 1789 estableció el principio de igualdad ante la ley.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Historia · V/F' }
    ),
    mkManualQ(
      'hist_q08',
      '¿Cuál fue una consecuencia geopolítica directa de la Segunda Guerra Mundial en 1945?',
      [
        'La creación de la Organización de las Naciones Unidas (ONU) y el inicio de la Guerra Fría',
        'La unificación del Sacro Imperio Romano Germánico',
        'La apertura del primer ferrocarril de vapor en Londres',
        'La prohibición del comercio marítimo en el Atlántico',
      ],
      'A',
      { subjectTag: 'Siglo XX' }
    ),
    mkManualQ(
      'hist_q09',
      '¿Qué proceso histórico caracterizó a África y Asia entre 1947 y 1975?',
      [
        'La descolonización e independencia de numerosas naciones',
        'La expansión de colonias feudales hacia Europa',
        'La desaparición de todas las fronteras estatales',
        'El regreso generalizado a monarquías absolutistas',
      ],
      'A',
      { subjectTag: 'Historia Contemporánea' }
    ),
    mkPresetQ(
      'hist_q10',
      'Pregunta abierta: explica dos causas económicas o sociales que impulsaron los movimientos de independencia en América Latina a inicios del siglo XIX.',
      [],
      {
        subjectTag: 'Historia de América',
        answerMode: 'open',
        points: 2,
        workSpaceLines: 4,
        teacherNote: 'Mencionar reformas borbónicas, desigualdad entre criollos y peninsulares, influencia ilustrada o invasión napoleónica.',
        stopAfter: true,
        stopMessage: 'Fin de la Sección II. Espera la indicación del docente para continuar.',
      }
    ),
    mkManualQ(
      'hist_q11',
      'De acuerdo con el texto cartográfico, ¿por qué la proyección de Mercator distorsiona los territorios cercanos a los polos?',
      [
        'Porque prioriza conservar los ángulos y direcciones sobre un plano',
        'Porque elimina por completo las líneas de longitud',
        'Porque representa únicamente el hemisferio sur',
        'Porque mide la altitud en lugar de la latitud',
      ],
      'A',
      {
        sectionTitle: 'Sección III — Geografía Física y Humana',
        subjectTag: 'Cartografía',
        contextTitle: 'Lectura · Proyecciones cartográficas',
        contextText: docCartografia,
      }
    ),
    mkManualQ(
      'hist_q12',
      '¿Qué línea imaginaria divide a la Tierra en hemisferio norte y hemisferio sur?',
      ['El Ecuador (0° de latitud)', 'El Meridiano de Greenwich', 'El Trópico de Capricornio', 'El Círculo Polar Ártico'],
      'A',
      { subjectTag: 'Geografía Física' }
    ),
    mkManualQ(
      'hist_q13',
      'Verdadero o falso: los husos horarios se basan en la división aproximada de los 360° de la rotación terrestre en 24 franjas de 15° cada una.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Geografía · V/F' }
    ),
    mkManualQ(
      'hist_q14',
      '¿Qué tipo de placas tectónicas generan con mayor frecuencia cordilleras como los Andes o el Himalaya al colisionar?',
      ['Límites convergentes', 'Límites exclusivamente pasivos', 'Zonas polares estáticas', 'Corrientes marinas superficiales'],
      'A',
      { subjectTag: 'Geografía Física' }
    ),
    mkManualQ(
      'hist_q15',
      '¿Cuál es la diferencia principal entre clima y tiempo atmosférico?',
      [
        'El tiempo describe condiciones momentáneas; el clima es el promedio estadístico durante décadas',
        'El clima cambia cada hora y el tiempo dura varios siglos',
        'El clima solo ocurre en océanos y el tiempo en montañas',
        'No existe diferencia; ambos términos son sinónimos exactos',
      ],
      'A',
      { subjectTag: 'Climatología' }
    ),
    mkManualQ(
      'hist_q16',
      '¿Qué indicador demográfico mide el número promedio de habitantes por kilómetro cuadrado en un territorio?',
      ['Densidad de población', 'Tasa de alfabetización', 'Producto interno bruto', 'Altitud media'],
      'A',
      { subjectTag: 'Geografía Humana' }
    ),
    mkManualQ(
      'hist_q17',
      '¿Qué factor natural favorece históricamente el asentamiento de grandes civilizaciones agrícolas como Mesopotamia y Egipto?',
      [
        'La cercanía a grandes ríos con llanuras fértiles',
        'La presencia permanente de glaciares continentales',
        'Las mesetas desérticas por encima de 5,000 m',
        'La ausencia total de estaciones climáticas',
      ],
      'A',
      { subjectTag: 'Geografía Histórica' }
    ),
    mkManualQ(
      'hist_q18',
      'Verdadero o falso: las fuentes primarias en historia son testimonios, documentos u objetos producidos directamente durante la época estudiada.',
      ['Verdadero', 'Falso'],
      'A',
      { subjectTag: 'Metodología · V/F' }
    ),
    mkManualQ(
      'hist_q19',
      '¿Qué sector económico agrupa actividades como el comercio, la educación, el transporte y los servicios financieros?',
      ['Sector terciario', 'Sector primario', 'Sector extractivo', 'Sector agropecuario'],
      'A',
      { subjectTag: 'Geografía Económica' }
    ),
    mkPresetQ(
      'hist_q20',
      'Pregunta abierta: analiza brevemente cómo influye la ubicación geográfica de una ciudad (costa, valle o montaña) en sus actividades económicas.',
      [],
      {
        subjectTag: 'Geografía Humana',
        answerMode: 'open',
        points: 2,
        workSpaceLines: 4,
        teacherNote: 'Evaluar relación coherente entre relieve/acceso marítimo y comercio, agricultura, industria o turismo.',
      }
    ),
  ];

  return {
    id: 'builtin_exam_history_geography',
    name: 'Historia Universal y Geografía',
    description:
      '20 reactivos exclusivos de historia y geografía con fuentes primarias, cartografía, Verdadero/Falso y análisis histórico.',
    kind: 'exam',
    subjectMode: 'other',
    subjectName: 'Historia y Geografía',
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cover,
    questions,
    exportSettings: {
      versionCount: 4,
      examsPerFolder: 4,
      optionCount: 4,
      paperSize: 'letter',
      seed: 'HIST26',
      showOptionsOnExam: true,
    },
  };
}

export const BUILT_IN_TEMPLATES: Template[] = [
  buildPresetExamAlgebra(),
  buildPresetExamCalculus(),
  buildPresetExamMixedOpen(),
  buildPresetExamGeometry(),
  buildPresetExamCalculusGraphs(),
  buildPresetExamSystemsIntegrated(),
  buildPresetExamMultidisciplinary(),
  buildPresetExamReadingHumanities(),
  buildPresetExamNaturalSciences(),
  buildPresetExamHistoryGeography(),
  ...buildPresetCovers(),
];

/* -------------------------------------------------------------------------- */
/* Pure template builders & instantiation                                     */
/* -------------------------------------------------------------------------- */

export function createBlankTemplate(
  kind: TemplateKind,
  name?: string,
  subjectOptions?: { subjectMode?: ExamSubjectMode; subjectName?: string }
): Template {
  const now = new Date().toISOString();
  const subjectMode = normalizeSubjectMode(subjectOptions?.subjectMode);
  const subjectName =
    subjectMode === 'math'
      ? 'Matemáticas'
      : subjectMode === 'other'
        ? subjectOptions?.subjectName?.trim() || 'Materia específica'
        : subjectOptions?.subjectName?.trim() || 'Multidisciplinario';

  const baseCover = createBlankCover();
  baseCover.title =
    kind === 'cover'
      ? 'Diseño de carátula'
      : subjectMode === 'math'
        ? 'Plantilla de Matemáticas'
        : subjectMode === 'other' && subjectOptions?.subjectName?.trim()
          ? `Plantilla de ${subjectOptions.subjectName.trim()}`
          : 'Examen desde plantilla';
  baseCover.typography = createDefaultCoverTypography();

  if (kind === 'exam') {
    return {
      id: makeTplId('tpl'),
      name: (name ?? '').trim() || 'Nueva plantilla de examen',
      description: '',
      kind: 'exam',
      subjectMode,
      subjectName,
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
      pdfDesign: createDefaultPdfDesign(),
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
      subjectMode: normalizeSubjectMode(exam.subjectMode),
      subjectName: exam.subjectName?.trim() || undefined,
      builtIn: false,
      createdAt: now,
      updatedAt: now,
      cover: coverClone,
      questions: deepClone(exam.questions),
      exportSettings: deepClone(exam.exportSettings),
      pdfDesign: normalizePdfDesign(exam.pdfDesign),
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
  const fresh = createBlankExam(
    template.kind === 'exam'
      ? { subjectMode: template.subjectMode, subjectName: template.subjectName }
      : undefined
  );
  fresh.cover = deepClone(normalizeCover(template.cover));
  fresh.exportSettings.seed = generateRandomSeed();

  if (template.kind === 'exam') {
    fresh.subjectMode = normalizeSubjectMode(template.subjectMode);
    fresh.subjectName = template.subjectName?.trim() || fresh.subjectName;
    fresh.questions = deepClone(template.questions);
    fresh.exportSettings = {
      ...deepClone(template.exportSettings),
      seed: generateRandomSeed(),
    };
    fresh.pdfDesign = normalizePdfDesign(template.pdfDesign);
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
