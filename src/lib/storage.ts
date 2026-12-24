import type { CoverConfig, Exam, ExamSubjectMode, Question } from '../types/exam';
import {
  createDefaultCoverTypography,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from './coverStyle';
import { normalizeQuestionFigure } from './geometryCatalog';
import { normalizeQuestionGraph } from './graphEngine';
import { createDefaultPdfDesign, normalizePdfDesign } from './pdfDesign';
import { generateRandomSeed } from './prng';

const GALLERY_STORAGE_KEY = 'apeironite.exams.v1';

function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createBlankCover(): CoverConfig {
  return {
    institution: '',
    title: 'Nuevo examen',
    subtitle: '',
    author: '',
    date: new Date().toISOString().slice(0, 10),
    duration: '60 min',
    totalScoreLabel: '',
    instructions:
      'Lee con atención cada reactivo antes de responder. Rellena por completo el alveolo correspondiente en la hoja de respuestas utilizando lápiz o bolígrafo oscuro.',
    style: 'minimal',
    typography: createDefaultCoverTypography(),
    extraTexts: [],
    logos: [],
    logoDataUrl: null,
    studentFields: [
      { id: 'name', label: 'Nombre completo', enabled: true },
      { id: 'id', label: 'Matrícula / ID', enabled: true },
      { id: 'group', label: 'Grupo / Sección', enabled: true },
      { id: 'date', label: 'Fecha', enabled: false },
      { id: 'signature', label: 'Firma', enabled: false },
    ],
    showVersionCode: false,
    answerSheetInstructions:
      'Marca únicamente una opción por reactivo rellenando el círculo por completo. Si te equivocas, borra cuidadosamente sin maltratar la hoja.',
  };
}

export interface CreateExamOptions {
  subjectMode?: ExamSubjectMode;
  subjectName?: string;
}

export function normalizeSubjectMode(raw: unknown): ExamSubjectMode {
  return raw === 'math' || raw === 'other' || raw === 'mixed' ? raw : 'mixed';
}

export function getExamSubjectLabel(
  exam: Pick<Exam, 'subjectMode' | 'subjectName'>
): string {
  const mode = normalizeSubjectMode(exam.subjectMode);
  const custom = exam.subjectName?.trim();
  if (mode === 'math') return 'Solo Matemáticas';
  if (mode === 'other') return custom || 'Materia específica';
  return custom && custom !== 'Multidisciplinario' ? `Mixto · ${custom}` : 'Mixto';
}

export function createBlankQuestion(
  subjectMode: ExamSubjectMode = 'mixed',
  subjectName?: string
): Question {
  const cleanSubject = subjectName?.trim();
  return {
    id: makeId('q'),
    statement: '',
    expression: [],
    points: 1,
    workSpaceLines: 2,
    answerMode: subjectMode === 'math' ? 'auto' : subjectMode === 'other' ? 'manual' : 'auto',
    manualOptions: [
      { letter: 'A', text: '' },
      { letter: 'B', text: '' },
      { letter: 'C', text: '' },
      { letter: 'D', text: '' },
      { letter: 'E', text: '' },
    ],
    manualCorrect: 'A',
    teacherNote: '',
    subjectTag: subjectMode === 'other' && cleanSubject ? cleanSubject : undefined,
  };
}

export function createBlankExam(options?: CreateExamOptions): Exam {
  const now = new Date().toISOString();
  const subjectMode = normalizeSubjectMode(options?.subjectMode);
  const customName = options?.subjectName?.trim() || '';
  const subjectName =
    subjectMode === 'math'
      ? 'Matemáticas'
      : subjectMode === 'other'
        ? customName || 'Materia específica'
        : customName || 'Multidisciplinario';

  const cover = createBlankCover();
  if (subjectMode === 'math') {
    cover.title = 'Nuevo examen de Matemáticas';
    cover.subtitle = 'Aritmética, álgebra, geometría o cálculo';
  } else if (subjectMode === 'other') {
    cover.title = customName ? `Nuevo examen de ${customName}` : 'Nuevo examen';
    cover.subtitle = customName || 'Evaluación de asignatura específica';
  }

  return {
    id: makeId('exam'),
    createdAt: now,
    updatedAt: now,
    subjectMode,
    subjectName,
    cover,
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

/**
 * Normalizes a single Question record so legacy/partial localStorage data never
 * crashes the editor or preview renderer.
 */
export function normalizeQuestion(raw: unknown): Question {
  const q = (raw && typeof raw === 'object' ? raw : {}) as Partial<Question>;
  const defaults = createBlankQuestion();
  const manualOptions = Array.isArray(q.manualOptions) && q.manualOptions.length > 0
    ? q.manualOptions.map((o, idx) => ({
        letter: (o?.letter ?? defaults.manualOptions[idx]?.letter ?? 'A') as Question['manualCorrect'],
        text: typeof o?.text === 'string' ? o.text : '',
      }))
    : defaults.manualOptions;
  const answerMode =
    q.answerMode === 'manual' || q.answerMode === 'open' || q.answerMode === 'auto'
      ? q.answerMode
      : 'auto';
  const manualCorrect =
    q.manualCorrect === 'A' ||
    q.manualCorrect === 'B' ||
    q.manualCorrect === 'C' ||
    q.manualCorrect === 'D' ||
    q.manualCorrect === 'E'
      ? q.manualCorrect
      : 'A';
  return {
    ...q,
    id: typeof q.id === 'string' && q.id.trim() ? q.id : defaults.id,
    statement: typeof q.statement === 'string' ? q.statement : '',
    expression: Array.isArray(q.expression) ? q.expression : [],
    points: typeof q.points === 'number' && Number.isFinite(q.points) ? q.points : 1,
    workSpaceLines:
      typeof q.workSpaceLines === 'number' && Number.isFinite(q.workSpaceLines)
        ? Math.max(0, Math.min(12, Math.round(q.workSpaceLines)))
        : 2,
    answerMode,
    manualOptions,
    manualCorrect,
    teacherNote: typeof q.teacherNote === 'string' ? q.teacherNote : '',
    subjectTag: typeof q.subjectTag === 'string' ? q.subjectTag : undefined,
    contextTitle: typeof q.contextTitle === 'string' ? q.contextTitle : undefined,
    contextText: typeof q.contextText === 'string' ? q.contextText : undefined,
    figure: normalizeQuestionFigure(q.figure) ?? undefined,
    graph: normalizeQuestionGraph(q.graph) ?? undefined,
  };
}

/**
 * Normalizes a single Exam record, migrating legacy single-logo fields,
 * default cover typography, questions, and folder sizing seamlessly.
 */
export function normalizeExam(exam: Exam): Exam {
  const legacyLogo = exam.cover?.logoDataUrl;
  const logos = Array.isArray(exam.cover?.logos)
    ? exam.cover.logos
    : legacyLogo
      ? [
          {
            id: 'logo_migrated',
            dataUrl: legacyLogo,
            name: 'Logotipo',
            sizeMm: 18,
            align: 'left' as const,
          },
        ]
      : [];
  const versionCount = Math.max(1, Math.min(50, exam.exportSettings?.versionCount ?? 5));
  const examsPerFolder = Math.max(
    1,
    Math.min(50, exam.exportSettings?.examsPerFolder ?? versionCount)
  );
  const subjectMode = normalizeSubjectMode(exam.subjectMode);
  const subjectName =
    typeof exam.subjectName === 'string' && exam.subjectName.trim()
      ? exam.subjectName.trim()
      : subjectMode === 'math'
        ? 'Matemáticas'
        : subjectMode === 'other'
          ? 'Materia específica'
          : 'Multidisciplinario';
  return {
    ...exam,
    subjectMode,
    subjectName,
    cover: {
      ...exam.cover,
      logos,
      typography: mergeCoverTypography(exam.cover?.typography),
      extraTexts: normalizeCoverExtraTexts(exam.cover?.extraTexts),
    },
    questions: Array.isArray(exam.questions) ? exam.questions.map(normalizeQuestion) : [],
    exportSettings: { ...exam.exportSettings, versionCount, examsPerFolder },
    pdfDesign: normalizePdfDesign(exam.pdfDesign),
  };
}

/**
 * Loads saved exams from localStorage. Returns [] when empty — zero pre-loaded data.
 * Migrates older records seamlessly to logos[], typography, and examsPerFolder.
 */
export function loadExams(): Exam[] {
  try {
    const raw = localStorage.getItem(GALLERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Exam[]).map(normalizeExam);
  } catch {
    return [];
  }
}

export function saveExams(exams: Exam[]): void {
  localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(exams));
}

export function duplicateExam(source: Exam): Exam {
  const now = new Date().toISOString();
  const cloned = JSON.parse(JSON.stringify(source)) as Exam;
  cloned.id = makeId('exam');
  cloned.createdAt = now;
  cloned.updatedAt = now;
  cloned.cover.title = `${source.cover.title} (copia)`;
  cloned.exportSettings.seed = generateRandomSeed();
  return cloned;
}

export function clearAllExams(): void {
  localStorage.removeItem(GALLERY_STORAGE_KEY);
}

