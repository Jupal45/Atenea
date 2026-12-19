import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankExam, createBlankQuestion } from './storage';
import { createFractionNode } from './mathAst';
import { buildBackupFilename, buildProfileBackup, parseAndValidateBackup } from './backup';
import type { AuthRecord } from '../types/exam';

const sampleAuth: AuthRecord = {
  saltHex: 'aabbccddeeff00112233445566778899',
  hashHex: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  createdAt: '2026-12-19T12:00:00.000Z',
};

test('profile backup round-trips auth record and exams with questions and cover metadata', () => {
  const exam = createBlankExam();
  exam.cover.title = 'Final de Álgebra';
  exam.cover.institution = 'Instituto Atenea';
  const q = createBlankQuestion();
  q.statement = 'Simplifica la fracción:';
  q.expression = [createFractionNode([])];
  exam.questions = [q];

  const backup = buildProfileBackup(sampleAuth, [exam]);
  const json = JSON.stringify(backup);
  const parsed = parseAndValidateBackup(json);

  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.backup.format, 'atenea-profile');
    assert.equal(parsed.backup.version, 1);
    assert.deepEqual(parsed.backup.auth, sampleAuth);
    assert.equal(parsed.backup.exams.length, 1);
    assert.equal(parsed.backup.exams[0].cover.title, 'Final de Álgebra');
    assert.equal(parsed.backup.exams[0].questions.length, 1);
    assert.ok(Array.isArray(parsed.backup.exams[0].cover.logos));
  }
});

test('parseAndValidateBackup rejects corrupt JSON and non-Atenea files', () => {
  const badJson = parseAndValidateBackup('{not json');
  assert.equal(badJson.ok, false);

  const wrongFormat = parseAndValidateBackup(JSON.stringify({ format: 'other', version: 1 }));
  assert.equal(wrongFormat.ok, false);

  const missingAuth = parseAndValidateBackup(
    JSON.stringify({ format: 'atenea-profile', version: 1, auth: {}, exams: [] })
  );
  assert.equal(missingAuth.ok, false);

  const badExams = parseAndValidateBackup(
    JSON.stringify({
      format: 'atenea-profile',
      version: 1,
      auth: sampleAuth,
      exams: [{ invalid: true }],
    })
  );
  assert.equal(badExams.ok, false);
});

test('buildBackupFilename generates dated .json filename', () => {
  const name = buildBackupFilename(new Date('2026-12-19T08:00:00Z'));
  assert.equal(name, 'atenea-perfil-2026-12-19.json');
});
