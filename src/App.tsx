/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import type { AuthRecord, Exam, ExamSubjectMode, Template, TemplateKind } from './types/exam';
import { clearAuthRecord, loadAuthRecord, saveAuthRecord } from './lib/crypto';
import { clearAllExams, createBlankExam, duplicateExam, loadExams, saveExams } from './lib/storage';
import {
  BUILT_IN_TEMPLATES,
  clearAllTemplates,
  createBlankTemplate,
  createTemplateFromExam,
  duplicateTemplate,
  instantiateExamFromTemplate,
  loadUserTemplates,
  saveUserTemplates,
} from './lib/templates';
import type { ProfileBackup } from './lib/backup';
import { AuthGate } from './components/AuthGate';
import { Gallery, type GallerySection } from './components/Gallery';
import { ExamWorkspace } from './components/ExamWorkspace';
import { TemplateEditor } from './components/TemplateEditor';
import { useTheme } from './lib/theme';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [authRecord, setAuthRecord] = useState<AuthRecord | null>(() => loadAuthRecord());
  const [unlocked, setUnlocked] = useState(false);
  const [exams, setExams] = useState<Exam[]>(() => loadExams());
  const [userTemplates, setUserTemplates] = useState<Template[]>(() => loadUserTemplates());
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [gallerySection, setGallerySection] = useState<GallerySection>('exams');

  const allTemplates = useMemo(
    () => [...userTemplates, ...BUILT_IN_TEMPLATES],
    [userTemplates]
  );

  const persistExams = (next: Exam[]) => {
    setExams(next);
    saveExams(next);
  };

  const persistTemplates = (next: Template[]) => {
    setUserTemplates(next);
    saveUserTemplates(next);
  };

  const resetProfile = () => {
    clearAuthRecord();
    clearAllExams();
    clearAllTemplates();
    setActiveExamId(null);
    setActiveTemplateId(null);
    setGallerySection('exams');
    setExams([]);
    setUserTemplates([]);
    setAuthRecord(null);
    setUnlocked(false);
  };

  const applyImportedProfile = (backup: ProfileBackup, stayUnlocked: boolean) => {
    saveAuthRecord(backup.auth);
    saveExams(backup.exams);
    saveUserTemplates(backup.templates);
    setActiveExamId(null);
    setActiveTemplateId(null);
    setAuthRecord(backup.auth);
    setExams(backup.exams);
    setUserTemplates(backup.templates);
    setUnlocked(stayUnlocked);
  };

  const handleSaveExamAsTemplate = (
    exam: Exam,
    name: string,
    description: string,
    kind: TemplateKind
  ) => {
    const tpl = createTemplateFromExam(exam, name, description, kind);
    persistTemplates([tpl, ...userTemplates]);
  };

  if (!unlocked || !authRecord) {
    return (
      <AuthGate
        existingAuth={authRecord}
        existingExamCount={exams.length}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={(record) => {
          setAuthRecord(record);
          setUnlocked(true);
        }}
        onStartNewProfile={resetProfile}
        onImportProfile={(backup) => applyImportedProfile(backup, false)}
      />
    );
  }

  const activeTemplate = activeTemplateId
    ? userTemplates.find((t) => t.id === activeTemplateId) ?? null
    : null;

  if (activeTemplate) {
    return (
      <TemplateEditor
        template={activeTemplate}
        theme={theme}
        onToggleTheme={toggleTheme}
        onUpdate={(updated) => {
          persistTemplates(userTemplates.map((t) => (t.id === updated.id ? updated : t)));
        }}
        onBack={() => {
          setActiveTemplateId(null);
          setGallerySection('templates');
        }}
      />
    );
  }

  const activeExam = activeExamId ? exams.find((e) => e.id === activeExamId) ?? null : null;

  if (activeExam) {
    return (
      <ExamWorkspace
        exam={activeExam}
        theme={theme}
        onToggleTheme={toggleTheme}
        availableCoverTemplates={allTemplates}
        onSaveTemplate={(name, description, kind) =>
          handleSaveExamAsTemplate(activeExam, name, description, kind)
        }
        onUpdate={(updated) => {
          persistExams(exams.map((e) => (e.id === updated.id ? updated : e)));
        }}
        onBackToGallery={() => setActiveExamId(null)}
      />
    );
  }

  return (
    <Gallery
      exams={exams}
      templates={userTemplates}
      activeSection={gallerySection}
      onChangeSection={setGallerySection}
      authRecord={authRecord}
      theme={theme}
      onToggleTheme={toggleTheme}
      onCreateExam={(subjectMode: ExamSubjectMode, subjectName?: string) => {
        const fresh = createBlankExam({ subjectMode, subjectName });
        persistExams([fresh, ...exams]);
        setActiveExamId(fresh.id);
      }}
      onOpenExam={(examId) => setActiveExamId(examId)}
      onDuplicateExam={(examId) => {
        const source = exams.find((e) => e.id === examId);
        if (!source) return;
        const copy = duplicateExam(source);
        persistExams([copy, ...exams]);
      }}
      onDeleteExam={(examId) => {
        persistExams(exams.filter((e) => e.id !== examId));
      }}
      onUseTemplate={(template) => {
        const fresh = instantiateExamFromTemplate(template);
        persistExams([fresh, ...exams]);
        setGallerySection('exams');
        setActiveExamId(fresh.id);
      }}
      onCreateTemplate={(kind, subjectMode, subjectName) => {
        const fresh = createBlankTemplate(kind, undefined, { subjectMode, subjectName });
        persistTemplates([fresh, ...userTemplates]);
        setActiveTemplateId(fresh.id);
      }}
      onEditTemplate={(templateId) => setActiveTemplateId(templateId)}
      onDuplicateTemplate={(template) => {
        const copy = duplicateTemplate(template);
        persistTemplates([copy, ...userTemplates]);
      }}
      onDeleteTemplate={(templateId) => {
        persistTemplates(userTemplates.filter((t) => t.id !== templateId));
      }}
      onSaveExamAsTemplate={handleSaveExamAsTemplate}
      onLock={() => {
        setActiveExamId(null);
        setActiveTemplateId(null);
        setUnlocked(false);
      }}
      onPasswordChanged={(record) => setAuthRecord(record)}
      onImportProfile={(backup) => applyImportedProfile(backup, true)}
      onDeleteProfile={resetProfile}
    />
  );
}
