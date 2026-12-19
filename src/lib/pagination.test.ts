import assert from 'node:assert/strict';
import test from 'node:test';
import type { GeneratedQuestion } from '../types/exam';
import { paginateQuestionsIntoPages } from './pagination';

function makeDummyQ(num: number, overrides: Partial<GeneratedQuestion> = {}): GeneratedQuestion {
  return {
    questionId: `q_${num}`,
    number: num,
    statement: `Resuelve el problema número ${num}.`,
    resolvedExpression: [],
    slotValues: {},
    points: 1,
    workSpaceLines: 3,
    options: [
      { letter: 'A', label: '1', isCorrect: true },
      { letter: 'B', label: '2', isCorrect: false },
      { letter: 'C', label: '3', isCorrect: false },
      { letter: 'D', label: '4', isCorrect: false },
    ],
    correctLetter: 'A',
    correctLabel: '1',
    evaluationStatus: 'manual',
    teacherNote: '',
    ...overrides,
  };
}

test('paginateQuestionsIntoPages splits long exams into multiple Letter PDF pages', () => {
  const qs = Array.from({ length: 16 }, (_, i) => makeDummyQ(i + 1));
  const pages = paginateQuestionsIntoPages(qs, 'letter', true);
  assert.ok(pages.length >= 3, `Expected >= 3 pages for 16 questions, got ${pages.length}`);
  const flattened = pages.flatMap((p) => (p.kind === 'questions' ? p.questions : []));
  assert.equal(flattened.length, 16);
  // Sequential page numbers starting at 3
  pages.forEach((p, idx) => {
    assert.equal(p.pageNum, 3 + idx);
  });
});

test('paginateQuestionsIntoPages inserts standalone DETÉNGASE page after stopAfter question', () => {
  const qs = [
    makeDummyQ(1, { sectionTitle: 'Sección 1', stopAfter: true, stopMessage: 'Espere.' }),
    makeDummyQ(2, { sectionTitle: 'Sección 2' }),
  ];
  const pages = paginateQuestionsIntoPages(qs, 'letter', true);
  assert.equal(pages.length, 3);
  assert.equal(pages[0].kind, 'questions');
  assert.equal(pages[1].kind, 'stop');
  if (pages[1].kind === 'stop') {
    assert.equal(pages[1].message, 'Espere.');
  }
  assert.equal(pages[2].kind, 'questions');
});
