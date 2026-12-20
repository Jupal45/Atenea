import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankExam, createBlankQuestion } from './storage';
import { createFractionNode } from './mathAst';
import { generateExamVersions } from './mathEngine';
import {
  applyManualDecision,
  buildReviewItems,
  computeReviewSummary,
  normalizeExamCode,
  resolveReviewCodeStatus,
} from './review';
import type { ServerReviewResponse } from '../types/exam';

test('uniqueCode is deterministic, 5 uppercase unambiguous chars, and unique per version', () => {
  const exam = createBlankExam();
  exam.exportSettings.seed = 'IDTEST';
  exam.exportSettings.versionCount = 12;
  const q1 = createBlankQuestion();
  q1.expression = [createFractionNode([])];
  exam.questions = [q1];

  const runA = generateExamVersions(exam);
  const runB = generateExamVersions(exam);

  assert.equal(runA.length, 12);
  const codes = runA.map((v) => v.uniqueCode);
  assert.equal(new Set(codes).size, 12);
  runA.forEach((v, i) => {
    assert.match(v.uniqueCode, /^[A-HJ-NP-Z2-9]{5}$/);
    assert.equal(v.uniqueCode, runB[i].uniqueCode);
  });
});

test('normalizeExamCode and resolveReviewCodeStatus detect match, mismatch, and linked version', () => {
  const exam = createBlankExam();
  exam.exportSettings.seed = 'MATCH1';
  exam.exportSettings.versionCount = 3;
  const q = createBlankQuestion();
  q.expression = [createFractionNode([])];
  exam.questions = [q];
  const versions = generateExamVersions(exam);
  const target = versions[1];
  const other = versions[0];

  assert.equal(normalizeExamCode(` ${target.uniqueCode.toLowerCase()} `), target.uniqueCode);
  assert.equal(normalizeExamCode('AB12'), null);

  const ok = resolveReviewCodeStatus(target.uniqueCode, target.uniqueCode, versions);
  assert.equal(ok.codesMatch, true);
  assert.equal(ok.codesMismatch, false);
  assert.equal(ok.matchedVersion?.versionCode, target.versionCode);

  const bad = resolveReviewCodeStatus(other.uniqueCode, target.uniqueCode, versions);
  assert.equal(bad.codesMatch, false);
  assert.equal(bad.codesMismatch, true);
  assert.equal(bad.matchedVersion?.versionCode, target.versionCode);
});

test('buildReviewItems grades objective questions exactly and keeps open-ended questions pending manual review', () => {
  const exam = createBlankExam();
  exam.exportSettings.seed = 'REV01';
  exam.exportSettings.versionCount = 1;

  const q1 = createBlankQuestion();
  q1.points = 2;
  q1.expression = [createFractionNode([])];
  q1.answerMode = 'auto';

  const q2 = createBlankQuestion();
  q2.points = 3;
  q2.statement = 'Justifica tu procedimiento.';
  q2.expression = [];
  q2.answerMode = 'open';
  q2.teacherNote = 'Verificar planteamiento';

  const q3 = createBlankQuestion();
  q3.points = 1;
  q3.statement = 'Pregunta fija';
  q3.expression = [];
  q3.answerMode = 'manual';
  q3.manualCorrect = 'C';

  exam.questions = [q1, q2, q3];
  const [ver] = generateExamVersions(exam);

  const serverPayload: ServerReviewResponse = {
    sheetExamCode: ver.uniqueCode,
    pdfExamCode: ver.uniqueCode,
    studentName: 'Ana Pérez',
    notes: null,
    questions: [
      {
        number: 1,
        points: 2,
        isOpenEnded: false,
        statementSummary: 'Fracción',
        detectedMark: ver.questions[0].correctLetter,
        correctOption: 'A',
        correctAnswerText: 'x',
      },
      {
        number: 2,
        points: 3,
        isOpenEnded: true,
        statementSummary: 'Justifica',
        detectedMark: null,
        correctOption: null,
        correctAnswerText: null,
      },
      {
        number: 3,
        points: 1,
        isOpenEnded: false,
        statementSummary: 'Pregunta fija',
        detectedMark: 'A', // wrong (correct is C)
        correctOption: 'C',
        correctAnswerText: 'Opción C',
      },
    ],
  };

  let items = buildReviewItems(serverPayload, ver, exam);
  assert.equal(items[0].autoCorrect, true);
  assert.equal(items[1].isOpenEnded, true);
  assert.equal(items[1].autoCorrect, null);
  assert.equal(items[1].manualDecision, 'pending');
  assert.equal(items[2].autoCorrect, false);

  let summary = computeReviewSummary(items);
  assert.equal(summary.autoTotal, 2);
  assert.equal(summary.autoCorrect, 1);
  assert.equal(summary.autoIncorrect, 1);
  assert.equal(summary.openTotal, 1);
  assert.equal(summary.openPending, 1);
  assert.equal(summary.earnedPoints, 2);
  assert.equal(summary.possiblePoints, 6);
  assert.equal(summary.reviewedCount, 2);
  assert.equal(summary.reviewProgressPercent, 67);
  assert.equal(summary.isComplete, false);

  items = applyManualDecision(items, 2, 'correct');
  summary = computeReviewSummary(items);
  assert.equal(summary.openPending, 0);
  assert.equal(summary.openCorrect, 1);
  assert.equal(summary.earnedPoints, 5);
  assert.equal(summary.percentage, 83);
  assert.equal(summary.reviewedCount, 3);
  assert.equal(summary.reviewProgressPercent, 100);
  assert.equal(summary.isComplete, true);
});

test('buildReviewItems prioritizes reference answer key sheet when preferResponseKey is true', () => {
  const exam = createBlankExam();
  exam.exportSettings.seed = 'KEYREF';
  exam.exportSettings.versionCount = 1;

  const q1 = createBlankQuestion();
  q1.points = 2;
  q1.statement = 'Pregunta con clave en hoja física';
  q1.expression = [];
  q1.answerMode = 'manual';
  q1.manualCorrect = 'A';

  exam.questions = [q1];
  const [ver] = generateExamVersions(exam);

  const payload: ServerReviewResponse = {
    sheetExamCode: ver.uniqueCode,
    pdfExamCode: ver.uniqueCode,
    studentName: null,
    notes: null,
    questions: [
      {
        number: 1,
        points: 2,
        isOpenEnded: false,
        statementSummary: 'Pregunta',
        detectedMark: 'D',
        correctOption: 'D', // detected from Factor 3 reference key sheet
        correctAnswerText: null,
      },
    ],
  };

  // Without preferResponseKey, matchedVersion ('A') wins so 'D' is wrong
  const legacyItems = buildReviewItems(payload, ver, exam, false);
  assert.equal(legacyItems[0].correctOption, 'A');
  assert.equal(legacyItems[0].autoCorrect, false);

  // With preferResponseKey = true, Factor 3 reference sheet ('D') wins so 'D' is right
  const refItems = buildReviewItems(payload, ver, exam, true);
  assert.equal(refItems[0].correctOption, 'D');
  assert.equal(refItems[0].autoCorrect, true);
  assert.equal(refItems[0].statementSummary, 'Pregunta con clave en hoja física');
});

