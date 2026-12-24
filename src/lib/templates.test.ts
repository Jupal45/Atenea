import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankCover, createBlankExam, createBlankQuestion, normalizeExam, normalizeQuestion } from './storage';
import { APP_VERSION } from './appVersion';
import { createFractionNode } from './mathAst';
import { generateExamVersions, generateSingleQuestion } from './mathEngine';
import {
  applyCoverTemplateToExam,
  BUILT_IN_TEMPLATES,
  createBlankTemplate,
  createTemplateFromExam,
  duplicateTemplate,
  instantiateExamFromTemplate,
} from './templates';
import { buildProfileBackup, parseAndValidateBackup } from './backup';
import type { AuthRecord } from '../types/exam';

test('all built-in exam templates generate valid versions with no random value equal to 1', () => {
  const examPresets = BUILT_IN_TEMPLATES.filter((t) => t.kind === 'exam');
  const coverPresets = BUILT_IN_TEMPLATES.filter((t) => t.kind === 'cover');

  assert.ok(examPresets.length >= 10, `Expected at least 10 exam presets, got ${examPresets.length}`);
  assert.ok(coverPresets.length >= 8, `Expected at least 8 cover presets, got ${coverPresets.length}`);
  assert.ok(coverPresets.some((t) => t.id === 'builtin_cover_swiss'), 'Missing builtin_cover_swiss');
  assert.ok(coverPresets.some((t) => t.id === 'builtin_cover_geometry'), 'Missing builtin_cover_geometry');
  assert.ok(coverPresets.some((t) => t.id === 'builtin_cover_technical'), 'Missing builtin_cover_technical');
  assert.ok(coverPresets.some((t) => t.id === 'builtin_cover_diploma'), 'Missing builtin_cover_diploma');
  assert.ok(coverPresets.some((t) => t.id === 'builtin_cover_magazine'), 'Missing builtin_cover_magazine');
  assert.ok(examPresets.some((t) => t.id === 'builtin_exam_multidisciplinary'), 'Missing builtin_exam_multidisciplinary');
  assert.ok(examPresets.some((t) => t.id === 'builtin_exam_reading_humanities'), 'Missing builtin_exam_reading_humanities');
  assert.ok(examPresets.some((t) => t.id === 'builtin_exam_natural_sciences'), 'Missing builtin_exam_natural_sciences');
  const historyTpl = examPresets.find((t) => t.id === 'builtin_exam_history_geography');
  assert.ok(historyTpl, 'Missing builtin_exam_history_geography');
  assert.equal(historyTpl.subjectMode, 'other');
  assert.equal(historyTpl.subjectName, 'Historia y Geografía');

  const geoTpl = examPresets.find((t) => t.id === 'builtin_exam_geometry');
  assert.ok(geoTpl, 'Missing builtin_exam_geometry');
  assert.ok(geoTpl.questions.every((q) => Boolean(q.figure)), 'Geometry template questions should include figures');

  const calcGraphTpl = examPresets.find((t) => t.id === 'builtin_exam_calculus_graphs');
  assert.ok(calcGraphTpl, 'Missing builtin_exam_calculus_graphs');
  assert.ok(
    calcGraphTpl.questions.some((q) => q.graph?.syncWithExpression),
    'Calculus graphs template must include linked graphs'
  );

  const integratedTpl = examPresets.find((t) => t.id === 'builtin_exam_systems_integrated');
  assert.ok(integratedTpl, 'Missing builtin_exam_systems_integrated');
  assert.ok(integratedTpl.questions.some((q) => Boolean(q.figure)));
  assert.ok(integratedTpl.questions.some((q) => Boolean(q.graph?.syncWithExpression)));
  assert.ok(integratedTpl.questions.some((q) => q.answerMode === 'open'));

  for (const tpl of examPresets) {
    const inst = instantiateExamFromTemplate(tpl);
    assert.ok(
      inst.questions.length >= 20,
      `Template ${tpl.id} must have at least 20 questions, got ${inst.questions.length}`
    );
    assert.notEqual(inst.exportSettings.seed, tpl.exportSettings.seed);
    const versions = generateExamVersions(inst, 3);
    assert.equal(versions.length, 3);
    for (const v of versions) {
      assert.equal(v.questions.length, inst.questions.length);
      assert.match(v.uniqueCode, /^[A-HJ-NP-Z2-9]{5}$/);
      for (const q of v.questions) {
        assert.notEqual(
          q.evaluationStatus,
          'uncomputed',
          `Template ${tpl.id} Q${q.number} failed to evaluate`
        );
        Object.values(q.slotValues).forEach((val) => {
          assert.notEqual(val, 1, `Template ${tpl.id} produced forbidden random value 1`);
        });
      }
    }
  }
});

test('instantiateExamFromTemplate clones deeply so editing the exam never mutates the template', () => {
  const tpl = createBlankTemplate('exam', 'Mi Examen Base');
  assert.equal(tpl.kind, 'exam');
  if (tpl.kind === 'exam') {
    const q = createBlankQuestion();
    q.statement = 'Original';
    q.expression = [createFractionNode([])];
    tpl.questions = [q];
  }

  const inst = instantiateExamFromTemplate(tpl);
  inst.cover.title = 'Modificado';
  inst.questions[0].statement = 'Cambiado';

  assert.equal(tpl.cover.title, 'Examen desde plantilla');
  if (tpl.kind === 'exam') {
    assert.equal(tpl.questions[0].statement, 'Original');
  }
});

test('applyCoverTemplateToExam updates style & typography while preserving existing questions and title', () => {
  const exam = createBlankExam();
  exam.cover.title = 'Final de Física';
  exam.cover.institution = 'Colegio Norte';
  const q = createBlankQuestion();
  q.statement = 'Pregunta clave';
  exam.questions = [q];
  const originalSeed = exam.exportSettings.seed;

  const editorialCover = BUILT_IN_TEMPLATES.find((t) => t.id === 'builtin_cover_editorial')!;
  const updated = applyCoverTemplateToExam(exam, editorialCover);

  assert.equal(updated.cover.style, 'editorial');
  assert.equal(updated.cover.typography.title.font, 'playfair');
  assert.equal(updated.cover.title, 'Final de Física');
  assert.equal(updated.cover.institution, 'Colegio Norte');
  assert.equal(updated.questions.length, 1);
  assert.equal(updated.questions[0].statement, 'Pregunta clave');
  assert.equal(updated.exportSettings.seed, originalSeed);
});

test('createTemplateFromExam and duplicateTemplate preserve full exam or cover-only structure', () => {
  const exam = createBlankExam();
  exam.cover.title = 'Examen Trimestral';
  const q = createBlankQuestion();
  exam.questions = [q];

  const fullTpl = createTemplateFromExam(exam, 'Trimestral Base', 'Completo', 'exam');
  assert.equal(fullTpl.kind, 'exam');
  if (fullTpl.kind === 'exam') {
    assert.equal(fullTpl.questions.length, 1);
  }

  const coverTpl = createTemplateFromExam(exam, 'Solo Carátula', 'Diseño limpio', 'cover');
  assert.equal(coverTpl.kind, 'cover');
  assert.equal('questions' in coverTpl, false);

  const dup = duplicateTemplate(fullTpl);
  assert.notEqual(dup.id, fullTpl.id);
  assert.equal(dup.name, 'Trimestral Base (copia)');
});

test('profile backup round-trips saved templates and handles legacy backups without templates', () => {
  const auth: AuthRecord = {
    saltHex: 'aabbccddeeff0011',
    hashHex: '1122334455667788',
    createdAt: '2026-12-19T00:00:00Z',
  };
  const tpl = createBlankTemplate('cover', 'Carátula Propia');
  const backup = buildProfileBackup(auth, [], [tpl]);
  const parsed = parseAndValidateBackup(JSON.stringify(backup));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.backup.templates.length, 1);
    assert.equal(parsed.backup.templates[0].name, 'Carátula Propia');
  }

  // Legacy backup without templates array
  const legacy = {
    format: 'atenea-profile',
    version: 1,
    exportedAt: '2026-12-19T00:00:00Z',
    auth,
    exams: [],
  };
  const parsedLegacy = parseAndValidateBackup(JSON.stringify(legacy));
  assert.equal(parsedLegacy.ok, true);
  if (parsedLegacy.ok) {
    assert.deepEqual(parsedLegacy.backup.templates, []);
  }
});

test('cover extraTexts default cleanly, migrate legacy exams, and deep-clone through templates', () => {
  assert.deepEqual(createBlankCover().extraTexts, []);

  // Legacy exam without extraTexts field
  const legacyExam = createBlankExam();
  delete legacyExam.cover.extraTexts;
  const normalized = normalizeExam(legacyExam);
  assert.deepEqual(normalized.cover.extraTexts, []);

  // Exam with extraTexts round-tripped through template & instantiation
  const exam = createBlankExam();
  exam.cover.extraTexts = [
    {
      id: 'ex_1',
      text: 'Sin calculadora',
      position: 'footer',
      style: { font: 'mono', sizePt: 10, align: 'center', bold: true },
    },
  ];
  const tpl = createTemplateFromExam(exam, 'Con nota al pie', '', 'cover');
  const inst = instantiateExamFromTemplate(tpl);
  assert.equal(inst.cover.extraTexts?.length, 1);
  assert.equal(inst.cover.extraTexts?.[0].text, 'Sin calculadora');

  // Mutating instantiated exam must not mutate template
  if (inst.cover.extraTexts) {
    inst.cover.extraTexts[0].text = 'Editado';
  }
  assert.equal(tpl.cover.extraTexts?.[0].text, 'Sin calculadora');

  // Applying cover template carries its extraTexts onto target exam
  const target = createBlankExam();
  const applied = applyCoverTemplateToExam(target, tpl);
  assert.equal(applied.cover.extraTexts?.[0].text, 'Sin calculadora');
});

test('normalizeQuestion repairs legacy partial questions and APP_VERSION uses semver', () => {
  const repaired = normalizeQuestion({ id: 'legacy_1' });
  assert.equal(repaired.id, 'legacy_1');
  assert.equal(repaired.statement, '');
  assert.deepEqual(repaired.expression, []);
  assert.equal(repaired.answerMode, 'auto');
  assert.equal(repaired.manualOptions.length, 5);
  assert.equal(repaired.teacherNote, '');
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(APP_VERSION, '1.10.0');
});

test('createBlankCover hides version code on cover by default and manual V/F questions omit unused options while keeping reading context', () => {
  const blankCover = createBlankCover();
  assert.equal(blankCover.showVersionCode, false);

  const q = createBlankQuestion();
  q.statement = 'La fotosíntesis oxigénica libera oxígeno molecular a partir del agua.';
  q.subjectTag = 'Biología';
  q.contextTitle = 'Lectura 1: Metabolismo celular';
  q.contextText = 'Durante la fase luminosa de la fotosíntesis ocurre la fotólisis del agua.';
  q.answerMode = 'manual';
  q.manualCorrect = 'A';
  q.manualOptions = [
    { letter: 'A', text: 'Verdadero' },
    { letter: 'B', text: 'Falso' },
    { letter: 'C', text: '' },
    { letter: 'D', text: '' },
    { letter: 'E', text: '' },
  ];

  const generated = generateSingleQuestion(q, 1, 4, () => 0.42);
  assert.equal(generated.evaluationStatus, 'manual');
  assert.deepEqual(
    generated.options.map((o) => o.letter),
    ['A', 'B']
  );
  assert.equal(generated.options[0].label, 'Verdadero');
  assert.equal(generated.options[1].label, 'Falso');
  assert.equal(generated.correctLetter, 'A');
  assert.equal(generated.subjectTag, 'Biología');
  assert.equal(generated.contextTitle, 'Lectura 1: Metabolismo celular');
  assert.equal(
    generated.contextText,
    'Durante la fase luminosa de la fotosíntesis ocurre la fotólisis del agua.'
  );
});

test('exclusive math and exclusive other-subject exam & question builders configure tailored defaults', () => {
  const mathExam = createBlankExam({ subjectMode: 'math' });
  assert.equal(mathExam.subjectMode, 'math');
  assert.equal(mathExam.subjectName, 'Matemáticas');
  assert.equal(mathExam.cover.title, 'Nuevo examen de Matemáticas');

  const bioExam = createBlankExam({ subjectMode: 'other', subjectName: 'Biología' });
  assert.equal(bioExam.subjectMode, 'other');
  assert.equal(bioExam.subjectName, 'Biología');
  assert.equal(bioExam.cover.title, 'Nuevo examen de Biología');

  const mathQ = createBlankQuestion('math', 'Matemáticas');
  assert.equal(mathQ.answerMode, 'auto');

  const bioQ = createBlankQuestion('other', 'Biología');
  assert.equal(bioQ.answerMode, 'manual');
  assert.equal(bioQ.subjectTag, 'Biología');
});
