import type {
  Exam,
  GeneratedExamVersion,
  OptionLetter,
  ServerReviewResponse,
} from '../types/exam';
import { OPTION_LETTERS } from '../types/exam';
import {
  computeBubbleCentersMm,
  computeBubbleSheetGridHeaderYMm,
  computeBubbleSheetStudentBoxHeightMm,
} from './bubbleLayout';
import { generateExamVersions } from './mathEngine';
import { readBubbleSheetImage } from './offlineOmr';
import { normalizeBubbleSheetDesign } from './pdfDesign';
import { measureBubbleSheetInstructionLines } from './pdfExport';
import { extractPdfTextPages, renderPdfPageToDataUrl } from './pdfRenderer';
import {
  detectOpenQuestionsFromPdfText,
  extractExamCodeFromPdfText,
  extractRawPdfCodeAndVersion,
  extractVersionCodeFromPdfText,
} from './pdfTextParse';

export {
  detectOpenQuestionsFromPdfText,
  extractExamCodeFromPdfText,
  extractRawPdfCodeAndVersion,
  extractVersionCodeFromPdfText,
};

export interface OfflineReviewResult {
  response: ServerReviewResponse;
  annotatedImageUrl: string;
  keyAnnotatedImageUrl: string | null;
  alignmentMode: 'fiducials' | 'approximate';
  keyAlignmentMode: 'fiducials' | 'approximate' | null;
  matchedVersion: GeneratedExamVersion | null;
  detectedPdfCode: string | null;
  detectedKeyCode: string | null;
  detectedVersionCode: string | null;
  keyCodesMismatch: boolean;
  usedReferenceKeySheet: boolean;
  availableVersions: GeneratedExamVersion[];
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface RunOfflineReviewParams {
  exam: Exam;
  sheetDataUrl: string;
  pdfDataUrl?: string | null;
  keySheetDataUrl?: string | null;
  keySheetIsPdf?: boolean;
  manualVersionCode?: string | null;
  onStage?: (stageIndex: number, label: string, pct: number) => void;
}

/**
 * Runs complete exam grading 100% locally in the browser — zero network or API calls needed.
 * 1. Extracts ID & version text from the applied exam PDF.
 * 2. Reads the filled reference answer key bubble sheet (PDF or photo) as the ground-truth key.
 * 3. Reads the student's bubble marks using perspective-corrected corner fiducials.
 */
export async function runOfflineReview({
  exam,
  sheetDataUrl,
  pdfDataUrl,
  keySheetDataUrl,
  keySheetIsPdf = false,
  manualVersionCode,
  onStage,
}: RunOfflineReviewParams): Promise<OfflineReviewResult> {
  onStage?.(0, 'Extrayendo código ID y versión del PDF…', 15);

  const poolCount = Math.max(50, exam.exportSettings.versionCount);
  const availableVersions = generateExamVersions(exam, poolCount);

  let pdfPages: string[] = [];
  let detectedPdfCode: string | null = null;
  let detectedVersionCode: string | null = null;

  if (pdfDataUrl) {
    const pdfBytes = dataUrlToBytes(pdfDataUrl);
    try {
      pdfPages = await extractPdfTextPages(pdfBytes);
      detectedPdfCode = extractExamCodeFromPdfText(pdfPages);
      detectedVersionCode = extractVersionCodeFromPdfText(pdfPages);
    } catch {
      // Fall back to direct raw-byte scan below
    }
    if (!detectedPdfCode || !detectedVersionCode) {
      const raw = extractRawPdfCodeAndVersion(pdfBytes);
      if (!detectedPdfCode) detectedPdfCode = raw.pdfCode;
      if (!detectedVersionCode) detectedVersionCode = raw.versionCode;
    }
  }

  let detectedKeyCode: string | null = null;
  let detectedKeyVersion: string | null = null;
  let keySheetImageUrl: string | null = null;

  if (keySheetDataUrl) {
    onStage?.(1, 'Leyendo hoja de respuestas correcta (clave)…', 38);
    if (keySheetIsPdf) {
      const keyBytes = dataUrlToBytes(keySheetDataUrl);
      try {
        const keyPages = await extractPdfTextPages(keyBytes);
        detectedKeyCode = extractExamCodeFromPdfText(keyPages);
        detectedKeyVersion = extractVersionCodeFromPdfText(keyPages);
      } catch {
        // Fall back to raw-byte scan below
      }
      if (!detectedKeyCode || !detectedKeyVersion) {
        const rawKey = extractRawPdfCodeAndVersion(keyBytes);
        if (!detectedKeyCode) detectedKeyCode = rawKey.pdfCode;
        if (!detectedKeyVersion) detectedKeyVersion = rawKey.versionCode;
      }
      keySheetImageUrl = await renderPdfPageToDataUrl(keyBytes, 1, 1320);
    } else {
      keySheetImageUrl = keySheetDataUrl;
    }
  }

  // Match version metadata (question text, open-ended flags, points) when available
  let matchedVersion: GeneratedExamVersion | null = null;
  if (manualVersionCode) {
    const clean = manualVersionCode.trim().toUpperCase();
    matchedVersion =
      availableVersions.find(
        (v) => v.versionCode.toUpperCase() === clean || v.uniqueCode.toUpperCase() === clean
      ) ?? null;
  }
  const primaryId = detectedPdfCode ?? detectedKeyCode;
  if (!matchedVersion && primaryId) {
    matchedVersion =
      availableVersions.find((v) => v.uniqueCode.toUpperCase() === primaryId) ?? null;
  }
  const primaryVer = detectedVersionCode ?? detectedKeyVersion;
  if (!matchedVersion && primaryVer) {
    matchedVersion =
      availableVersions.find((v) => v.versionCode.toUpperCase() === primaryVer) ?? null;
  }

  const totalQuestions = matchedVersion?.questions.length ?? exam.questions.length;
  if (totalQuestions === 0) {
    throw new Error('Este examen no tiene reactivos para calificar sin conexión.');
  }

  const optionCount = exam.exportSettings.optionCount;
  const isA4 = exam.exportSettings.paperSize === 'a4';
  const pageW = isA4 ? 210 : 215.9;
  const pageH = isA4 ? 297 : 279.4;

  const bs = normalizeBubbleSheetDesign(exam.pdfDesign?.bubbleSheet);
  const studentBoxH = computeBubbleSheetStudentBoxHeightMm(bs, false);
  const instrLines = measureBubbleSheetInstructionLines(
    exam.cover.answerSheetInstructions,
    exam.exportSettings.paperSize,
    bs
  );
  const headerTopY = computeBubbleSheetGridHeaderYMm(instrLines, {
    studentBoxHeightMm: studentBoxH,
    showExampleRow: bs.showExampleRow,
    showInstructions: bs.showInstructions,
    instructionsSizePt: bs.instructionsSizePt,
    showHeaderDivider: bs.showHeaderDivider,
  });
  const { centers } = computeBubbleCentersMm(pageW, pageH, totalQuestions, optionCount, headerTopY, {
    columnsMode: bs.columnsMode,
    bubbleScale: bs.bubbleScale,
    rowHeightMaxMm: bs.rowHeightMaxMm,
    showGridHeader: bs.showGridHeader,
  });

  const openSet = matchedVersion
    ? new Set(
        matchedVersion.questions
          .filter((q) => q.evaluationStatus === 'open')
          .map((q) => q.number)
      )
    : detectOpenQuestionsFromPdfText(pdfPages);

  // Read Factor 3: Reference filled answer key bubble sheet
  const refKeyMap = new Map<number, OptionLetter | null>();
  let keyAnnotatedImageUrl: string | null = null;
  let keyAlignmentMode: 'fiducials' | 'approximate' | null = null;
  let usedReferenceKeySheet = false;

  if (keySheetImageUrl) {
    const keyOmr = await readBubbleSheetImage(keySheetImageUrl, {
      pageW,
      pageH,
      optionCount,
      centers,
      openQuestionNumbers: openSet,
    });
    keyAnnotatedImageUrl = keyOmr.annotatedImageUrl;
    keyAlignmentMode = keyOmr.alignmentMode;
    usedReferenceKeySheet = true;
    const validLetters = OPTION_LETTERS.slice(0, optionCount) as readonly string[];
    for (const q of keyOmr.questions) {
      if (q.detectedMark && validLetters.includes(q.detectedMark)) {
        refKeyMap.set(q.questionNumber, q.detectedMark as OptionLetter);
      } else {
        refKeyMap.set(q.questionNumber, null);
      }
    }
  }

  onStage?.(2, 'Detectando marcas de esquina y leyendo hoja del estudiante…', 68);

  const omr = await readBubbleSheetImage(sheetDataUrl, {
    pageW,
    pageH,
    optionCount,
    centers,
    openQuestionNumbers: openSet,
  });

  onStage?.(3, 'Comparando con la hoja de respuestas correcta…', 92);

  const omrByNum = new Map(omr.questions.map((q) => [q.questionNumber, q]));

  const questions =
    (matchedVersion?.questions ?? []).length > 0
      ? matchedVersion!.questions.map((gq) => {
          const isOpen = gq.evaluationStatus === 'open';
          const read = omrByNum.get(gq.number);
          const refKey = refKeyMap.get(gq.number);
          const correctOpt = isOpen
            ? null
            : usedReferenceKeySheet
              ? refKey ?? gq.correctLetter
              : gq.correctLetter;
          return {
            number: gq.number,
            isOpenEnded: isOpen,
            detectedMark: isOpen ? null : read?.detectedMark ?? 'blank',
            correctOption: correctOpt,
            correctAnswerText: isOpen ? gq.teacherNote.trim() || null : gq.correctLabel,
            statementSummary: gq.statement.trim() || `Reactivo ${gq.number}`,
            points: Number(gq.points) || 1,
          };
        })
      : Array.from({ length: totalQuestions }, (_, idx) => {
          const num = idx + 1;
          const eq = exam.questions[idx];
          const isOpen = openSet.has(num) || eq?.answerMode === 'open';
          const read = omrByNum.get(num);
          const refKey = refKeyMap.get(num) ?? null;
          return {
            number: num,
            isOpenEnded: isOpen,
            detectedMark: isOpen ? null : read?.detectedMark ?? 'blank',
            correctOption: isOpen ? null : refKey,
            correctAnswerText: null,
            statementSummary: eq?.statement?.trim() || `Reactivo ${num}`,
            points: Number(eq?.points) || 1,
          };
        });

  const keyCodesMismatch = Boolean(
    detectedPdfCode && detectedKeyCode && detectedPdfCode !== detectedKeyCode
  );

  const noteParts: string[] = [];
  if (usedReferenceKeySheet) {
    noteParts.push(
      'Calificado localmente usando la hoja de respuestas correcta como referencia.'
    );
  }
  if (omr.alignmentMode === 'fiducials') {
    noteParts.push('Alineación automática por las 4 marcas de esquina.');
  } else {
    noteParts.push(
      'Alineación aproximada en la foto del estudiante (no se detectaron las 4 marcas de esquina).'
    );
  }
  if (keyCodesMismatch) {
    noteParts.push(
      `Atención: el código ID del PDF (${detectedPdfCode}) no coincide con el de la hoja clave (${detectedKeyCode}).`
    );
  }

  return {
    response: {
      sheetExamCode: detectedKeyCode ?? matchedVersion?.uniqueCode ?? detectedPdfCode,
      pdfExamCode: detectedPdfCode,
      studentName: null,
      questions,
      notes: noteParts.join(' '),
    },
    annotatedImageUrl: omr.annotatedImageUrl,
    keyAnnotatedImageUrl,
    alignmentMode: omr.alignmentMode,
    keyAlignmentMode,
    matchedVersion,
    detectedPdfCode,
    detectedKeyCode,
    detectedVersionCode: detectedVersionCode ?? detectedKeyVersion,
    keyCodesMismatch,
    usedReferenceKeySheet,
    availableVersions,
  };
}
