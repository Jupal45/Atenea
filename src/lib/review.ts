import type {
  DetectedBubbleMark,
  Exam,
  GeneratedExamVersion,
  ManualReviewDecision,
  OptionLetter,
  ReviewItem,
  ServerReviewResponse,
} from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import { astToPlainText } from './mathAst';

export interface ReviewCodeStatus {
  sheetCode: string | null;
  pdfCode: string | null;
  /** True when both codes were read and match (case-insensitive) */
  codesMatch: boolean;
  /** True when both codes were read and differ */
  codesMismatch: boolean;
  /** Matched exact version inside the current exam, if any */
  matchedVersion: GeneratedExamVersion | null;
}

export interface ReviewSummary {
  totalQuestions: number;
  autoTotal: number;
  autoCorrect: number;
  autoIncorrect: number;
  autoBlankOrMultiple: number;
  openTotal: number;
  openCorrect: number;
  openIncorrect: number;
  openPending: number;
  earnedPoints: number;
  possiblePoints: number;
  /** Possible points for already-graded items (auto + reviewed open questions) */
  gradedPossiblePoints: number;
  percentage: number;
  reviewedCount: number;
  reviewProgressPercent: number;
  isComplete: boolean;
}

export function normalizeExamCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== 5) return null;
  return cleaned;
}

export function resolveReviewCodeStatus(
  sheetExamCode: string | null,
  pdfExamCode: string | null,
  versions: GeneratedExamVersion[]
): ReviewCodeStatus {
  const sheetCode = normalizeExamCode(sheetExamCode);
  const pdfCode = normalizeExamCode(pdfExamCode);

  const codesMatch = Boolean(sheetCode && pdfCode && sheetCode === pdfCode);
  const codesMismatch = Boolean(sheetCode && pdfCode && sheetCode !== pdfCode);

  // Prefer PDF code when matching against generated exam versions (it is vector text).
  // Fall back to sheet code only if PDF code was not detected.
  const lookupCode = pdfCode ?? sheetCode;
  const matchedVersion = lookupCode
    ? versions.find((v) => v.uniqueCode.toUpperCase() === lookupCode) ?? null
    : null;

  return {
    sheetCode,
    pdfCode,
    codesMatch,
    codesMismatch,
    matchedVersion,
  };
}

function normalizeMark(mark: string | null | undefined): DetectedBubbleMark {
  if (!mark) return null;
  const upper = mark.toUpperCase().trim();
  if ((OPTION_LETTERS as readonly string[]).includes(upper)) {
    return upper as OptionLetter;
  }
  if (upper === 'BLANK' || upper === 'VACIO' || upper === 'EMPTY') return 'blank';
  if (upper === 'MULTIPLE' || upper === 'MULTI' || upper === 'DOBLE') return 'multiple';
  return null;
}

/**
 * Merges server-read bubble marks & PDF metadata with exact generated Atenea answers
 * whenever the 5-character exam ID matches a version of the current exam.
 */
export function buildReviewItems(
  serverResponse: ServerReviewResponse,
  matchedVersion: GeneratedExamVersion | null,
  exam?: Exam,
  preferResponseKey = false
): ReviewItem[] {
  const byNumber = new Map(serverResponse.questions.map((q) => [q.number, q]));

  if (matchedVersion) {
    return matchedVersion.questions.map((gq) => {
      const detected = byNumber.get(gq.number);
      const isOpenEnded = gq.evaluationStatus === 'open';
      const detectedMark = isOpenEnded ? null : normalizeMark(detected?.detectedMark);
      const rawRespKey = detected?.correctOption
        ? detected.correctOption.toUpperCase().trim()
        : null;
      const respKeyLetter =
        rawRespKey && (OPTION_LETTERS as readonly string[]).includes(rawRespKey)
          ? (rawRespKey as OptionLetter)
          : null;
      const correctOption = isOpenEnded
        ? null
        : preferResponseKey && respKeyLetter
          ? respKeyLetter
          : gq.correctLetter;
      const autoCorrect = isOpenEnded
        ? null
        : correctOption !== null && detectedMark === correctOption;

      const exprText = astToPlainText(gq.resolvedExpression);
      const summary = [gq.statement.trim(), exprText].filter(Boolean).join(' — ');

      return {
        number: gq.number,
        points: Number(gq.points) || 1,
        isOpenEnded,
        statementSummary: summary || detected?.statementSummary || `Reactivo ${gq.number}`,
        detectedMark,
        correctOption,
        correctAnswerText: isOpenEnded ? gq.teacherNote.trim() || null : gq.correctLabel,
        source: preferResponseKey && respKeyLetter ? 'pdf' : 'exact',
        autoCorrect,
        manualDecision: 'pending',
      };
    });
  }

  // Fallback when reviewing an applied PDF created from a different seed or exam
  const fallbackPtsMap = new Map(
    (exam?.questions ?? []).map((q, idx) => [idx + 1, Number(q.points) || 1])
  );

  return [...serverResponse.questions]
    .sort((a, b) => a.number - b.number)
    .map((sq) => {
      const isOpenEnded = Boolean(sq.isOpenEnded);
      const detectedMark = isOpenEnded ? null : normalizeMark(sq.detectedMark);
      const rawCorrect = sq.correctOption ? sq.correctOption.toUpperCase().trim() : null;
      const correctOption =
        !isOpenEnded && rawCorrect && (OPTION_LETTERS as readonly string[]).includes(rawCorrect)
          ? (rawCorrect as OptionLetter)
          : null;
      const autoCorrect = isOpenEnded
        ? null
        : correctOption !== null && detectedMark === correctOption;
      const pts =
        typeof sq.points === 'number' && Number.isFinite(sq.points) && sq.points > 0
          ? sq.points
          : fallbackPtsMap.get(sq.number) ?? 1;

      return {
        number: sq.number,
        points: pts,
        isOpenEnded,
        statementSummary: sq.statementSummary?.trim() || `Reactivo ${sq.number}`,
        detectedMark,
        correctOption,
        correctAnswerText: sq.correctAnswerText ?? null,
        source: 'pdf',
        autoCorrect,
        manualDecision: 'pending',
      };
    });
}

export function applyManualDecision(
  items: ReviewItem[],
  questionNumber: number,
  decision: ManualReviewDecision
): ReviewItem[] {
  return items.map((item) =>
    item.number === questionNumber && item.isOpenEnded
      ? { ...item, manualDecision: decision }
      : item
  );
}

/**
 * Lets the teacher override a detected bubble mark on an objective question
 * (e.g. faint pencil or glare) and updates correctness immediately.
 */
export function applyDetectedMarkOverride(
  items: ReviewItem[],
  questionNumber: number,
  mark: DetectedBubbleMark
): ReviewItem[] {
  return items.map((item) => {
    if (item.number !== questionNumber || item.isOpenEnded) return item;
    const autoCorrect = item.correctOption !== null && mark === item.correctOption;
    return {
      ...item,
      detectedMark: mark,
      autoCorrect,
    };
  });
}

export function computeReviewSummary(items: ReviewItem[]): ReviewSummary {
  let autoTotal = 0;
  let autoCorrect = 0;
  let autoIncorrect = 0;
  let autoBlankOrMultiple = 0;
  let openTotal = 0;
  let openCorrect = 0;
  let openIncorrect = 0;
  let openPending = 0;
  let earnedPoints = 0;
  let possiblePoints = 0;
  let gradedPossiblePoints = 0;

  for (const item of items) {
    const pts = Math.max(0, Number(item.points) || 0);
    possiblePoints += pts;

    if (item.isOpenEnded) {
      openTotal += 1;
      if (item.manualDecision === 'correct') {
        openCorrect += 1;
        earnedPoints += pts;
        gradedPossiblePoints += pts;
      } else if (item.manualDecision === 'incorrect') {
        openIncorrect += 1;
        gradedPossiblePoints += pts;
      } else {
        openPending += 1;
      }
      continue;
    }

    autoTotal += 1;
    gradedPossiblePoints += pts;
    if (item.autoCorrect === true) {
      autoCorrect += 1;
      earnedPoints += pts;
    } else {
      autoIncorrect += 1;
      if (item.detectedMark === 'blank' || item.detectedMark === 'multiple' || item.detectedMark === null) {
        autoBlankOrMultiple += 1;
      }
    }
  }

  const percentage =
    possiblePoints > 0 ? Math.round((earnedPoints / possiblePoints) * 100) : 0;
  const reviewedCount = autoTotal + openCorrect + openIncorrect;
  const reviewProgressPercent =
    items.length > 0 ? Math.round((reviewedCount / items.length) * 100) : 0;

  return {
    totalQuestions: items.length,
    autoTotal,
    autoCorrect,
    autoIncorrect,
    autoBlankOrMultiple,
    openTotal,
    openCorrect,
    openIncorrect,
    openPending,
    earnedPoints,
    possiblePoints,
    gradedPossiblePoints,
    percentage,
    reviewedCount,
    reviewProgressPercent,
    isComplete: openPending === 0 && items.length > 0,
  };
}
