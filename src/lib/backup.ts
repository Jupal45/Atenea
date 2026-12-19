import type { AuthRecord, Exam, Template } from '../types/exam';
import { normalizeExam } from './storage';
import { normalizeTemplate } from './templates';

export interface ProfileBackup {
  format: 'atenea-profile';
  version: 1;
  exportedAt: string;
  auth: AuthRecord;
  exams: Exam[];
  templates: Template[];
}

export type ParseBackupResult =
  | { ok: true; backup: ProfileBackup }
  | { ok: false; error: string };

export function buildProfileBackup(
  auth: AuthRecord,
  exams: Exam[],
  templates: Template[] = []
): ProfileBackup {
  return {
    format: 'atenea-profile',
    version: 1,
    exportedAt: new Date().toISOString(),
    auth: {
      saltHex: auth.saltHex,
      hashHex: auth.hashHex,
      createdAt: auth.createdAt,
    },
    exams: exams.map(normalizeExam),
    templates: templates.map((t) => ({ ...normalizeTemplate(t), builtIn: false })),
  };
}

export function buildBackupFilename(date = new Date()): string {
  const iso = date.toISOString().slice(0, 10);
  return `atenea-perfil-${iso}.json`;
}

function isValidAuthRecord(value: unknown): value is AuthRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.saltHex === 'string' &&
    r.saltHex.length > 0 &&
    typeof r.hashHex === 'string' &&
    r.hashHex.length > 0 &&
    typeof r.createdAt === 'string'
  );
}

function isValidExamShape(value: unknown): value is Exam {
  if (!value || typeof value !== 'object') return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.id === 'string' &&
    e.id.length > 0 &&
    Boolean(e.cover && typeof e.cover === 'object') &&
    Array.isArray(e.questions) &&
    Boolean(e.exportSettings && typeof e.exportSettings === 'object')
  );
}

function isValidTemplateShape(value: unknown): value is Template {
  if (!value || typeof value !== 'object') return false;
  const t = value as Record<string, unknown>;
  return (
    typeof t.id === 'string' &&
    t.id.length > 0 &&
    (t.kind === 'exam' || t.kind === 'cover') &&
    Boolean(t.cover && typeof t.cover === 'object')
  );
}

export function parseAndValidateBackup(rawJson: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'El archivo seleccionado no es un respaldo JSON válido.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'El formato del archivo de respaldo no es válido.' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.format !== 'atenea-profile' || record.version !== 1) {
    return {
      ok: false,
      error: 'Este archivo no corresponde a un perfil exportado por Atenea.',
    };
  }

  if (!isValidAuthRecord(record.auth)) {
    return {
      ok: false,
      error: 'Los datos de contraseña del perfil en el archivo están dañados.',
    };
  }

  if (!Array.isArray(record.exams) || !record.exams.every(isValidExamShape)) {
    return {
      ok: false,
      error: 'La lista de exámenes del archivo no tiene un formato válido.',
    };
  }

  // Backwards-compatible: older v1 backups without `templates` default cleanly to []
  let templates: Template[] = [];
  if (record.templates !== undefined) {
    if (!Array.isArray(record.templates) || !record.templates.every(isValidTemplateShape)) {
      return {
        ok: false,
        error: 'La lista de plantillas del archivo no tiene un formato válido.',
      };
    }
    templates = record.templates.map((t) => ({ ...normalizeTemplate(t), builtIn: false }));
  }

  const exams = record.exams.map(normalizeExam);
  return {
    ok: true,
    backup: {
      format: 'atenea-profile',
      version: 1,
      exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
      auth: {
        saltHex: record.auth.saltHex,
        hashHex: record.auth.hashHex,
        createdAt: record.auth.createdAt,
      },
      exams,
      templates,
    },
  };
}

export function downloadProfileBackup(
  auth: AuthRecord,
  exams: Exam[],
  templates: Template[] = []
): string {
  const backup = buildProfileBackup(auth, exams, templates);
  const filename = buildBackupFilename();
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
