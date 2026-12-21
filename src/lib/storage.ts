import type { CoverConfig, Exam, Question } from '../types/exam';
import {
  createDefaultCoverTypography,
  mergeCoverTypography,
  normalizeCoverExtraTexts,
} from './coverStyle';
import { normalizeQuestionFigure } from './geometryCatalog';
import { normalizeQuestionGraph } from './graphEngine';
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
    showVersionCode: true,
    answerSheetInstructions:
      'Marca únicamente una opción por reactivo rellenando el círculo por completo. Si te equivocas, borra cuidadosamente sin maltratar la hoja.',
  };
}

export function createBlankQuestion(): Question {
  return {
    id: makeId('q'),
    statement: '',
    expression: [],
    points: 1,
    workSpaceLines: 2,
    answerMode: 'auto',
    manualOptions: [
      { letter: 'A', text: '' },
      { letter: 'B', text: '' },
      { letter: 'C', text: '' },
      { letter: 'D', text: '' },
      { letter: 'E', text: '' },
    ],
    manualCorrect: 'A',
    teacherNote: '',
  };
}

export function createBlankExam(): Exam {
  const now = new Date().toISOString();
  return {
    id: makeId('exam'),
    createdAt: now,
    updatedAt: now,
    cover: createBlankCover(),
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

/**
 * Normalizes a single Exam record, migrating legacy single-logo fields,
 * default cover typography, and folder sizing seamlessly.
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
  return {
    ...exam,
    cover: {
      ...exam.cover,
      logos,
      typography: mergeCoverTypography(exam.cover?.typography),
      extraTexts: normalizeCoverExtraTexts(exam.cover?.extraTexts),
    },
    questions: Array.isArray(exam.questions)
      ? exam.questions.map((q) => {
          const normalizedFig = normalizeQuestionFigure(q.figure);
          const normalizedGraph = normalizeQuestionGraph(q.graph);
          return {
            ...q,
            figure: normalizedFig ?? undefined,
            graph: normalizedGraph ?? undefined,
          };
        })
      : [],
    exportSettings: { ...exam.exportSettings, versionCount, examsPerFolder },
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

